/**
 * Connexion par Yowyob One ID (SSO) : le backend Spring sert d'intermédiaire
 * (il détient le client ID, l'App Key et le vérificateur PKCE). Le front ne fait
 * que des redirections vers `/api/v1/auth/sso/start` et l'échange du code reçu
 * sur `/auth/callback`. Voir .agent-state/sso/CONTRACT.md.
 */
import type { AuthSession } from "@/lib/auth/types";
import type { AuthPayload } from "@/lib/auth/types";
import { getSession } from "@/lib/auth/session";
import { API_BASE, ApiError, mapAuthResponse, unwrapApiData } from "./client";
import { apiFetch } from "./mock-wrapper";
import type { RegisterManagerDocument } from "./public";

export const IS_MOCK_MODE = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export type SsoPrompt = "login" | "create" | "select_account";

export type SsoConfig = {
  ssoEnabled: boolean;
  passwordLoginEnabled: boolean;
  portalUrl: string | null;
};

/** Adresse de départ du parcours SSO (lien <a> simple : le backend répond par une redirection 302). */
export function ssoStartUrl(
  options: { prompt?: SsoPrompt; organizationId?: string; agencyId?: string } = {}
): string {
  const params = new URLSearchParams();
  if (options.prompt) params.set("prompt", options.prompt);
  if (options.organizationId) params.set("organization_id", options.organizationId);
  if (options.agencyId) params.set("agency_id", options.agencyId);
  const query = params.toString();
  return `${API_BASE}/api/v1/auth/sso/start${query ? `?${query}` : ""}`;
}

let configPromise: Promise<SsoConfig> | null = null;

/**
 * Configuration publique du SSO. Mode maquette : pas de backend, la connexion
 * simulée par mot de passe reste la seule disponible.
 */
export function fetchSsoConfig(): Promise<SsoConfig> {
  if (IS_MOCK_MODE) {
    return Promise.resolve({ ssoEnabled: false, passwordLoginEnabled: true, portalUrl: null });
  }
  if (!configPromise) {
    configPromise = fetch(`${API_BASE}/api/v1/auth/sso/config`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new ApiError(`Erreur ${res.status}`, res.status);
        const raw = unwrapApiData<Partial<SsoConfig>>(await res.json());
        return {
          ssoEnabled: raw.ssoEnabled !== false,
          passwordLoginEnabled: raw.passwordLoginEnabled === true,
          portalUrl: typeof raw.portalUrl === "string" && raw.portalUrl ? raw.portalUrl.replace(/\/$/, "") : null,
        };
      })
      .catch((err) => {
        configPromise = null; // nouvel essai au prochain appel
        throw err;
      });
  }
  return configPromise;
}

export type SsoExchangeErrorCode =
  | "login_expired"
  | "invalid_state"
  | "invalid_grant"
  | "sso_error"
  | "network";

export class SsoExchangeError extends Error {
  code: SsoExchangeErrorCode;
  constructor(code: SsoExchangeErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

/**
 * Échange le code reçu de Yowyob One ID contre une session FleetMan. Le corps
 * de la réponse est celui de l'ancienne connexion par mot de passe : même
 * session, même stockage. `credentials: "include"` envoie le cookie HttpOnly
 * qui lie le parcours à ce navigateur.
 */
export async function exchangeSsoCode(code: string, state: string): Promise<AuthSession> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/v1/auth/sso/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      cache: "no-store",
      body: JSON.stringify({ code, state }),
    });
  } catch {
    throw new SsoExchangeError("network");
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const record = (body ?? {}) as Record<string, unknown>;
    const raw = typeof record.error === "string" ? record.error : "sso_error";
    const known: SsoExchangeErrorCode[] = ["login_expired", "invalid_state", "invalid_grant", "sso_error"];
    const code = known.includes(raw as SsoExchangeErrorCode) ? (raw as SsoExchangeErrorCode) : "sso_error";
    throw new SsoExchangeError(code, typeof record.message === "string" ? record.message : undefined);
  }
  const payload = unwrapApiData<AuthPayload>(body as AuthPayload);
  if (!payload?.accessToken) throw new SsoExchangeError("sso_error");
  return mapAuthResponse(payload);
}

