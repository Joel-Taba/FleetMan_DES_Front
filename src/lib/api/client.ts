import type { AuthPayload, LoginPayload } from "@/lib/auth/types";
import type { UserRole } from "@/lib/types";
import {
  getAccessToken,
  getSession,
  canRefreshSession,
  isAccessTokenExpired,
  syncSessionRolesFromToken,
} from "@/lib/auth/session";
import { refreshSession, tryProactiveRefresh, type RefreshOutcome } from "@/lib/auth/refresh";
import { isAccountRevokedCode, shouldInvalidateSession } from "@/lib/auth/session-guard";
import { invalidateSession, recoverSession } from "@/lib/auth/invalidate-session";
import { tr } from "@/lib/i18n-messages";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8080";

export class ApiError extends Error {
  status: number;
  /** Code métier renvoyé par le backend (ex. `AUTH_008`), si présent. */
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Enveloppe common-core `{ success, message, data, timestamp }`. */
type ApiEnvelope<T> = {
  success: boolean;
  message?: string | null;
  data: T;
  timestamp?: string;
};

function isApiEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    "data" in value &&
    typeof (value as ApiEnvelope<unknown>).success === "boolean"
  );
}

/**
 * Déballe `response.data` lorsque le backend renvoie une ApiResponse,
 * sans casser les endpoints qui renvoient encore le payload brut.
 */
export function unwrapApiData<T>(body: T | ApiEnvelope<T>): T {
  if (isApiEnvelope(body)) {
    if (body.success === false) {
      throw new ApiError(body.message ?? "Erreur API", 400);
    }
    return body.data as T;
  }
  return body as T;
}

