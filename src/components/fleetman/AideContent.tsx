"use client";

import { HelpCenter } from "@/components/fleetman/HelpCenter";
import { HelpPageShell } from "@/components/fleetman/HelpPageShell";
import { useLang } from "@/lib/i18n";

export function AideContent() {
  const { t } = useLang();
  return (
    <HelpPageShell title={t("Centre d'aide")} bare>
      <HelpCenter />
    </HelpPageShell>
  );
}
