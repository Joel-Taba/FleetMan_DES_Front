"use client";

import { useState } from "react";
import { Clock, Loader2, LogOut, RefreshCw, ShieldAlert, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthProvider";
import { ssoStartUrl } from "@/lib/api/sso";
import { useLang } from "@/lib/i18n";

function LogoutButton() {
  const { t } = useLang();
  const { logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  return (
    <Button
      type="button"
      variant="authOutline"
      className="w-full"
      disabled={leaving}
      onClick={() => {
        setLeaving(true);
        void logout();
      }}
    >
      {leaving ? <Loader2 className="animate-spin" /> : <LogOut />}
      {t("Se déconnecter")}
    </Button>
  );
}

/** Entreprise enregistrée, en attente de validation par un super-administrateur FleetMan. */
export function PendingApprovalScreen({
  organizationName,
  onRecheck,
}: {
  organizationName?: string | null;
  onRecheck?: () => Promise<void> | void;
}) {
  const { t } = useLang();
  const [checking, setChecking] = useState(false);
  return (
    <div className="w-full text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/10">
        <Clock className="h-8 w-8" />
      </div>
      <h1 className="mt-6 font-display text-2xl font-bold">{t("Demande en cours d'examen")}</h1>
      {organizationName && <p className="mt-2 font-medium text-foreground">{organizationName}</p>}
      <p className="mt-2 text-muted-foreground">
        {t("Le dossier de votre entreprise est enregistré. Un super-administrateur FleetMan l'examine et vous recevrez un email dès l'activation de votre espace.")}
      </p>
      <div className="mt-8 space-y-3">
        {onRecheck && (
          <Button
            type="button"
            className="w-full"
            disabled={checking}
            onClick={async () => {
              setChecking(true);
              try {
                await onRecheck();
              } finally {
                setChecking(false);
              }
            }}
          >
            {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            {t("Vérifier à nouveau")}
          </Button>
        )}
        <LogoutButton />
      </div>
    </div>
  );
}

/** Compte Yowyob One ID valide, mais sans rôle FleetMan dans l'organisation choisie. */
export function NoAccessScreen({ organizationName }: { organizationName?: string | null }) {
  const { t } = useLang();
  return (
    <div className="w-full text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <ShieldAlert className="h-8 w-8" />
      </div>
      <h1 className="mt-6 font-display text-2xl font-bold">{t("Aucun accès à FleetMan")}</h1>
      {organizationName && <p className="mt-2 font-medium text-foreground">{organizationName}</p>}
      <p className="mt-2 text-muted-foreground">
        {t("Votre compte Yowyob One ID n'a pas de rôle FleetMan dans cette organisation. Demandez à l'administrateur de votre entreprise de vous ajouter, ou choisissez une autre organisation.")}
      </p>
      <div className="mt-8 space-y-3">
        <Button asChild className="w-full">
          <a href={ssoStartUrl({ prompt: "select_account" })}>
            <Building2 />
            {t("Choisir une autre organisation")}
          </a>
        </Button>
        <LogoutButton />
      </div>
    </div>
  );
}
