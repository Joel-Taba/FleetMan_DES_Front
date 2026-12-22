"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AuthSession, AuthUser } from "@/lib/auth/types";
import {
  canRefreshSession,
  clearSession,
  getAccessTokenExpiry,
  getDashboardPathForUser,
  getSession,
  isAccessTokenExpired,
  onSessionChange,
  saveSession,
  syncSessionRolesFromToken,
} from "@/lib/auth/session";
import { loginRequest } from "@/lib/api/mock-wrapper";
import { requestSsoLogout } from "@/lib/api/sso";
import { fetchMyAccount } from "@/lib/api/account";
import { ensureValidSession, PROACTIVE_REFRESH_SECONDS, refreshSession } from "@/lib/auth/refresh";
import { purgeOfflineData } from "@/lib/offline/sync/sync-meta";
import { isReauthPromptOpen, requestReauth, resolveReauth } from "@/lib/auth/reauth-bus";
import { ReauthModal } from "@/components/auth/ReauthModal";
import type { UserRole } from "@/lib/types";

/**
 * Marge avant expiration en-deçà de laquelle, si le refresh token est
 * définitivement refusé (expiré/révoqué), on propose la reconnexion manuelle
 * EN PLACE : un filet de sécurité, pas le chemin normal.
 */
const PROACTIVE_REAUTH_WINDOW_SECONDS = 90;

function cleanProfileField(value?: string | null): string {
  if (!value || value === "null") return "";
  return value;
}

