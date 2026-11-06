"use client";

import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n";
import { annualFreeMonths, formatAmount, isFreePlan, type BillingCycle } from "@/lib/subscription";

type PlanOption = {
  id: string;
  name: string;
  monthlyPrice: number;
  annualPrice: number | null;
  currency?: string;
  isActive?: boolean;
  sortOrder?: number;
};

/** Plan à attribuer par défaut : celui demandé, sinon le premier plan gratuit du catalogue. */
export function defaultPlanId(plans: readonly PlanOption[], requestedPlanId?: string | null): string {
  const active = plans.filter((p) => p.isActive !== false);
  if (requestedPlanId && active.some((p) => p.id === requestedPlanId)) return requestedPlanId;
  return active.find((p) => isFreePlan(p))?.id ?? active[0]?.id ?? "";
}

/** Choix du plan et du cycle de facturation (le cycle n'apparaît que pour un plan payant). */
export function PlanCyclePicker({
  plans,
  planId,
  cycle,
  onPlanChange,
  onCycleChange,
}: {
  plans: readonly PlanOption[];
  planId: string;
  cycle: BillingCycle;
  onPlanChange: (id: string) => void;
  onCycleChange: (cycle: BillingCycle) => void;
}) {
  const { t } = useLang();
  const active = plans
    .filter((p) => p.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.monthlyPrice - b.monthlyPrice);
  const selected = active.find((p) => p.id === planId);
  const paid = selected && !isFreePlan(selected);
  const months = selected ? annualFreeMonths(selected) : 0;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label>{t("Plan tarifaire")}</Label>
        <select
          className="h-10 w-full rounded-lg border px-3 text-sm"
          value={planId}
          onChange={(e) => {
            onPlanChange(e.target.value);
            const next = active.find((p) => p.id === e.target.value);
            if (next && next.annualPrice == null) onCycleChange("MONTHLY");
          }}
        >
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {isFreePlan(p) ? t("Gratuit") : `${formatAmount(p.monthlyPrice, p.currency)}/${t("mois")}`}
            </option>
          ))}
        </select>
      </div>
      {paid && (
        <div className="space-y-2">
          <Label>{t("Facturation")}</Label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onCycleChange("MONTHLY")}
              className={`rounded-lg border px-3 py-2 text-left text-sm ${cycle === "MONTHLY" ? "border-primary bg-primary/5" : ""}`}
            >
              <span className="block font-medium">{t("Mensuelle")}</span>
              <span className="text-xs text-muted-foreground">{formatAmount(selected.monthlyPrice, selected.currency)}/{t("mois")}</span>
            </button>
            <button
              type="button"
              disabled={selected.annualPrice == null}
              onClick={() => onCycleChange("ANNUAL")}
              className={`rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-50 ${cycle === "ANNUAL" ? "border-primary bg-primary/5" : ""}`}
            >
              <span className="block font-medium">{t("Annuelle")}</span>
              <span className="text-xs text-muted-foreground">
                {selected.annualPrice != null
                  ? `${formatAmount(selected.annualPrice, selected.currency)}/${t("an")}${months > 0 ? ` · ${months} ${t(months > 1 ? "mois offerts" : "mois offert")}` : ""}`
                  : t("Non proposée")}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
