"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Eye, EyeOff, FlaskConical, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthProvider";
import { ApiError } from "@/lib/api/mock-wrapper";
import { fetchSsoConfig, IS_MOCK_MODE, ssoStartUrl, type SsoConfig } from "@/lib/api/sso";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Messages `?erreur=` posés par le backend ou la page de retour. */
const SSO_ERRORS: Record<string, string> = {
  "sso-indisponible":
    "La connexion par Yowyob One ID est momentanément indisponible. Réessayez dans quelques instants.",
  "sso-echec": "La connexion n'a pas pu être finalisée. Recommencez.",
};

function PasswordLoginForm({ secondary }: { secondary: boolean }) {
  const { t } = useLang();
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const identifier = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    try {
      await login(identifier, password);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.status === 401 && err.code === "AUTH_008"
            ? err.message // adresse personnelle refusée : identifiant Yowyob envoyé par email
            : err.status === 401
            ? t("Identifiants incorrects. Vérifiez votre identifiant et mot de passe.")
            : err.status === 404
              ? t("La connexion de test est désactivée sur ce serveur.")
              : err.status === 503
                ? t("Le service d'authentification est temporairement indisponible. Vérifiez votre connexion internet et réessayez.")
                : err.message
          : t("Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.");
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    // method="post" : envoyé avant l'hydratation, le formulaire natif mettait le mot de passe dans l'URL.
    <form method="post" onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {/* type="text" : le Kernel attend l'identifiant Yowyob, pas forcément une adresse email. */}
        <Label htmlFor="email">{t("Identifiant Yowyob ou email")}</Label>
        <Input
          id="email"
          name="email"
          type="text"
          placeholder={t("identifiant Yowyob")}
          required
          autoComplete="username"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">{t("Mot de passe")}</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            required
            autoComplete="current-password"
            className="pr-11"
          />
          <button
            type="button"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? t("Masquer le mot de passe") : t("Afficher le mot de passe")}
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <Button type="submit" variant={secondary ? "authOutline" : "default"} className="w-full" disabled={loading}>
        {loading ? t("Connexion...") : t("Se connecter")}
      </Button>
    </form>
  );
}

export function LoginForm() {
  const { t } = useLang();
  const [config, setConfig] = useState<SsoConfig | null>(
    IS_MOCK_MODE ? { ssoEnabled: false, passwordLoginEnabled: true, portalUrl: null } : null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("reason");
    const erreur = params.get("erreur");
    if (erreur) {
      setNotice(t(SSO_ERRORS[erreur] ?? SSO_ERRORS["sso-echec"]));
    } else if (reason) {
      setNotice(decodeURIComponent(reason));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lu une fois à l'arrivée
  }, []);

  useEffect(() => {
    if (IS_MOCK_MODE) return;
    let cancelled = false;
    fetchSsoConfig()
      .then((c) => !cancelled && setConfig(c))
      // Backend injoignable : on garde le chemin normal (Yowyob One ID), sans connexion de test.
      .catch(() => !cancelled && setConfig({ ssoEnabled: true, passwordLoginEnabled: false, portalUrl: null }));
    return () => {
      cancelled = true;
    };
  }, []);

  const showSso = !IS_MOCK_MODE && (config?.ssoEnabled ?? true);
  const showPassword = config?.passwordLoginEnabled ?? false;

  return (
    <div className="w-full">
      <h1 className="font-display text-3xl font-bold text-foreground">{t("Bon retour parmi nous")}</h1>
      <p className="mt-2 text-muted-foreground">{t("Connectez-vous à votre compte FleetMan")}</p>

      {notice && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {notice}
        </p>
      )}

      {showSso && (
        <div className="mt-8 space-y-3">
          {/* Liens <a> simples (pas next/link) : le backend répond par une redirection vers le portail. */}
          <Button asChild className="w-full">
            <a href={ssoStartUrl()}>
              <LogIn />
              {t("Se connecter avec Yowyob")}
            </a>
          </Button>
          <Button asChild variant="authOutline" className="w-full">
            <a href={ssoStartUrl({ prompt: "create" })}>
              <UserPlus />
              {t("Créer un compte")}
            </a>
          </Button>
          <p className="pt-1 text-center text-xs text-muted-foreground">
            {t("Un seul compte Yowyob One ID pour toutes les applications Yowyob : votre mot de passe et la vérification en deux étapes sont gérés sur le portail.")}
          </p>
        </div>
      )}

      {showPassword && !showSso && (
        <div className="mt-8">
          <PasswordLoginForm secondary={false} />
        </div>
      )}

      {showPassword && showSso && (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-muted/30">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={testOpen}
            aria-controls="password-test-login"
            onClick={() => setTestOpen((v) => !v)}
          >
            <span className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4" />
              {t("Connexion de test")}
            </span>
            <ChevronDown className={cn("h-4 w-4 transition-transform", testOpen && "rotate-180")} />
          </button>
          {testOpen && (
            <div id="password-test-login" className="space-y-4 px-4 pb-4">
              <p className="text-xs text-muted-foreground">
                {t("Réservée au développement et aux scripts de test : identifiant et mot de passe d'un compte de démonstration.")}
              </p>
              <PasswordLoginForm secondary />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