type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  /** Ouvre la session reçue (connexion SSO) et renvoie la session enrichie du profil. */
  openSession: (session: AuthSession) => Promise<AuthSession>;
  logout: () => Promise<void>;
  hasRole: (role: UserRole) => boolean;
  updateProfile: (patch: Partial<AuthUser>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  /**
   * Page de retour SSO (souvent la fenêtre de reprise d'une session expirée) :
   * aucune vérification ni invite de reconnexion ici, sinon cette fenêtre
   * fermerait la session partagée (localStorage) de l'onglet d'origine.
   */
  const onSsoCallback = pathname === "/auth/callback";
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function hydrateSession() {
      const stored = getSession();
      if (!stored) {
        if (!cancelled) setIsLoading(false);
        return;
      }

      syncSessionRolesFromToken();
      setSession(getSession() ?? stored);

      // Retour SSO : la page ouvre elle-même la nouvelle session (voir onSsoCallback).
      if (window.location.pathname === "/auth/callback") {
        if (!cancelled) setIsLoading(false);
        return;
      }

      await ensureValidSession();

      const current = getSession();
      if (current && !cancelled) {
        setSession(current);
      }

      try {
        const profile = await fetchMyAccount({ redirectOnAuthFailure: false });
        if (cancelled) return;
        const base = getSession() ?? stored;
        const next: AuthSession = {
          ...base,
          user: {
            ...base.user,
            id: profile.id ?? base.user.id,
            username: profile.username ?? base.user.username,
            email: profile.email ?? base.user.email,
            phone: profile.phone ?? base.user.phone,
            firstName: cleanProfileField(profile.firstName) || cleanProfileField(base.user.firstName),
            lastName: cleanProfileField(profile.lastName) || cleanProfileField(base.user.lastName),
            photoUrl: profile.photoUrl ?? base.user.photoUrl,
            roles: (profile.roles as AuthUser["roles"])?.length
              ? (profile.roles as AuthUser["roles"])
              : base.user.roles,
          },
        };
        saveSession(next);
        setSession(next);
      } catch {
        /* session locale encore utilisable après refresh */
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void hydrateSession();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Synchronise l'état React sur la session stockée : refresh silencieux fait
   * par apiFetch, reconnexion via le modal, connexion/déconnexion/refresh dans
   * un AUTRE onglet (évènement `storage`). Si un autre onglet a renouvelé la
   * session pendant que l'invite de reconnexion était ouverte ici, on la ferme.
   */
  useEffect(() => {
    return onSessionChange(() => {
      const next = getSession();
      setSession((prev) => {
        if (!next) return null;
        if (
          prev &&
          prev.accessToken === next.accessToken &&
          prev.refreshToken === next.refreshToken &&
          JSON.stringify(prev.user) === JSON.stringify(next.user)
        ) {
          return prev;
        }
        return next;
      });
      if (next && isReauthPromptOpen() && !isAccessTokenExpired(next.accessToken, 0)) {
        resolveReauth(true);
      }
    });
  }, []);

  const hasSession = !!session;

  /**
   * Renouvellement silencieux AVANT expiration du JWT (~15 min) via le refresh
   * token Kernel : vérification périodique + au retour sur l'onglet (focus,
   * visibilité, retour réseau), toujours à partir du token STOCKÉ (et non d'un
   * état React potentiellement en retard). L'invite de reconnexion n'apparaît
   * que si le refresh token est définitivement refusé et que le JWT est sur le
   * point d'expirer ; un incident réseau ne déclenche jamais d'invite.
   */
  useEffect(() => {
    if (!hasSession || onSsoCallback) return;
    let busy = false;

    const tick = async () => {
      if (busy || isReauthPromptOpen()) return;
      const current = getSession();
      if (!current) return;
      const exp = getAccessTokenExpiry(current.accessToken);
      if (exp == null) return;
      const secondsLeft = exp - Math.floor(Date.now() / 1000);
      if (secondsLeft > PROACTIVE_REFRESH_SECONDS) return;

      busy = true;
      try {
        const outcome = canRefreshSession(current)
          ? await refreshSession(current.accessToken)
          : "invalid";
        if (outcome === "invalid" && secondsLeft <= PROACTIVE_REAUTH_WINDOW_SECONDS) {
          const reconnected = await requestReauth("proactive");
          // « Se déconnecter » dans l'invite : déconnexion effective (sinon l'invite
          // réapparaîtrait à chaque vérification jusqu'à l'expiration du JWT).
          if (!reconnected && getSession()?.accessToken === current.accessToken) {
            void purgeOfflineData();
            clearSession();
            router.replace("/login");
          }
        }
      } finally {
        busy = false;
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    const onWake = () => void tick();

    void tick();
    const interval = window.setInterval(onWake, 20 * 1000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [hasSession, onSsoCallback, router]);

  /**
   * Ouvre une session à partir des jetons reçus (connexion par mot de passe de
   * test ou échange SSO) : même stockage, puis profil complet du compte.
   */
  const openSession = useCallback(async (next: AuthSession): Promise<AuthSession> => {
    saveSession(next);
    setSession(next);
    try {
      const profile = await fetchMyAccount({ redirectOnAuthFailure: false });
      const enriched: AuthSession = {
        ...next,
        user: {
          ...next.user,
          firstName: cleanProfileField(profile.firstName) || cleanProfileField(next.user.firstName),
          lastName: cleanProfileField(profile.lastName) || cleanProfileField(next.user.lastName),
          email: profile.email ?? next.user.email,
          phone: profile.phone ?? next.user.phone,
          photoUrl: profile.photoUrl ?? next.user.photoUrl,
          roles: (profile.roles as AuthUser["roles"])?.length
            ? (profile.roles as AuthUser["roles"])
            : next.user.roles,
        },
      };
      saveSession(enriched);
      setSession(enriched);
      return enriched;
    } catch {
      return next;
    }
  }, []);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const next = await loginRequest({ identifier, password });
      const opened = await openSession(next);
      router.replace(getDashboardPathForUser(opened.user));
    },
    [router, openSession]
  );

  /**
   * Déconnexion complète : révocation des jetons par le backend, session locale
   * effacée, puis le portail Yowyob One ID ferme aussi sa session (sinon le
   * prochain clic sur « Se connecter » reconnecterait sans rien demander).
   * Repli : déconnexion locale si le backend ne répond pas.
   */
  const logout = useCallback(async () => {
    const logoutUrl = await requestSsoLogout();
    void purgeOfflineData();
    clearSession();
    setSession(null);
    if (logoutUrl) {
      window.location.assign(logoutUrl);
    } else {
      router.replace("/login");
    }
  }, [router]);

  const updateProfile = useCallback((patch: Partial<AuthUser>) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next: AuthSession = {
        ...prev,
        user: { ...prev.user, ...patch },
      };
      saveSession(next);
      return next;
    });
  }, []);

  const hasRole = useCallback(
    (role: UserRole) => session?.user.roles.includes(role) ?? false,
    [session]
  );

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: !!session,
      isLoading,
      login,
      openSession,
      logout,
      hasRole,
      updateProfile,
    }),
    [session, isLoading, login, openSession, logout, hasRole, updateProfile]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <ReauthModal />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth doit être utilisé dans AuthProvider");
  }
  return ctx;
}
