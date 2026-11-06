import { API_BASE, unwrapApiData } from "@/lib/api/client";
import type { AuthPayload } from "@/lib/auth/types";
import type { UserRole } from "@/lib/types";
import {
  getSession,
  saveSession,
  isValidAccessToken,
  isAccessTokenExpired,
  canRefreshSession,
} from "@/lib/auth/session";

/**
 * Renouvellement silencieux du JWT Kernel (access token ~15 min) via le
 * refresh token opaque ROTATIF (chaque refresh invalide le précédent).
 *
 * Trois issues possibles :
 * - "ok"        : un access token valide est en session (renouvelé par nous,
 *                 par une requête concurrente ou par un autre onglet) ;
 * - "invalid"   : le refresh token est définitivement refusé (expiré/révoqué) :
 *                 seul cas où l'on doit proposer la reconnexion ;
 * - "transient" : réseau coupé, Kernel/back indisponible (5xx)… : on garde la
 *                 session telle quelle et on réessaiera plus tard, sans pop-up.
 *
 * Garanties :
 * - single-flight dans l'onglet (toutes les requêtes concurrentes partagent le
 *   même appel /auth/refresh) ;
 * - verrou inter-onglets (Web Locks API) + relecture du localStorage : un
 *   onglet qui attend son tour réutilise le token déjà renouvelé par un autre
 *   au lieu de rejouer un refresh token déjà consommé (ce qui provoquait un
 *   401 AUTH_005, donc le pop-up « Session expirée » à tort) ;
 * - sans Web Locks (http non sécurisé, vieux navigateur), un 401 du refresh
 *   attend brièvement une éventuelle rotation faite par un autre onglet avant
 *   de conclure à une session invalide.
 */
export type RefreshOutcome = "ok" | "invalid" | "transient";

const REFRESH_LOCK_NAME = "fleetman-auth-refresh";
/** Un token renouvelé ailleurs est réutilisé s'il lui reste au moins cette durée. */
const FRESH_ENOUGH_SECONDS = 120;
/** Fenêtre de renouvellement anticipé (timer + avant chaque requête). */
export const PROACTIVE_REFRESH_SECONDS = 120;
const ROTATION_WAIT_MS = 3000;

let refreshInFlight: Promise<RefreshOutcome> | null = null;

function clean(value?: string | null) {
  if (!value || value === "null") return "";
  return value;
}

function mapUser(data: AuthPayload["user"]) {
  return {
    id: data.id,
    username: clean(data.username) || data.email?.split("@")[0] || data.id,
    email: data.email,
    phone: data.phone,
    firstName: clean(data.firstName),
    lastName: clean(data.lastName),
    roles: (data.roles ?? []) as UserRole[],
    photoUrl: data.photoUrl,
  };
}

function mergeSessionUser(
  previous: AuthPayload["user"] | undefined,
  incoming: AuthPayload["user"] | undefined
): AuthPayload["user"] {
  if (!incoming) return mapUser(previous!);
  const next = mapUser(incoming);
  if (!previous) return next;
  const prev = mapUser(previous);
  return {
    ...prev,
    ...next,
    id: next.id || prev.id,
    username: next.username || prev.username,
    email: next.email || prev.email,
    firstName: next.firstName || prev.firstName,
    lastName: next.lastName || prev.lastName,
    roles: next.roles.length > 0 ? next.roles : prev.roles,
    photoUrl: next.photoUrl ?? prev.photoUrl,
    phone: next.phone ?? prev.phone,
  };
}

