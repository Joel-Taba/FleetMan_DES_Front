import { clearSession } from "@/lib/auth/session";
import { requestReauth } from "@/lib/auth/reauth-bus";
import { refreshSession } from "@/lib/auth/refresh";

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
export function invalidateSession(redirect = true, reason?: string): void {
  if (typeof window === "undefined") {
    clearSession();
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
