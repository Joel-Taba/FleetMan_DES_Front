"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchSsoConfig } from "@/lib/api/sso";
import { useLang } from "@/lib/i18n";

/**
 * Mot de passe oublié / nouveau mot de passe : le mot de passe appartient au
 * compte Yowyob One ID, FleetMan ne le gère plus.
 */
export function PasswordOnPortal() {
  const { t } = useLang();
  const [portalUrl, setPortalUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSsoConfig()
      .then((c) => !cancelled && setPortalUrl(c.portalUrl))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="w-full text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
        <KeyRound className="h-8 w-8" />
      </div>
      <h1 className="mt-6 font-display text-2xl font-bold">{t("Votre mot de passe est géré par Yowyob One ID")}</h1>
      <p className="mt-2 text-muted-foreground">
        {t("FleetMan utilise votre compte Yowyob One ID. Pour retrouver ou changer votre mot de passe, rendez-vous sur le portail Yowyob One ID, puis revenez vous connecter.")}
      </p>
      <div className="mt-8 space-y-3">
        {portalUrl && (
          <Button asChild className="w-full">
            <a href={portalUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              {t("Ouvrir Yowyob One ID")}
            </a>
          </Button>
        )}
        <Button asChild variant={portalUrl ? "authOutline" : "default"} className="w-full">
          <Link href="/login">{t("Retour à la connexion")}</Link>
        </Button>
      </div>
    </div>
  );
}
