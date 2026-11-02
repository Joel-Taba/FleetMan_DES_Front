"use client";

import { Languages } from "lucide-react";
import { LANGUAGES, useLang, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Sélecteur de langue, commun à la page publique, à la connexion et aux espaces connectés. */
export function LanguageSelect({ className }: { className?: string }) {
  const { lang, setLang, t } = useLang();
  return (
    <label className={cn("flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted", className)}>
      <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
      <select
        aria-label={t("Langue")}
        className="notranslate cursor-pointer bg-transparent text-xs font-medium outline-none"
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
      >
        {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}
