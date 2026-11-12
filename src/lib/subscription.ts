import { tr } from "./i18n-messages";
import { appLocale } from "@/lib/i18n-messages";

// Règles d'affichage des plans tarifaires, alignées sur le backend (SubscriptionPlanRules) :
// limites 0 = illimité, plan gratuit = prix mensuel nul, annuel = au plus 12 mensualités.

export type BillingCycle = "MONTHLY" | "ANNUAL";

export type PlanPricing = {
  monthlyPrice: number;
  annualPrice: number | null;
  currency?: string;
};

export function isFreePlan(plan: PlanPricing): boolean {
  return !plan.monthlyPrice;
}

/** Montant dû pour un cycle (null si le plan n'est pas proposé sur ce cycle). */
export function planPrice(plan: PlanPricing, cycle: BillingCycle): number | null {
  if (isFreePlan(plan)) return 0;
  return cycle === "MONTHLY" ? plan.monthlyPrice : plan.annualPrice;
}

/** Mois offerts par la formule annuelle (ex. 150 000 au lieu de 12 × 15 000 → 2). */
export function annualFreeMonths(plan: PlanPricing): number {
  if (isFreePlan(plan) || !plan.annualPrice) return 0;
  return Math.max(0, Math.round((plan.monthlyPrice * 12 - plan.annualPrice) / plan.monthlyPrice));
}

export function formatAmount(amount: number, currency = "XAF"): string {
  return `${Math.round(amount).toLocaleString(appLocale())} ${currency}`;
}

/**
 * « n libellé(s) », ou pour 0 (ancienne convention 999) le libellé illimité de la ressource
 * (ex. « Flottes illimitées ») : un « Illimité » seul ne dit pas ce qui est illimité.
 */
export function limitLabel(value: number, singular: string, plural: string, unlimited = "Illimité"): string {
  if (!value || value >= 999) return tr(unlimited);
  return `${value} ${tr(value > 1 ? plural : singular)}`;
}

export function isUnlimited(value: number): boolean {
  return !value || value >= 999;
}

/** Problèmes de cohérence d'un plan, mêmes règles que le serveur (vide si valide). */
export function planValidationErrors(input: {
  name: string;
  maxFleets: number;
  maxVehicles: number;
  maxDrivers: number;
  monthlyPrice: number;
  annualPrice: number | null;
}): string[] {
  const errors: string[] = [];
  if (!input.name.trim()) errors.push(tr("Le nom du plan est obligatoire."));
  if (input.maxFleets < 0 || input.maxVehicles < 0 || input.maxDrivers < 0) {
    errors.push(tr("Les limites ne peuvent pas être négatives."));
  }
  if (input.maxFleets > 0 && input.maxVehicles > 0 && input.maxVehicles < input.maxFleets) {
    errors.push(tr("Le nombre de véhicules doit être au moins égal au nombre de flottes."));
  }
  if (input.monthlyPrice < 0) errors.push(tr("Le prix mensuel ne peut pas être négatif."));
  if (input.monthlyPrice > 0 && input.annualPrice != null) {
    if (input.annualPrice <= 0) errors.push(tr("Le prix annuel doit être positif."));
    else if (input.annualPrice > input.monthlyPrice * 12) {
      errors.push(tr("Le prix annuel ne doit pas dépasser 12 mensualités."));
    }
  }
  return errors;
}

/** Date du jour (AAAA-MM-JJ ou ISO) au format local, sans l'heure. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}
