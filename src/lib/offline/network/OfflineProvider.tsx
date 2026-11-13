"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { liveQuery } from "dexie";
import { getOfflineDb, isOfflineDbAvailable } from "@/lib/offline/db";
import { countPendingMutations } from "@/lib/offline/queue/mutation-queue";
import {
  getSyncMeta,
  isBootstrapComplete,
  purgeOfflineData,
  setSyncMeta,
} from "@/lib/offline/sync/sync-meta";
import { readBrowserOnline, subscribeOnlineStatus } from "@/lib/offline/network/online";
import { getCurrentUser, getPrimaryRole, onSessionChange } from "@/lib/auth/session";
import { isBackofficeOfflineRole, isOfflineModeEnabled } from "@/lib/offline/api-client";
import { fullBootstrap, getRetryDelayMs, runSync } from "@/lib/offline/sync/sync-engine";
import type { OfflineRole } from "@/lib/offline/db";
import { tr } from "@/lib/i18n-messages";

type OfflineContextValue = {
  isOnline: boolean;
  isOfflineMode: boolean;
  pendingCount: number;
  /** Actions refusées par le serveur, à revoir sur la page Synchronisation. */
  failedCount: number;
  /** Incrémenté après une synchronisation qui a envoyé des actions : les listes se rechargent. */
  syncVersion: number;
  bootstrapComplete: boolean;
  isBootstrapping: boolean;
  isSyncing: boolean;
  offlineRole: OfflineRole | null;
  lastSyncError: string | null;
  refreshPendingCount: () => Promise<void>;
  triggerSync: () => Promise<void>;
  purgeAll: () => Promise<void>;
};

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function OfflineProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [queuedCount, setQueuedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [syncVersion, setSyncVersion] = useState(0);
  const syncFailuresRef = useRef(0);
  const [bootstrapComplete, setBootstrapComplete] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [offlineRole, setOfflineRole] = useState<OfflineRole | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);

  const isOfflineMode = isOfflineModeEnabled();

  const refreshPendingCount = useCallback(async () => {
    if (!isOfflineDbAvailable() || !isOfflineMode) {
      setPendingCount(0);
      return;
    }
    const count = await countPendingMutations();
    setPendingCount(count);
  }, [isOfflineMode]);

  const syncUserMeta = useCallback(async () => {
    const user = getCurrentUser();
    setSessionUserId(user?.id ?? null);
    if (!user || !isOfflineDbAvailable()) {
      setOfflineRole(null);
      return;
    }
    const primary = getPrimaryRole(user.roles);
    // Autre compte sur ce navigateur (session fermée sans déconnexion, ex. compte bloqué) : son
    // cache et sa file ne doivent ni s'afficher ni partir avec le jeton du nouvel utilisateur.
    const previousUserId = await getSyncMeta("userId");
    if (previousUserId && previousUserId !== user.id) {
      await purgeOfflineData();
      setBootstrapComplete(false);
    }
    if (!primary || !isBackofficeOfflineRole(primary)) {
      setOfflineRole(null);
      return;
    }
    await setSyncMeta("userId", user.id);
    await setSyncMeta("role", primary);
    setOfflineRole(primary);
  }, []);

  const triggerSync = useCallback(async () => {
    if (!offlineRole || !readBrowserOnline()) return;
    setIsSyncing(true);
    setLastSyncError(null);
    try {
      const result = await runSync(offlineRole);
      // Rien n'est parti (refus passagers, fichier en attente…) : espacer les prochains essais.
      syncFailuresRef.current = result.pushed > 0 ? 0 : syncFailuresRef.current + 1;
      // Les lignes provisoires ont été retirées : relire les listes depuis le serveur.
      if (result.pushed + result.failures + result.conflicts > 0) setSyncVersion((v) => v + 1);
      await refreshPendingCount();
    } catch (error) {
      syncFailuresRef.current += 1;
      const raw = error instanceof Error ? error.message : String(error);
      // Erreur réseau brute (« Failed to fetch ») : message lisible, la file repartira seule.
      setLastSyncError(
        error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(raw)
          ? tr("Serveur injoignable : nouvel essai automatique dans quelques instants.")
          : raw
      );
    } finally {
      setIsSyncing(false);
    }
  }, [offlineRole, refreshPendingCount]);

  const purgeAll = useCallback(async () => {
    await purgeOfflineData();
    setBootstrapComplete(false);
    setPendingCount(0);
    setOfflineRole(null);
    setLastSyncError(null);
  }, []);

  useEffect(() => {
    setIsOnline(readBrowserOnline());
    return subscribeOnlineStatus(setIsOnline);
  }, []);

  useEffect(() => {
    if (!isOfflineMode || !isOfflineDbAvailable()) return;

    const load = async () => {
      await syncUserMeta();
      const done = await isBootstrapComplete();
      setBootstrapComplete(done);
      await refreshPendingCount();
    };
    void load();
    // Connexion, reconnexion ou déconnexion sans rechargement de page (et autres onglets).
    return onSessionChange(() => void load());
  }, [isOfflineMode, syncUserMeta, refreshPendingCount]);

  useEffect(() => {
    if (!isOfflineDbAvailable() || !isOfflineMode) return;

    const subscription = liveQuery(() =>
      getOfflineDb().mutations
        .where("status")
        .anyOf(["PENDING", "IN_FLIGHT"])
        .count()
    ).subscribe({
      next: (count) => setPendingCount(count ?? 0),
      error: () => undefined,
    });
    const statusSubscription = liveQuery(async () => {
      const db = getOfflineDb();
      const [queued, failed] = await Promise.all([
        db.mutations.where("status").equals("PENDING").count(),
        db.mutations.where("status").equals("FAILED").count(),
      ]);
      return { queued, failed };
    }).subscribe({
      next: (value) => {
        setQueuedCount(value?.queued ?? 0);
        setFailedCount(value?.failed ?? 0);
      },
      error: () => undefined,
    });

    return () => {
      subscription.unsubscribe();
      statusSubscription.unsubscribe();
    };
  }, [isOfflineMode]);

  useEffect(() => {
    if (!isOfflineMode || !offlineRole || !sessionUserId || !isOnline) return;

    let cancelled = false;

    void (async () => {
      const done = await isBootstrapComplete();
      if (done || cancelled) {
        setBootstrapComplete(done);
        return;
      }

      setIsBootstrapping(true);
      setLastSyncError(null);
      try {
        await fullBootstrap(offlineRole);
        if (!cancelled) {
          setBootstrapComplete(true);
        }
      } catch (error) {
        if (!cancelled) {
          setLastSyncError(
            error instanceof Error ? error.message : tr("Échec du bootstrap offline")
          );
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOfflineMode, offlineRole, sessionUserId, isOnline]);

  // Envoi automatique de la file : au retour du réseau, à l'ouverture de l'application (file
  // laissée par une session précédente) et après chaque nouvelle action, avec des essais espacés
  // tant que le serveur reste injoignable.
  useEffect(() => {
    if (!isOfflineMode || !offlineRole || !isOnline || isSyncing || queuedCount === 0) return;
    const failures = syncFailuresRef.current;
    const timer = window.setTimeout(
      () => {
        void triggerSync().then(() => setRetryTick((tick) => tick + 1));
      },
      failures === 0 ? 300 : getRetryDelayMs(failures - 1)
    );
    return () => window.clearTimeout(timer);
  }, [isOfflineMode, offlineRole, isOnline, isSyncing, queuedCount, retryTick, triggerSync]);

  const value = useMemo<OfflineContextValue>(
    () => ({
      isOnline,
      isOfflineMode,
      pendingCount,
      failedCount,
      syncVersion,
      bootstrapComplete,
      isBootstrapping,
      isSyncing,
      offlineRole,
      lastSyncError,
      refreshPendingCount,
      triggerSync,
      purgeAll,
    }),
    [
      isOnline,
      isOfflineMode,
      pendingCount,
      failedCount,
      syncVersion,
      bootstrapComplete,
      isBootstrapping,
      isSyncing,
      offlineRole,
      lastSyncError,
      refreshPendingCount,
      triggerSync,
      purgeAll,
    ]
  );

  return (
    <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
  );
}

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  if (!ctx) {
    throw new Error("useOffline doit être utilisé dans OfflineProvider");
  }
  return ctx;
}

export function useOfflineOptional(): OfflineContextValue | null {
  return useContext(OfflineContext);
}
