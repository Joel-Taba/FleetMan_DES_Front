import {
  listMutationsByStatus,
  updateMutationStatus,
} from "@/lib/offline/queue/mutation-queue";
import { recordConflict } from "@/lib/offline/queue/conflict-store";
import {
  bodyHasOfflineFileUrls,
  processPendingFileUploads,
} from "@/lib/offline/queue/file-queue";
import { ensureValidSession, refreshAccessToken } from "@/lib/auth/refresh";
import { getSyncMeta, markBootstrapComplete, setSyncMeta } from "@/lib/offline/sync/sync-meta";
import { pullSyncChanges } from "@/lib/offline/sync/pull";
import { pushSyncMutations } from "@/lib/offline/sync/push";
import { applySyncChanges } from "@/lib/offline/sync/apply-changes";
import {
  classifyReplayResult,
  referencedClientIds,
  remapMutation,
  splitIntoBatches,
} from "@/lib/offline/sync/replay-rules";
import { readBrowserOnline } from "@/lib/offline/network/online";
import { deleteEntitiesById } from "@/lib/offline/repositories/entity-store";
import type { MutationRecord, OfflineRole } from "@/lib/offline/db";
import { roleToSyncScope } from "@/lib/offline/sync/types";
import { tr } from "@/lib/i18n-messages";

const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000, 300_000];
const MAX_RETRIES = 15;
/** Verrou partagé par les onglets : un seul envoie la file à la fois (sinon double exécution). */
const SYNC_LOCK_NAME = "fleetman-offline-sync";

let syncInFlight: Promise<SyncEngineResult> | null = null;

export type SyncEngineResult = {
  pushed: number;
  pulled: number;
  conflicts: number;
  failures: number;
};

export async function pullChanges(role: OfflineRole, full = false): Promise<number> {
  const scope = roleToSyncScope(role);
  const since = full ? undefined : await getSyncMeta("pullCursor");
  const response = await pullSyncChanges({ scope, since, full });
  const applied = await applySyncChanges(response);
  await setSyncMeta("pullCursor", response.cursor);
  await setSyncMeta("lastPullAt", new Date().toISOString());
  return applied;
}

/**
 * Identifiants serveur des créations déjà synchronisées, relus en base (et non gardés en
 * mémoire) : ils restent connus après un rechargement de la page.
 */
async function loadIdMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const m of await listMutationsByStatus(["SYNCED"])) {
    if (m.createsEntity && m.clientEntityId && m.serverEntityId) {
      map.set(m.clientEntityId, m.serverEntityId);
    }
  }
  return map;
}

/** Une mutation restée « en cours d'envoi » (onglet fermé pendant l'envoi) repart : la clé évite le doublon. */
async function releaseStaleInFlight(): Promise<void> {
  for (const m of await listMutationsByStatus(["IN_FLIGHT"])) {
    await updateMutationStatus(m.clientMutationId, { status: "PENDING" });
  }
}

