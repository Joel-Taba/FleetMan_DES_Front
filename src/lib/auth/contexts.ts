import { API_BASE, authorizedFetch, apiFetch, ApiError, mapAuthResponse, unwrapApiData } from "@/lib/api/client";
import type { AuthPayload, AuthSession } from "@/lib/auth/types";
import { decodeJwtPayload, getDashboardPathForUser, getSession, saveSession } from "@/lib/auth/session";
import { clearQueryCache } from "@/lib/query-cache";
import { purgeOfflineData } from "@/lib/offline/sync/sync-meta";
import { countPendingMutations } from "@/lib/offline/queue/mutation-queue";

/**
 * Contextes de travail Yowyob (organisation = entreprise cliente, agence = flotte).
 * Relais backend de GET /api/auth/me/contexts et POST /api/auth/switch-context (cahier SSO, étape 5).
 * Le contexte vit dans le JETON signé : changer d'entreprise ou d'agence remplace donc les jetons
 * de la session, jamais seulement un identifiant noté dans le navigateur.
 */

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export type WorkAgency = {
  agencyId: string;
  code?: string | null;
  name?: string | null;
  headquarter?: boolean;
};

export type WorkContext = {
  tenantId: string;
  tenantKind?: string | null;
  organizationId: string;
  organizationCode?: string | null;
  organizationName?: string | null;
  organizationWide?: boolean;
  agencies?: WorkAgency[];
  eligible?: boolean;
  reason?: string | null;
  current?: boolean;
};

export type WorkContexts = {
  application?: { clientId?: string; name?: string; accessServiceCode?: string | null } | null;
  current?: { tenantId?: string | null; organizationId?: string | null; agencyId?: string | null } | null;
  contexts: WorkContext[];
};

/** Contexte porté par la session courante ; agencyId absent = jeton de toute l'entreprise. */
export type CurrentWorkContext = {
  tenantId: string | null;
  organizationId: string | null;
  agencyId: string | null;
};

/** Session enrichie du contexte (champs optionnels renvoyés par le login / l'échange SSO). */
type ContextSession = AuthSession & {
  tenantId?: string | null;
  organizationId?: string | null;
  agencyId?: string | null;
};

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() && value !== "null" ? value : null;
}

/**
 * Lu À CHAQUE APPEL dans la session (jamais dans un état React figé) : champs de session
 * d'abord, puis revendications du jeton (organizationId/oid, agencyId/aid, tenantId/tid).
 */
export function getCurrentWorkContext(): CurrentWorkContext {
  const session = getSession() as ContextSession | null;
  if (!session) return { tenantId: null, organizationId: null, agencyId: null };
  const claims = decodeJwtPayload(session.accessToken) ?? {};
  return {
    tenantId: str(session.tenantId) ?? str(claims.tenantId) ?? str(claims.tid),
    organizationId: str(session.organizationId) ?? str(claims.organizationId) ?? str(claims.oid),
    agencyId: str(session.agencyId) ?? str(claims.agencyId) ?? str(claims.aid),
  };
}

/** Le jeton courant est limité à une agence (gestionnaire rattaché à ses flottes). */
export function isAgencyScopedSession(): boolean {
  return getCurrentWorkContext().agencyId != null;
}

function normalizeContexts(raw: unknown): WorkContexts | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  // Relais du noyau : `{ data: { contexts } }` toléré en plus de `{ contexts }`.
  const body = Array.isArray(obj.contexts) ? obj : (obj.data as Record<string, unknown> | undefined);
  if (!body || !Array.isArray(body.contexts)) return null;
  const contexts = (body.contexts as WorkContext[]).filter((c) => c && str(c.tenantId) && str(c.organizationId));
  return {
    application: (body.application as WorkContexts["application"]) ?? null,
    current: (body.current as WorkContexts["current"]) ?? null,
    contexts,
  };
}

function mockContexts(): WorkContexts {
  const current = getCurrentWorkContext();
  const tenantId = current.tenantId ?? "00000000-0000-4000-8000-000000000001";
  const organizationId = current.organizationId ?? "00000000-0000-4000-8000-000000000002";
  return {
    application: { clientId: "fleetman", name: "FleetMan", accessServiceCode: null },
    current: { tenantId, organizationId, agencyId: current.agencyId },
    contexts: [
      {
        tenantId,
        organizationId,
        organizationName: "Entreprise de démonstration",
        organizationWide: true,
        agencies: [],
        eligible: true,
        reason: null,
        current: true,
      },
    ],
  };
}

let cache: { token: string; promise: Promise<WorkContexts | null> } | null = null;

/**
 * Contextes de la personne pour FleetMan, mémorisés pour le jeton courant.
 * `null` : fonction indisponible (404, noyau trop ancien) ou erreur, la fonction est masquée.
 */
