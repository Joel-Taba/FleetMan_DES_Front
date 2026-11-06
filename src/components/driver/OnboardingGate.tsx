"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Smartphone } from "lucide-react";
import { apiFetch } from "@/lib/api/mock-wrapper";
import { GlassButton, GlassCard } from "@/components/driver/glass";
import { useLang } from "@/lib/i18n";

/** Pages ouvertes tant que l'inscription n'est pas terminée : pièces et profil. */
const OPEN = ["/dashboard/driver/documents", "/dashboard/driver/profile"];

/**
 * Un chauffeur inscrit depuis l'application doit compléter son profil et déposer ses pièces
 * obligatoires avant d'accéder à son interface de travail. En cas d'erreur réseau, l'accès
 * reste ouvert (le serveur refuse de toute façon d'engager un chauffeur non validé).
 */
export function DriverOnboardingGate({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const pathname = usePathname() ?? "";
  const [completed, setCompleted] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ completed: boolean }>("/api/v1/drivers/me/onboarding")
      .then((s) => active && setCompleted(Boolean(s?.completed)))
      .catch(() => active && setCompleted(true));
    return () => {
      active = false;
    };
  }, []);

  if (completed !== false || OPEN.some((p) => pathname.startsWith(p))) return <>{children}</>;

  return (
    <div className="mx-auto max-w-lg py-10">
      <GlassCard className="p-6 text-center">
        <Smartphone className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-4 font-display text-xl font-bold">{t("Finalisez votre inscription")}</h1>
        <p className="mt-2 text-sm opacity-80">
          {t("Complétez votre profil et déposez vos pièces obligatoires dans l'application mobile FleetMan Chauffeur pour accéder à votre espace de travail.")}
        </p>
        <GlassButton href="/dashboard/driver/documents" className="mt-6 w-full">
          {t("Mes documents")}
        </GlassButton>
      </GlassCard>
    </div>
  );
}
