import { clearSession } from "@/lib/auth/session";
import { requestReauth } from "@/lib/auth/reauth-bus";
import { refreshSession } from "@/lib/auth/refresh";
import { isAccountRevokedCode } from "@/lib/auth/session-guard";

/**
 * Réagit à une session invalide (JWT expiré / refusé par le backend).
 *
 * On tente d'abord un renouvellement 100% silencieux via le refresh token
 * Kernel (rotatif). Issues :
 * - succès (ou token déjà renouvelé par un autre onglet) : rien n'est affiché ;
 * - incident réseau / service indisponible : on garde la session, la prochaine
 *   requête ou le timer de renouvellement réessaiera, toujours sans pop-up ;
 * - refresh token définitivement refusé (expiré/révoqué) : seulement alors on
 *   propose la reconnexion EN PLACE via <ReauthModal />, et en tout dernier
 *   recours on efface la session et on redirige vers /login.
 */
export function invalidateSession(redirect = true, reason?: string, code?: string): void {
  if (typeof window === "undefined") {
    clearSession();
    return;
  }

  // Compte bloqué ou supprimé (403 AUTH_002 / AUTH_003) : le refresh token Kernel reste
  // valable, un renouvellement silencieux laisserait l'utilisateur sur une page dont
  // tous les appels échouent. On ferme la session et on affiche le motif sur /login.
  if (isAccountRevokedCode(code)) {
    clearSession();
    if (redirect) {
      const params = reason ? `?reason=${encodeURIComponent(reason)}` : "";
      window.location.replace(`/login${params}`);
    }
    return;
  }

  void refreshSession().then((outcome) => {
    if (outcome !== "invalid") return;

    void requestReauth(reason).then((reconnected) => {
      if (reconnected) {
        // Session mise à jour en place par le modal : rien d'autre à faire, la page
        // courante n'a jamais bougé.
        return;
      }
      clearSession();
      if (redirect) {
        const params = reason ? `?reason=${encodeURIComponent(reason)}` : "";
        window.location.replace(`/login${params}`);
      }
    });
  });
}
