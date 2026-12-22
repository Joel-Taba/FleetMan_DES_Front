/**
 * Reprise d'une session expirée sans quitter la page (guide Yowyob One ID, étape 10) :
 * la page d'origine ouvre le départ SSO dans une fenêtre réduite, le retour
 * `/auth/callback` reconnaît le marqueur de reprise, rend la session par
 * BroadcastChannel (pas window.opener : le portail envoie
 * Cross-Origin-Opener-Policy, qui coupe le lien) puis se ferme.
 */
import type { AuthSession } from "./types";
import { ssoStartUrl } from "@/lib/api/sso";

const CHANNEL_NAME = "fleetman-sso";
const MARKER_KEY = "fleetman-sso-reprise";
/** Au-delà, le marqueur est oublié : un retour normal ne doit pas se fermer tout seul. */
const MARKER_TTL_MS = 15 * 60 * 1000;
const MESSAGE_TYPE = "fleetman:sso";
const ACK_TYPE = "fleetman:sso-ack";

type ResumeMessage = { type: typeof MESSAGE_TYPE; session: AuthSession };

/**
 * Ouvre la fenêtre de reprise. `locked` : écran verrouillé volontairement, on
 * force la saisie du mot de passe (sinon la session encore ouverte sur
 * Yowyob One ID déverrouillerait l'écran sans rien demander).
 * Renvoie `false` si le navigateur a bloqué la fenêtre.
 */
export function openSsoResumePopup(locked = false): boolean {
  if (typeof window === "undefined") return false;
  window.localStorage.setItem(MARKER_KEY, String(Date.now()));
  const popup = window.open(
    ssoStartUrl(locked ? { prompt: "login" } : {}),
    "fleetman-sso",
    "popup=yes,width=480,height=760"
  );
  if (!popup) {
    window.localStorage.removeItem(MARKER_KEY);
    return false;
  }
  return true;
}

/** Lu (et effacé) par la page de retour : vrai si ce retour est une reprise en fenêtre réduite. */
export function consumeSsoResumeMarker(): boolean {
  if (typeof window === "undefined") return false;
  const raw = window.localStorage.getItem(MARKER_KEY);
  if (!raw) return false;
  window.localStorage.removeItem(MARKER_KEY);
  const at = Number(raw);
  return Number.isFinite(at) && Date.now() - at < MARKER_TTL_MS;
}

/**
 * Rend la session à la page d'origine. Résolu à `true` si une page l'a reprise
 * (accusé de réception), `false` sinon (onglet d'origine fermé entre-temps).
 */
export function publishResumedSession(session: AuthSession, timeoutMs = 1500): Promise<boolean> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    const timer = window.setTimeout(() => {
      channel.close();
      resolve(false);
    }, timeoutMs);
    channel.onmessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === ACK_TYPE) {
        window.clearTimeout(timer);
        channel.close();
        resolve(true);
      }
    };
    const message: ResumeMessage = { type: MESSAGE_TYPE, session };
    channel.postMessage(message);
  });
}

/**
 * Écoute les sessions rendues par une fenêtre de reprise. Le listener renvoie
 * `true` s'il a repris la session (accusé envoyé à la fenêtre, qui se ferme).
 */
export function onResumedSession(listener: (session: AuthSession) => boolean): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent) => {
    const data = event.data as Partial<ResumeMessage> | null;
    if (data?.type !== MESSAGE_TYPE || !data.session?.accessToken) return;
    if (listener(data.session)) channel.postMessage({ type: ACK_TYPE });
  };
  return () => channel.close();
}
