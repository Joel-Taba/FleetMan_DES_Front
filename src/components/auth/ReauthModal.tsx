"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, Loader2, LogOut } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, loginRequest } from "@/lib/api/mock-wrapper";
import { clearSession, getCurrentUser, getDashboardPathForUser, getSession, saveSession } from "@/lib/auth/session";
import type { AuthSession } from "@/lib/auth/types";
import { registerReauthListener, resolveReauth, unregisterReauthListener } from "@/lib/auth/reauth-bus";
import { onResumedSession, openSsoResumePopup } from "@/lib/auth/sso-resume";
import { fetchSsoConfig, IS_MOCK_MODE, requestSsoLogout, type SsoConfig } from "@/lib/api/sso";
import { purgeOfflineData } from "@/lib/offline/sync/sync-meta";
import { useLang } from "@/lib/i18n";

/** Raison passée à requestReauth quand l'écran a été verrouillé volontairement. */
export const REAUTH_REASON_LOCKED = "locked";

/**
 * Reconnexion en place : affichée quand la session JWT est expirée (ou sur le
 * point de l'être) sans jamais quitter la page courante. Chemin normal :
 * Yowyob One ID dans une fenêtre réduite, la session revient par
 * BroadcastChannel (voir lib/auth/sso-resume). La saisie du mot de passe ne
 * reste qu'en connexion de test (drapeau backend) et en mode maquette.
 */
export function ReauthModal() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locked, setLocked] = useState(false);
  const [config, setConfig] = useState<SsoConfig | null>(null);
  const [popupOpened, setPopupOpened] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const openRef = useRef(false);
  /** Compte affiché au moment de l'expiration : une reprise avec un autre compte recharge l'espace. */
  const expectedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const listener = (nextOpen: boolean, reason?: string) => {
      openRef.current = nextOpen;
      setOpen(nextOpen);
      if (nextOpen) {
        setError(null);
        setPassword("");
        setPopupOpened(false);
        setLocked(reason === REAUTH_REASON_LOCKED);
        expectedUserIdRef.current = getCurrentUser()?.id ?? null;
      }
    };
    registerReauthListener(listener);
    return () => unregisterReauthListener(listener);
  }, []);

  useEffect(() => {
    if (!open || config) return;
    let cancelled = false;
    fetchSsoConfig()
      .then((c) => !cancelled && setConfig(c))
      // Backend injoignable : on propose quand même Yowyob One ID (chemin normal).
      .catch(() => !cancelled && setConfig({ ssoEnabled: true, passwordLoginEnabled: false, portalUrl: null }));
    return () => {
      cancelled = true;
    };
  }, [open, config]);

  // Session rendue par la fenêtre de reprise : la page courante n'a pas bougé.
  useEffect(() => {
    return onResumedSession((resumed) => {
      if (!openRef.current) return false;
      const expected = expectedUserIdRef.current;
      if (expected && resumed.user?.id && resumed.user.id !== expected) {
        // Autre compte : les données affichées ne sont pas les siennes.
        saveSession(resumed);
        window.location.assign(getDashboardPathForUser(resumed.user));
        return true;
      }
      const previous = getSession();
      saveSession({
        accessToken: resumed.accessToken,
        refreshToken: resumed.refreshToken,
        user: { ...previous?.user, ...resumed.user },
      });
      resolveReauth(true);
      return true;
    });
  }, []);

  const showSso = !IS_MOCK_MODE && (config?.ssoEnabled ?? true);
  const showPassword = IS_MOCK_MODE || (config?.passwordLoginEnabled ?? false);

  function handleSsoResume() {
    setError(null);
    if (openSsoResumePopup(locked)) {
      setPopupOpened(true);
    } else {
      setPopupOpened(false);
      setError(t("Votre navigateur a bloqué la fenêtre de connexion. Autorisez les fenêtres pour ce site, puis réessayez."));
    }
  }

  useEffect(() => {
    if (open && showPassword && !showSso) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
      return () => window.clearTimeout(timer);
    }
  }, [open, showPassword, showSso]);

  const currentUser = getCurrentUser();
  const email = currentUser?.email ?? "";
  // Le Kernel authentifie par identifiant (username) ; l'email n'est plus accepté
  // partout comme identifiant de connexion.
  const identifier = currentUser?.username || email;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await loginRequest({ identifier, password });
      const previous = getSession();
      const merged: AuthSession = {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        user: { ...previous?.user, ...result.user },
      };
      saveSession(merged);
      resolveReauth(true);
    } catch (err) {
      // 401 = mauvais mot de passe ; sinon (compte bloqué, service indisponible…) le motif du serveur.
      setError(
        err instanceof ApiError && err.status !== 401 && err.message
          ? err.message
          : t("Mot de passe incorrect. Réessayez.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (leaving) return;
    setLeaving(true);
    // Déconnexion complète (portail compris), sinon la session Yowyob One ID
    // encore ouverte reconnecterait sans rien demander.
    const logoutUrl = await requestSsoLogout();
    if (logoutUrl) {
      void purgeOfflineData();
      clearSession();
      window.location.assign(logoutUrl);
      return;
    }
    setLeaving(false);
    resolveReauth(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && void handleCancel()}>
      <DialogContent className="sm:max-w-sm" onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <div className="mx-auto mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/10">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <DialogTitle className="text-center">{t("Session expirée")}</DialogTitle>
          <DialogDescription className="text-center">
            {t("Pour continuer sans perdre votre page actuelle, reconnectez-vous. Vos données non enregistrées restent affichées.")}
          </DialogDescription>
        </DialogHeader>

        {showSso && (
          <div className="space-y-3">
            <Button type="button" className="w-full gap-2" onClick={handleSsoResume}>
              <ExternalLink className="h-4 w-4" />
              {popupOpened ? t("Rouvrir la fenêtre de connexion") : t("Se reconnecter avec Yowyob")}
            </Button>
            {popupOpened && (
              <p role="status" className="text-center text-sm text-muted-foreground">
                {t("Terminez la connexion dans la fenêtre Yowyob One ID : cette page reprendra automatiquement.")}
              </p>
            )}
          </div>
        )}

        {showSso && showPassword && (
          <div className="relative my-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">{t("Connexion de test")}</span>
            </div>
          </div>
        )}

        {showPassword && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reauth-email">{t("Identifiant Yowyob ou email")}</Label>
              <Input id="reauth-email" value={identifier} disabled readOnly />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reauth-password">{t("Mot de passe")}</Label>
              <Input
                id="reauth-password"
                ref={inputRef}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <Button
              type="submit"
              variant={showSso ? "outline" : "default"}
              disabled={submitting || !password.trim()}
              className="w-full gap-2"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Se reconnecter")}
            </Button>
          </form>
        )}

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="pt-2">
          <Button type="button" variant="outline" onClick={() => void handleCancel()} disabled={leaving} className="gap-2">
            {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            {t("Se déconnecter")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
