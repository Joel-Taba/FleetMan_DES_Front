"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthProvider";
import { exchangeSsoCode, SsoExchangeError, ssoStartUrl, type OnboardingStatus } from "@/lib/api/sso";
import { getDashboardPathForUser, getSession } from "@/lib/auth/session";
import type { AuthUser } from "@/lib/auth/types";
import { resolvePostLoginDestination } from "@/lib/auth/post-login";
import { consumeSsoResumeMarker, publishResumedSession } from "@/lib/auth/sso-resume";
import { useLang } from "@/lib/i18n";
import { NoAccessScreen, PendingApprovalScreen } from "./AccessStatusScreens";

type Phase =
  | { kind: "working" }
  | { kind: "error"; message: string; hasSession: boolean }
  | { kind: "pending"; status: OnboardingStatus; user: AuthUser }
  | { kind: "no_access"; status: OnboardingStatus | null }
  | { kind: "resumed" };

function errorMessage(err: unknown): string {
  if (err instanceof SsoExchangeError) {
    switch (err.code) {
      case "invalid_grant":
        return "Ce lien de connexion a déjà servi ou a expiré. Reconnectez-vous.";
      case "login_expired":
      case "invalid_state":
        return "Le délai de connexion est dépassé, ou la connexion a commencé dans un autre navigateur. Recommencez.";
      case "network":
        return "Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez.";
      default:
        return "La connexion n'a pas pu être finalisée. Recommencez.";
    }
  }
  return "La connexion n'a pas pu être finalisée. Recommencez.";
}

/**
 * Retour de Yowyob One ID (`/auth/callback?code&state`). Le code ne sert qu'une
 * fois : un seul échange (garde useRef, même si l'effet est rejoué), et le code
 * est retiré de l'URL tout de suite (ni historique, ni signet).
 */
export function SsoCallback() {
  const { t } = useLang();
  const router = useRouter();
  const { openSession } = useAuth();
  const started = useRef(false);
  const [phase, setPhase] = useState<Phase>({ kind: "working" });

  async function route(user: AuthUser) {
    const destination = await resolvePostLoginDestination(user);
    if (destination.kind === "redirect") {
      router.replace(destination.path);
    } else if (destination.kind === "pending") {
      setPhase({ kind: "pending", status: destination.status, user });
    } else {
      setPhase({ kind: "no_access", status: destination.status });
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const portalError = params.get("error");
    window.history.replaceState(null, "", "/auth/callback");
    const isResume = consumeSsoResumeMarker();

    if (portalError || !code || !state) {
      setPhase({
        kind: "error",
        message:
          portalError === "access_denied"
            ? "Connexion annulée sur Yowyob One ID."
            : "Ce lien de connexion a déjà servi ou a expiré. Reconnectez-vous.",
        hasSession: !!getSession(),
      });
      return;
    }

    void (async () => {
      let session;
      try {
        session = await exchangeSsoCode(code, state);
      } catch (err) {
        setPhase({ kind: "error", message: errorMessage(err), hasSession: !!getSession() });
        return;
      }

      if (isResume) {
        // Fenêtre de reprise : la page d'origine reprend la session, puis on se ferme.
        const taken = await publishResumedSession(session);
        if (taken) {
          setPhase({ kind: "resumed" });
          window.close();
          return;
        }
        // Plus personne n'attend (onglet d'origine fermé) : connexion normale ici.
      }

      const opened = await openSession(session);
      await route(opened.user);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un seul échange par code
  }, []);

  if (phase.kind === "pending") {
    return (
      <PendingApprovalScreen
        organizationName={phase.status.organizationName}
        onRecheck={() => route(phase.user)}
      />
    );
  }

  if (phase.kind === "no_access") {
    return <NoAccessScreen organizationName={phase.status?.organizationName} />;
  }

  if (phase.kind === "resumed") {
    return (
      <div role="status" className="w-full text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
        <h1 className="mt-4 font-display text-2xl font-bold">{t("Session reprise")}</h1>
        <p className="mt-2 text-muted-foreground">
          {t("Vous pouvez fermer cette fenêtre et reprendre votre travail.")}
        </p>
      </div>
    );
  }

  if (phase.kind === "error") {
    const session = phase.hasSession ? getSession() : null;
    return (
      <div className="w-full text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="h-8 w-8" />
        </div>
        <h1 className="mt-6 font-display text-2xl font-bold">{t("Connexion non finalisée")}</h1>
        <p role="alert" className="mt-2 text-muted-foreground">
          {t(phase.message)}
        </p>
        <div className="mt-8 space-y-3">
          {session ? (
            <Button asChild className="w-full">
              <Link href={getDashboardPathForUser(session.user)}>{t("Aller à mon espace")}</Link>
            </Button>
          ) : (
            <Button asChild className="w-full">
              <a href={ssoStartUrl()}>
                <LogIn />
                {t("Se reconnecter avec Yowyob")}
              </a>
            </Button>
          )}
          <Button asChild variant="authOutline" className="w-full">
            <Link href="/login">{t("Retour à la connexion")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div role="status" className="flex w-full flex-col items-center py-6 text-center">
      <Loader2 className="h-10 w-10 animate-spin text-primary" />
      <p className="mt-4 text-muted-foreground">{t("Finalisation de votre connexion…")}</p>
    </div>
  );
}
