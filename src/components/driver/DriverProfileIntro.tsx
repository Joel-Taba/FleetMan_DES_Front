"use client";

import { useLang } from "@/lib/i18n";
import { PageIntro } from "./glass";

/** En-tête de l'onglet Profil (le contenu reste AccountSettings, commun à tous les rôles). */
export function DriverProfileIntro() {
  const { t } = useLang();
  return (
    <div className="mb-6">
      <PageIntro title={t("Profil")} subtitle={t("Votre compte, votre sécurité et vos préférences.")} />
    </div>
  );
}