export async function pushPendingMutations(): Promise<SyncEngineResult> {
  await releaseStaleInFlight();
  await processPendingFileUploads();

  const pending = (await listMutationsByStatus(["PENDING"])).filter(
    (mutation) => !bodyHasOfflineFileUrls(mutation.body)
  );
  let pushed = 0;
  let conflicts = 0;
  let failures = 0;

  if (pending.length === 0) {
    return { pushed: 0, pulled: 0, conflicts: 0, failures: 0 };
  }

  const idMap = await loadIdMap();
  // Créations hors ligne dont l'identifiant serveur n'est pas encore connu.
  const unresolved = new Set<string>();
  const blocked = new Set<string>();
  for (const m of await listMutationsByStatus(["PENDING", "FAILED", "CONFLICT"])) {
    if (m.createsEntity && m.clientEntityId && !idMap.has(m.clientEntityId)) {
      unresolved.add(m.clientEntityId);
      if (m.status !== "PENDING") blocked.add(m.clientEntityId);
    }
  }

  for (const batch of splitIntoBatches(pending, unresolved)) {
    const ready: MutationRecord[] = [];
    for (const mutation of batch) {
      // Action sur un élément dont la création a été refusée : inutile de l'envoyer.
      if (referencedClientIds(mutation, blocked).length > 0) {
        await updateMutationStatus(mutation.clientMutationId, {
          status: "FAILED",
          lastError: tr("Action liée à une création refusée par le serveur."),
        });
        if (mutation.createsEntity && mutation.clientEntityId) blocked.add(mutation.clientEntityId);
        failures += 1;
        continue;
      }
      ready.push(mutation);
    }
    if (ready.length === 0) continue;

    for (const m of ready) {
      await updateMutationStatus(m.clientMutationId, { status: "IN_FLIGHT" });
    }
    let response;
    try {
      response = await pushSyncMutations(ready.map((m) => remapMutation(m, idMap)));
    } catch (error) {
      for (const m of ready) {
        await updateMutationStatus(m.clientMutationId, { status: "PENDING" });
      }
      throw error;
    }

    for (const mutation of ready) {
      const result = response.results.find((r) => r.clientMutationId === mutation.clientMutationId);
      if (!result) {
        await updateMutationStatus(mutation.clientMutationId, { status: "PENDING" });
        continue;
      }
      const outcome = classifyReplayResult(result);

      if (outcome.kind === "synced") {
        await updateMutationStatus(mutation.clientMutationId, {
          status: "SYNCED",
          syncedAt: new Date().toISOString(),
          serverEntityId: result.entityId,
          lastError: undefined,
        });
        if (mutation.createsEntity && mutation.clientEntityId && result.entityId) {
          idMap.set(mutation.clientEntityId, result.entityId);
          unresolved.delete(mutation.clientEntityId);
          // La ligne provisoire laisse la place à celle du serveur (rapatriée par le pull).
          await deleteEntitiesById(mutation.clientEntityId);
        }
        pushed += 1;
        continue;
      }

      if (mutation.createsEntity && mutation.clientEntityId && outcome.kind !== "retry") {
        blocked.add(mutation.clientEntityId);
      }

      if (outcome.kind === "conflict") {
        await updateMutationStatus(mutation.clientMutationId, {
          status: "CONFLICT",
          lastError: outcome.message,
          retryCount: mutation.retryCount + 1,
        });
        await recordConflict({
          clientMutationId: mutation.clientMutationId,
          localPayload: mutation.body,
          serverState: result.responseBody,
          errorCode: result.errorCode,
          errorMessage: outcome.message,
        });
        conflicts += 1;
        continue;
      }

      const nextRetry = mutation.retryCount + 1;
      await updateMutationStatus(mutation.clientMutationId, {
        status: outcome.kind === "failed" || nextRetry >= MAX_RETRIES ? "FAILED" : "PENDING",
        lastError: outcome.message,
        retryCount: nextRetry,
      });
      failures += 1;
    }
  }

  return { pushed, pulled: 0, conflicts, failures };
}

function withSyncLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks || typeof locks.request !== "function") return run();
  return locks.request(SYNC_LOCK_NAME, run) as Promise<T>;
}

export async function runSync(role: OfflineRole): Promise<SyncEngineResult> {
  if (!readBrowserOnline()) {
    return { pushed: 0, pulled: 0, conflicts: 0, failures: 0 };
  }

  if (syncInFlight) {
    await syncInFlight;
    return { pushed: 0, pulled: 0, conflicts: 0, failures: 0 };
  }

  syncInFlight = (async () => {
    const sessionOk = await ensureValidSession();
    if (!sessionOk) {
      const refreshed = await refreshAccessToken();
      if (!refreshed) {
        throw new Error(
          tr("Session expirée : reconnectez-vous pour synchroniser vos actions en attente.")
        );
      }
    }

    // Sous verrou : un autre onglet qui synchronise en même temps attend, puis ne trouve plus
    // que les mutations encore en attente (aucune n'est envoyée deux fois).
    return withSyncLock(async () => {
      const pushResult = await pushPendingMutations();
      const pulled = await pullChanges(role, false);
      return { ...pushResult, pulled };
    });
  })()
    .then((result) => result)
    .finally(() => {
      syncInFlight = null;
    });

  return syncInFlight;
}

export async function fullBootstrap(role: OfflineRole): Promise<number> {
  if (!readBrowserOnline()) {
    throw new Error(tr("Bootstrap offline impossible : connexion requise"));
  }
  const total = await pullChanges(role, true);
  await markBootstrapComplete();
  return total;
}

export async function retryFailedMutations(): Promise<void> {
  const failed = await listMutationsByStatus(["FAILED"]);
  for (const mutation of failed) {
    await updateMutationStatus(mutation.clientMutationId, {
      status: "PENDING",
      retryCount: 0,
      lastError: undefined,
    });
  }
}

export function getRetryDelayMs(retryCount: number): number {
  return RETRY_DELAYS_MS[Math.min(retryCount, RETRY_DELAYS_MS.length - 1)];
}