async function parseErrorBody(res: Response): Promise<Record<string, unknown>> {
  try {
    const body = await res.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function errorMessageFromBody(status: number, body: Record<string, unknown>): string {
  const detail = body.detail ?? body.message ?? body.error;
  return typeof detail === "string" ? detail : `Erreur ${status}`;
}

function isAuthFailure(status: number, body: Record<string, unknown>, message: string): boolean {
  return shouldInvalidateSession(status, body, message);
}

type AuthorizedFetchResult = {
  res: Response;
  /** Issue du renouvellement tenté suite à un 401 (absent si aucun n'a été nécessaire). */
  refreshOutcome?: RefreshOutcome;
};

/**
 * Point d'entrée unique des appels authentifiés (JSON, blob, multipart) :
 * - renouvellement anticipé si le JWT expire bientôt ;
 * - sur 401 : rejoue directement si le token a déjà été renouvelé entre-temps
 *   (requête concurrente / autre onglet), sinon un seul refresh partagé puis
 *   un seul rejeu de la requête d'origine.
 */
async function fetchWithAuth(
  path: string,
  options: RequestInit,
  auth: boolean
): Promise<AuthorizedFetchResult> {
  if (auth) {
    syncSessionRolesFromToken();
    await tryProactiveRefresh();
  }
  let usedToken: string | null = null;
  const buildHeaders = () => {
    const headers = new Headers(options.headers);
    const isForm = typeof FormData !== "undefined" && options.body instanceof FormData;
    if (!headers.has("Content-Type") && options.body && !isForm) {
      headers.set("Content-Type", "application/json");
    }
    if (auth) {
      usedToken = getAccessToken();
      if (usedToken) headers.set("Authorization", `Bearer ${usedToken}`);
    }
    return headers;
  };

  const url = /^https?:\/\//.test(path) ? path : `${API_BASE}${path}`;
  const doFetch = () => fetch(url, { ...options, headers: buildHeaders() });

  let res = await doFetch();
  let refreshOutcome: RefreshOutcome | undefined;
  if (auth && res.status === 401 && usedToken) {
    const current = getAccessToken();
    if (current && current !== usedToken && !isAccessTokenExpired(current, 0)) {
      res = await doFetch();
    } else {
      const session = getSession();
      if (session && canRefreshSession(session)) {
        refreshOutcome = await refreshSession(usedToken);
        if (refreshOutcome === "ok") {
          res = await doFetch();
        }
      }
    }
  }
  return { res, refreshOutcome };
}

type RecoveredFetchResult = AuthorizedFetchResult & {
  /** L'échec d'authentification a déjà été traité (session rétablie ou fermée). */
  handled?: boolean;
};

/**
 * Appel authentifié qui, si la session est refusée, attend son rétablissement
 * (refresh silencieux ou reconnexion dans <ReauthModal />) puis rejoue l'appel
 * une fois : la page reçoit ses données au lieu d'une erreur « session expirée »
 * qui resterait affichée après la reconnexion.
 */
async function fetchWithRecovery(
  path: string,
  options: RequestInit,
  redirect: boolean
): Promise<RecoveredFetchResult> {
  const first = await fetchWithAuth(path, options, true);
  if (first.res.ok || !redirect || first.refreshOutcome === "transient") return first;
  const body = await parseErrorBody(first.res.clone());
  const message = errorMessageFromBody(first.res.status, body);
  if (!isAuthFailure(first.res.status, body, message)) return first;
  const code = typeof body.code === "string" ? body.code : undefined;
  if (!(await recoverSession(true, message, code))) return { ...first, handled: true };
  return fetchWithAuth(path, options, true);
}

/**
 * `fetch` authentifié avec renouvellement silencieux + rejeu sur 401, pour les
 * appels qui ont besoin de la `Response` brute (upload, export, sync…).
 * `path` peut être relatif à l'API ou une URL absolue.
 */
export async function authorizedFetch(path: string, options: RequestInit = {}): Promise<Response> {
  return (await fetchWithRecovery(path, options, true)).res;
}

export type ApiFetchOptions = {
  /** Redirige vers /login en cas d'échec d'authentification (défaut: true). */
  redirectOnAuthFailure?: boolean;
};

function handleAuthFailure(
  message: string,
  redirect: boolean,
  refreshOutcome?: RefreshOutcome,
  status = 401,
  code?: string,
  handled = false
): never {
  // Incident réseau pendant le renouvellement : la session reste utilisable,
  // aucune invite de reconnexion (le prochain appel réessaiera).
  if (!handled && (refreshOutcome !== "transient" || isAccountRevokedCode(code))) {
    invalidateSession(redirect, message, code);
  }
  throw new ApiError(message || tr("Session expirée. Veuillez vous reconnecter."), status, code);
}

/**
 * Traite une réponse en erreur d'un appel authentifié : invite de reconnexion
 * uniquement si la session est vraiment perdue, puis lève une ApiError.
 * Exporté pour les appels qui passent par `authorizedFetch`.
 */
export async function throwApiError(
  res: Response,
  redirectOnAuthFailure = true,
  refreshOutcome?: RefreshOutcome,
  handled = false
): Promise<never> {
  const body = await parseErrorBody(res);
  const message = errorMessageFromBody(res.status, body);
  const code = typeof body.code === "string" ? body.code : undefined;
  if (isAuthFailure(res.status, body, message)) {
    handleAuthFailure(message, redirectOnAuthFailure, refreshOutcome, res.status, code, handled);
  }
  throw new ApiError(message, res.status, code);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  auth = true,
  fetchOptions: ApiFetchOptions = {}
): Promise<T> {
  const redirectOnAuthFailure = fetchOptions.redirectOnAuthFailure ?? true;
  const { res, refreshOutcome, handled }: RecoveredFetchResult = auth
    ? await fetchWithRecovery(path, options, redirectOnAuthFailure)
    : await fetchWithAuth(path, options, false);

  if (!res.ok) {
    if (auth) await throwApiError(res, redirectOnAuthFailure, refreshOutcome, handled);
    const body = await parseErrorBody(res);
    const message = errorMessageFromBody(res.status, body);
    throw new ApiError(message, res.status, typeof body.code === "string" ? body.code : undefined);
  }
  if (res.status === 204) return undefined as T;
  // Corps vide (ex. DELETE/PATCH void avec Content-Length 0)
  const contentLength = res.headers.get("content-length");
  if (contentLength === "0") return undefined as T;
  const text = await res.text();
  if (!text || !text.trim()) return undefined as T;
  const body = JSON.parse(text);
  return unwrapApiData<T>(body);
}

function mapAuthResponse(data: AuthPayload) {
  const clean = (value?: string | null) => (value && value !== "null" ? value : "");
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    user: {
      id: data.user.id,
      username: clean(data.user.username) || data.user.email?.split("@")[0] || data.user.id,
      email: data.user.email,
      phone: data.user.phone,
      firstName: clean(data.user.firstName),
      lastName: clean(data.user.lastName),
      roles: data.user.roles as UserRole[],
      photoUrl: data.user.photoUrl,
    },
  };
}

export async function loginRequest(payload: LoginPayload) {
  // apiFetch déballe déjà ApiResponse → AuthPayload
  const data = await apiFetch<AuthPayload>(
    "/api/v1/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    false
  );
  return mapAuthResponse(data);
}

export async function forgotPasswordRequest(email: string): Promise<void> {
  await apiFetch<unknown>(
    "/api/v1/auth/forgot-password",
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
    false
  );
}

export async function resetPasswordRequest(
  resetToken: string,
  newPassword: string
): Promise<void> {
  await apiFetch<unknown>(
    "/api/v1/auth/reset-password",
    {
      method: "POST",
      body: JSON.stringify({ resetToken, newPassword }),
    },
    false
  );
}

/**
 * GET authentifié d'un fichier binaire (ex. `/api/v1/files/...`, protégé côté back).
 * Une balise <img>/<iframe> n'envoie pas le Bearer : l'appelant affiche le Blob via une
 * URL `blob:` (voir lib/files/secure-file.ts).
 */
export async function apiFetchBlob(path: string): Promise<Blob> {
  const { res, refreshOutcome, handled } = await fetchWithRecovery(path, { method: "GET" }, true);
  if (!res.ok) await throwApiError(res, true, refreshOutcome, handled);
  return res.blob();
}

/** POST multipart/form-data (ne force pas Content-Type JSON). */
export async function apiFetchFormData<T>(
  path: string,
  form: FormData,
  auth = true,
  fetchOptions: ApiFetchOptions = {}
): Promise<T> {
  const redirectOnAuthFailure = fetchOptions.redirectOnAuthFailure ?? true;
  const { res, refreshOutcome, handled }: RecoveredFetchResult = auth
    ? await fetchWithRecovery(path, { method: "POST", body: form }, redirectOnAuthFailure)
    : await fetchWithAuth(path, { method: "POST", body: form }, false);

  if (!res.ok) {
    if (auth) await throwApiError(res, redirectOnAuthFailure, refreshOutcome, handled);
    const body = await parseErrorBody(res);
    throw new ApiError(errorMessageFromBody(res.status, body), res.status);
  }
  if (res.status === 204) return undefined as T;
  const contentLength = res.headers.get("content-length");
  if (contentLength === "0") return undefined as T;
  const text = await res.text();
  if (!text || !text.trim()) return undefined as T;
  return unwrapApiData<T>(JSON.parse(text));
}

export { API_BASE };
