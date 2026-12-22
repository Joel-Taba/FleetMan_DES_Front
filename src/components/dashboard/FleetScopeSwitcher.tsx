"use client";

import { useEffect, useState } from "react";
import { Loader2, Truck } from "lucide-react";
import { useManagerFleets } from "@/lib/offline/hooks/useManagerResources";
import { chooseWorkingFleet, useFleetScope } from "@/lib/fleets/scope";
import { switchErrorText } from "@/components/dashboard/CompanySwitcher";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Sélecteur de la flotte de travail, dans l'en-tête du gestionnaire (à partir de 2 flottes). */
export function FleetScopeSwitcher({ className }: { className?: string }) {
  const { t } = useLang();
  const { data: fleets } = useManagerFleets();
  const ids = (fleets ?? []).map((f) => f.id);
  const { fleetId } = useFleetScope(ids);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 8000);
    return () => window.clearTimeout(timer);
  }, [error]);
  if ((fleets ?? []).length < 2) return null;
  const onChange = async (value: string | null) => {
    setBusy(true);
    setError(null);
    // Filtre local, ou nouveau jeton si le jeton est limité à une autre agence (voir chooseWorkingFleet).
    const result = await chooseWorkingFleet(value, fleets ?? []);
    if (result.kind === "reloading") return;
    setBusy(false);
    if (result.kind === "failed") setError(switchErrorText(result.outcome, t));
  };
  return (
    <span className={cn("relative inline-flex", className)}>
      <label
        className={cn(
          "relative inline-flex h-10 items-center gap-2 rounded-2xl border pl-3 pr-2 text-sm transition-colors",
          fleetId ? "border-primary/40 bg-primary/10 text-primary" : "border-border/60 bg-muted/40 text-foreground"
        )}
        title={t("Flotte de travail : filtre toutes les listes")}
      >
        {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Truck className="h-4 w-4 shrink-0" />}
        <span className="sr-only">{t("Flotte de travail")}</span>
        <select
          value={fleetId ?? ""}
          disabled={busy}
          onChange={(e) => void onChange(e.target.value || null)}
          className="max-w-[11rem] cursor-pointer appearance-none truncate bg-transparent pr-5 font-medium outline-none"
        >
          <option value="">{t("Toutes les flottes")}</option>
          {(fleets ?? []).map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
        <span aria-hidden className="pointer-events-none absolute right-2.5 text-xs">▾</span>
      </label>
      {error && (
        <span role="alert" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-destructive/30 bg-card px-3 py-2 text-xs text-destructive shadow-lg">
          {error}
        </span>
      )}
    </span>
  );
}

/** Bandeau discret rappelant la flotte de travail en tête d'une liste filtrée. */
export function FleetScopeNotice() {
  const { t } = useLang();
  const { data: fleets } = useManagerFleets();
  const { fleetId, setFleetId } = useFleetScope((fleets ?? []).map((f) => f.id));
  if (!fleetId) return null;
  const name = (fleets ?? []).find((f) => f.id === fleetId)?.name;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 py-2.5 text-sm">
      <span className="inline-flex items-center gap-2 text-primary">
        <Truck className="h-4 w-4" /> {t("Affichage limité à la flotte")} <strong>{name}</strong>
      </span>
      <button type="button" onClick={() => setFleetId(null)} className="text-xs font-medium text-muted-foreground hover:text-primary">
        {t("Voir toutes les flottes")}
      </button>
    </div>
  );
}
