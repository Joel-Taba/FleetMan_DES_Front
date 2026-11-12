import { clearSession, getSession } from "@/lib/auth/session";
import { requestReauth } from "@/lib/auth/reauth-bus";
import { refreshSession } from "@/lib/auth/refresh";
import { isAccountRevokedCode } from "@/lib/auth/session-guard";

function leaveToLogin(redirect: boolean, reason?: string): void {
  clearSession();
  if (redirect) {
    const params = reason ? `?reason=${encodeURIComponent(reason)}` : "";
    window.location.replace(`/login${params}`);
  }
}

/**
 * Tente de rétablir une session refusée par le backend et indique si l'appel
 * d'origine peut être rejoué.
 *
 * On tente d'abord un renouvellement 100% silencieux via le refresh token
 * Kernel (rotatif). Issues :
 * - succès (ou token déjà renouvelé par un autre onglet) : rien n'est affiché, `true` ;
 * - incident réseau / service indisponible : on garde la session, la prochaine
 *   requête ou le timer de renouvellement réessaiera, toujours sans pop-up, `false` ;
 * - refresh token définitivement refusé (expiré/révoqué) : seulement alors on
 *   propose la reconnexion EN PLACE via <ReauthModal /> (`true` si l'utilisateur
 *   s'est reconnecté), et en tout dernier recours on efface la session et on
 *   redirige vers /login (`false`).
 */
export async function recoverSession(redirect = true, reason?: string, code?: string): Promise<boolean> {
  if (typeof window === "undefined") {
    clearSession();
    return false;
  }

  // Compte bloqué ou supprimé (403 AUTH_002 / AUTH_003) : le refresh token Kernel reste
  // valable, un renouvellement silencieux laisserait l'utilisateur sur une page dont
  // tous les appels échouent. On ferme la session et on affiche le motif sur /login.
  if (isAccountRevokedCode(code)) {
    leaveToLogin(redirect, reason);
    return false;
  }

  // Session déjà fermée (déconnexion, autre requête qui a abouti à /login) : ne pas
  // rouvrir l'invite de reconnexion.
  if (!getSession()) return false;

  const outcome = await refreshSession();
  if (outcome === "ok") return true;
  if (outcome === "transient") return false;

  const reconnected = await requestReauth(reason);
  // Session mise à jour en place par le modal : la page courante n'a jamais bougé.
  if (reconnected) return true;
  leaveToLogin(redirect, reason);
  return false;
}

/** Variante sans attente, pour les appelants qui ne rejouent pas leur requête. */
export function invalidateSession(redirect = true, reason?: string, code?: string): void {
  void recoverSession(redirect, reason, code);
}