/** Le token en session a-t-il été remplacé (par un autre onglet / une autre requête) ? */
function renewedElsewhere(staleAccessToken: string | null | undefined): boolean {
  if (!staleAccessToken) return false;
  const current = getSession();
  return (
    !!current &&
    current.accessToken !== staleAccessToken &&
    !isAccessTokenExpired(current.accessToken, FRESH_ENOUGH_SECONDS)
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Attend qu'un autre onglet termine une rotation du refresh token (cas sans Web Locks). */
async function waitForRotation(previousRefreshToken: string): Promise<boolean> {
  const deadline = Date.now() + ROTATION_WAIT_MS;
  while (Date.now() < deadline) {
    const current = getSession();
    if (!current) return false;
    if (
      current.refreshToken !== previousRefreshToken &&
      !isAccessTokenExpired(current.accessToken, 0)
    ) {
      return true;
    }
    await sleep(250);
  }
  return false;
}

async function performRefresh(staleAccessToken: string | null): Promise<RefreshOutcome> {
  // Relu APRÈS l'obtention du verrou : un autre onglet a peut-être déjà renouvelé.
  if (renewedElsewhere(staleAccessToken)) return "ok";

  const session = getSession();
  if (!session) return "invalid";
  if (!canRefreshSession(session)) return "invalid";

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
  } catch {
    return "transient";
  }

  if (res.status === 400 || res.status === 401 || res.status === 403) {
    // Course possible avec un autre onglet qui vient de consommer le même refresh token.
    if (await waitForRotation(session.refreshToken)) return "ok";
    return "invalid";
  }
  if (!res.ok) return "transient";

  try {
    const text = await res.text();
    if (!text.trim()) return "transient";
    const data = unwrapApiData<AuthPayload>(JSON.parse(text));
    if (!data?.accessToken || !isValidAccessToken(data.accessToken)) return "transient";

    const latest = getSession() ?? session;
    const mergedUser = mergeSessionUser(latest.user, data.user);
    saveSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken || session.refreshToken,
      user: mapUser(mergedUser),
    });
    return "ok";
  } catch {
    return "transient";
  }
}

type LockManagerLike = {
  request: <T>(name: string, callback: () => Promise<T>) => Promise<T>;
};

function getLockManager(): LockManagerLike | null {
  if (typeof navigator === "undefined") return null;
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
  return locks && typeof locks.request === "function" ? locks : null;
}

/**
 * Renouvelle la session. `staleAccessToken` = le token qui vient d'être refusé
 * (ou celui qu'on juge trop proche de l'expiration) : si la session contient
 * déjà un autre token encore frais, aucun appel réseau n'est fait.
 */
export function refreshSession(staleAccessToken?: string | null): Promise<RefreshOutcome> {
  if (typeof window === "undefined") return Promise.resolve("transient");
  if (refreshInFlight) return refreshInFlight;

  const stale = staleAccessToken ?? getSession()?.accessToken ?? null;
  if (renewedElsewhere(stale)) return Promise.resolve("ok");

  const locks = getLockManager();
  const run = () => performRefresh(stale);
  const promise = (locks ? locks.request(REFRESH_LOCK_NAME, run) : run())
    .catch((): RefreshOutcome => "transient")
    .finally(() => {
      if (refreshInFlight === promise) refreshInFlight = null;
    });
  refreshInFlight = promise;
  return promise;
}

/** Compatibilité : `true` si un access token valide est en session après l'essai. */
export async function refreshAccessToken(): Promise<boolean> {
  return (await refreshSession()) === "ok";
}

/**
 * Renouvelle la session si l'access token est expiré. Ne renvoie `false` que si
 * la session est absente ou définitivement invalide (un incident réseau garde
 * la session locale active).
 */
export async function ensureValidSession(): Promise<boolean> {
  const session = getSession();
  if (!session) return false;
  if (!isAccessTokenExpired(session.accessToken)) {
    return true;
  }
  if (!canRefreshSession(session)) {
    // Kernel sans refresh token distinct : conserver la session jusqu'à une vraie erreur API.
    return true;
  }
  return (await refreshSession(session.accessToken)) !== "invalid";
}

/** Tente un renouvellement silencieux avant expiration (si refresh disponible). */
export async function tryProactiveRefresh(skewSeconds = PROACTIVE_REFRESH_SECONDS): Promise<void> {
  const session = getSession();
  if (!session || !canRefreshSession(session)) return;
  if (isAccessTokenExpired(session.accessToken, skewSeconds)) {
    await refreshSession(session.accessToken);
  }
}
