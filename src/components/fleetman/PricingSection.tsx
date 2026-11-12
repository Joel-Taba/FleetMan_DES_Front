"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, Star } from "lucide-react";
import { useReveal } from "@/hooks/use-reveal";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchPublicSubscriptionPlans } from "@/lib/api/public";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { FEATURE_LABELS, PLAN_FEATURE_KEYS } from "@/lib/plan-features";
import { annualFreeMonths, formatAmount, isFreePlan, limitLabel, planPrice, type BillingCycle } from "@/lib/subscription";

export function PricingSection() {
  const { t } = useLang();
  const { ref, isVisible } = useReveal<HTMLElement>();
  const { data: plans, loading, error } = useApiQuery(fetchPublicSubscriptionPlans, []);

  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
  const activePlans = (plans ?? [])
    .filter((p) => p.isActive)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.monthlyPrice - b.monthlyPrice);

  return (
    <section id="tarifs" ref={ref} className="bg-card py-24">
      <div className="mx-auto max-w-7xl px-4 lg:px-8">
        <h2
          className={cn(
            "reveal text-center font-display text-3xl font-bold",
            isVisible && "is-visible"
          )}
        >
          {t("Des tarifs transparents, adaptés à votre taille")}
        </h2>
        <p className="reveal mx-auto mt-3 max-w-2xl text-center text-muted-foreground">
          {t("Choisissez l'offre définie par notre équipe et souscrivez en quelques clics.")}
        </p>
        <div className="mt-6 flex justify-center">
          <div className="inline-flex rounded-xl border bg-background p-1 text-sm">
            {(["MONTHLY", "ANNUAL"] as BillingCycle[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                className={cn("rounded-lg px-4 py-2 font-medium", cycle === c ? "bg-primary text-white" : "text-muted-foreground")}
              >
                {c === "MONTHLY" ? t("Mensuel") : t("Annuel (2 mois offerts)")}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-12 flex justify-center text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : error ? (
          <p className="mt-12 text-center text-sm text-destructive">
            {t("Impossible de charger les plans tarifaires pour le moment.")}
          </p>
        ) : activePlans.length === 0 ? (
          <p className="mt-12 text-center text-sm text-muted-foreground">
            {t("Aucun plan tarifaire disponible actuellement.")}
          </p>
        ) : (
          <div
            className={cn(
              "mt-12 grid gap-8",
              activePlans.length === 1 && "mx-auto max-w-md",
              activePlans.length === 2 && "md:grid-cols-2",
              activePlans.length === 3 && "lg:grid-cols-3",
              activePlans.length >= 4 && "md:grid-cols-2 xl:grid-cols-4"
            )}
          >
            {activePlans.map((plan) => {
              const free = isFreePlan(plan);
              const price = planPrice(plan, cycle);
              const months = annualFreeMonths(plan);
              const included = plan.includedFeatures ?? [];
              const limits = [
                limitLabel(plan.maxFleets, "flotte", "flottes", "Flottes illimitées"),
                limitLabel(plan.maxVehicles, "véhicule", "véhicules", "Véhicules illimités"),
                limitLabel(plan.maxDrivers, "conducteur", "conducteurs", "Conducteurs illimités"),
              ];
              const highlight = !!plan.recommended;
              return (
                <div
                  key={plan.id}
                  className={cn(
                    "relative flex flex-col rounded-2xl border bg-background p-8 shadow-card",
                    highlight && "border-primary ring-2 ring-primary",
                    free && !highlight && "border-success/40"
                  )}
                >
                  {highlight && (
                    <span className="absolute -top-3 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-primary px-4 py-1 text-xs font-bold text-white">
                      <Star className="mr-1 h-3 w-3 fill-current" />
                      {t("Recommandé")}
                    </span>
                  )}
                  {free && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-success px-4 py-1 text-xs font-bold text-white">
                      {t("Gratuit")}
                    </span>
                  )}
                  <h3 className="font-display text-xl font-bold">{plan.name}</h3>
                  {plan.description && <p className="mt-1 text-sm text-muted-foreground">{t(plan.description)}</p>}
                  <p className="mt-4 text-2xl font-bold text-primary">
                    {free ? t("Gratuit") : price != null ? formatAmount(price, plan.currency) : formatAmount(plan.monthlyPrice, plan.currency)}
                    {!free && (
                      <span className="ml-1 text-sm font-normal text-muted-foreground">
                        /{t(cycle === "ANNUAL" && price != null ? "an" : "mois")}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 h-4 text-xs text-muted-foreground">
                    {free
                      ? t("Sans engagement ni date de fin")
                      : cycle === "ANNUAL" && months > 0
                        ? `${months} ${t(months > 1 ? "mois offerts" : "mois offert")}`
                        : ""}
                  </p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {limits.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-sm">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        <span>{item}</span>
                      </li>
                    ))}
                    {PLAN_FEATURE_KEYS.filter((key) => included.includes(key)).map((key) => (
                      <li key={key} className="flex items-start gap-2 text-sm">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        <span>{t(FEATURE_LABELS[key])}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/signup?plan=${encodeURIComponent(plan.id)}${free ? "" : `&cycle=${price != null ? cycle : "MONTHLY"}`}`}
                    className={cn(
                      "mt-8 block w-full rounded-xl py-3 text-center text-sm font-semibold transition",
                      highlight || free
                        ? "bg-primary text-white hover:bg-primary/90"
                        : "border border-primary text-primary hover:bg-primary/5"
                    )}
                  >
                    {free ? t("Démarrer gratuitement") : t("Souscrire")}
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