/**
 * Déconnexion complète : révocation au noyau par le backend, puis adresse du
 * portail qui ferme aussi la session Yowyob One ID. Renvoie l'adresse où
 * envoyer le navigateur, ou `null` (déconnexion locale seulement).
 * À appeler AVANT d'effacer la session locale (il faut le jeton).
 */
export async function requestSsoLogout(): Promise<string | null> {
  if (IS_MOCK_MODE) return null;
  const session = getSession();
  if (session) {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/sso/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
        body: JSON.stringify({ refreshToken: session.refreshToken || undefined }),
      });
      if (res.ok) {
        const data = unwrapApiData<{ logoutUrl?: string }>(await res.json());
        if (typeof data?.logoutUrl === "string" && /^https?:\/\//.test(data.logoutUrl)) {
          return data.logoutUrl;
        }
      }
    } catch {
      /* repli ci-dessous */
    }
  }
  // Repli : le jeton n'a pas pu être révoqué (expiré, réseau), on ferme au moins
  // la session du portail pour ne pas être reconnecté en silence.
  try {
    const config = await fetchSsoConfig();
    if (config.ssoEnabled && config.portalUrl) {
      const back = `${window.location.origin}/login`;
      return `${config.portalUrl}/logout?post_logout_redirect_uri=${encodeURIComponent(back)}`;
    }
  } catch {
    /* backend injoignable : déconnexion locale */
  }
  return null;
}

export type OnboardingState = "READY" | "NEEDS_COMPANY" | "PENDING_APPROVAL" | "NO_ACCESS";

export type OnboardingStatus = {
  state: OnboardingState;
  organizationId?: string | null;
  organizationName?: string | null;
  role?: string | null;
};

export async function fetchOnboardingStatus(): Promise<OnboardingStatus> {
  if (IS_MOCK_MODE) return { state: "READY" };
  const raw = await apiFetch<OnboardingStatus>("/api/v1/onboarding/status", {}, true, {
    redirectOnAuthFailure: false,
  });
  const states: OnboardingState[] = ["READY", "NEEDS_COMPANY", "PENDING_APPROVAL", "NO_ACCESS"];
  const state = states.includes(raw?.state as OnboardingState) ? raw.state : "NO_ACCESS";
  return { ...raw, state };
}

/** Dossier légal de l'entreprise : mêmes champs que l'ancienne inscription, sans le compte personnel. */
export type OnboardingCompanyBody = {
  companyName: string;
  phone: string;
  requestedPlanId?: string;
  requestedBillingCycle?: "MONTHLY" | "ANNUAL";
  documents: RegisterManagerDocument[];
};

export function submitOnboardingCompany(body: OnboardingCompanyBody) {
  if (IS_MOCK_MODE) {
    return Promise.resolve({ state: "PENDING_APPROVAL" as OnboardingState });
  }
  return apiFetch<{ state?: OnboardingState } | undefined>(
    "/api/v1/onboarding/company",
    { method: "POST", body: JSON.stringify(body) },
    true,
    { redirectOnAuthFailure: false }
  );
}

/** Plan choisi sur la page tarifs avant de partir créer son compte sur Yowyob One ID. */
const PLAN_KEY = "fleetman-onboarding-plan";

export function rememberRequestedPlan(planId: string | null, cycle: string | null): void {
  if (typeof window === "undefined") return;
  if (!planId) {
    window.localStorage.removeItem(PLAN_KEY);
    return;
  }
  window.localStorage.setItem(
    PLAN_KEY,
    JSON.stringify({ planId, cycle: cycle === "ANNUAL" ? "ANNUAL" : "MONTHLY" })
  );
}

export function readRequestedPlan(): { planId: string; cycle: "MONTHLY" | "ANNUAL" } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PLAN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { planId?: string; cycle?: string };
    if (!parsed.planId) return null;
    return { planId: parsed.planId, cycle: parsed.cycle === "ANNUAL" ? "ANNUAL" : "MONTHLY" };
  } catch {
    return null;
  }
}

export function forgetRequestedPlan(): void {
  if (typeof window !== "undefined") window.localStorage.removeItem(PLAN_KEY);
}