export function loadWorkContexts(force = false): Promise<WorkContexts | null> {
  const token = getSession()?.accessToken ?? "";
  if (!token) return Promise.resolve(null);
  if (!force && cache && cache.token === token) return cache.promise;
  const promise = (async () => {
    if (USE_MOCK) return mockContexts();
    try {
      const raw = await apiFetch<unknown>("/api/v1/auth/contexts", { method: "GET" }, true, {
        redirectOnAuthFailure: false,
      });
      return normalizeContexts(raw);
    } catch {
      return null;
    }
  })();
  cache = { token, promise };
  promise.then((value) => {
    if (value === null && cache?.promise === promise) cache = null;
  });
  return promise;
}

export type SwitchTarget = { tenantId: string; organizationId: string; agencyId: string | null };

export type SwitchOutcome =
  | { kind: "ok"; session: AuthSession }
  | { kind: "mfa"; url: string }
  | { kind: "denied"; message: string; code?: string }
  | { kind: "unsupported" }
  | { kind: "pending"; count: number }
  | { kind: "error"; message: string };

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    const text = await res.text();
    const body = text.trim() ? JSON.parse(text) : {};
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function pick(body: Record<string, unknown>, key: string): unknown {
  if (key in body) return body[key];
  const data = body.data as Record<string, unknown> | undefined;
  return data && typeof data === "object" ? data[key] : undefined;
}

/**
 * Appelle POST /api/v1/auth/switch-context et, sur 200, REMPLACE les jetons de la session.
 * Ne recharge pas la page : voir `applySwitchedSession`.
 */
export async function switchWorkContext(target: SwitchTarget): Promise<SwitchOutcome> {
  if (USE_MOCK) return { kind: "unsupported" };
  // Modifications hors ligne pas encore envoyées : elles appartiennent au contexte courant,
  // les rejouer avec le nouveau jeton les enverrait dans la mauvaise entreprise.
  try {
    const count = await countPendingMutations();
    if (count > 0) return { kind: "pending", count };
  } catch {
    /* base hors ligne indisponible : rien en attente */
  }
  let res: Response;
  try {
    res = await authorizedFetch("/api/v1/auth/switch-context", {
      method: "POST",
      body: JSON.stringify(target),
    });
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : "" };
  }
  const body = await readJson(res);
  if (res.status === 202) {
    const ssoUrl = str(pick(body, "ssoUrl"));
    const fallback = `/api/v1/auth/sso/start?prompt=select_account&organization_id=${encodeURIComponent(target.organizationId)}`;
    return { kind: "mfa", url: new URL(ssoUrl ?? fallback, `${API_BASE}/`).toString() };
  }
  if (res.status === 404) return { kind: "unsupported" };
  if (res.status === 403) {
    const message = str(pick(body, "message")) ?? "";
    return { kind: "denied", message, code: str(pick(body, "errorCode")) ?? str(pick(body, "code")) ?? undefined };
  }
  if (!res.ok) {
    return { kind: "error", message: str(pick(body, "message")) ?? str(pick(body, "detail")) ?? "" };
  }
  let payload: AuthPayload & { agencyId?: string | null; organizationId?: string | null; tenantId?: string | null };
  try {
    payload = unwrapApiData(body as unknown as typeof payload);
    if (!payload?.accessToken || !payload.user) throw new ApiError("", res.status);
  } catch {
    return { kind: "error", message: "" };
  }
  const previous = getSession();
  const mapped = mapAuthResponse(payload);
  const next: ContextSession = {
    ...mapped,
    user: {
      ...mapped.user,
      firstName: mapped.user.firstName || previous?.user.firstName || "",
      lastName: mapped.user.lastName || previous?.user.lastName || "",
      photoUrl: mapped.user.photoUrl ?? previous?.user.photoUrl,
      phone: mapped.user.phone ?? previous?.user.phone,
    },
    tenantId: str(payload.tenantId) ?? target.tenantId,
    organizationId: str(payload.organizationId) ?? target.organizationId,
    // Champ absent = jeton de toute l'entreprise, sauf si l'on a demandé une agence.
    agencyId: payload.agencyId !== undefined ? str(payload.agencyId) : target.agencyId,
  };
  saveSession(next);
  cache = null;
  return { kind: "ok", session: next };
}

/**
 * Après un changement réussi : vide les caches (mémoire et hors ligne, données de l'ancien
 * contexte) puis recharge entièrement l'espace du rôle, qui peut changer d'une entreprise à l'autre.
 */
export async function applySwitchedSession(session: AuthSession): Promise<void> {
  clearQueryCache();
  try {
    await purgeOfflineData();
  } catch {
    /* base hors ligne indisponible : le rechargement suffit */
  }
  window.location.assign(getDashboardPathForUser(session.user));
}
