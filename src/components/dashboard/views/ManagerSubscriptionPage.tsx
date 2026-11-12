"use client";

import { useState } from "react";
import { Check, X, CreditCard, Truck, Car, Users, Star, FlaskConical, AlertTriangle } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  cancelSubscriptionOrder,
  checkoutSubscription,
  fetchManagerSubscription,
  fetchMySubscriptionOrders,
  simulateSubscriptionPayment,
} from "@/lib/api/manager";
import { fetchPublicSubscriptionPlans, type PublicSubscriptionPlan } from "@/lib/api/public";
import type { SubscriptionOrder } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/mock-wrapper";
import { useLang } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { codeLabel } from "@/lib/labels";
import { FEATURE_LABELS, PLAN_FEATURE_KEYS } from "@/lib/plan-features";
import {
  annualFreeMonths,
  formatAmount,
  formatDay as formatDate,
  isFreePlan,
  isUnlimited,
  limitLabel,
  planPrice,
  type BillingCycle,
} from "@/lib/subscription";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n-messages";

/** Le plan couvre-t-il l'usage actuel ? (même règle que le serveur) */
function overflows(plan: PublicSubscriptionPlan, usage: { fleets: number; vehicles: number; drivers: number }) {
  const out: string[] = [];
  if (!isUnlimited(plan.maxFleets) && usage.fleets > plan.maxFleets) out.push(`${usage.fleets}/${plan.maxFleets} ${tr("flottes")}`);
  if (!isUnlimited(plan.maxVehicles) && usage.vehicles > plan.maxVehicles) out.push(`${usage.vehicles}/${plan.maxVehicles} ${tr("véhicules")}`);
  if (!isUnlimited(plan.maxDrivers) && usage.drivers > plan.maxDrivers) out.push(`${usage.drivers}/${plan.maxDrivers} ${tr("chauffeurs")}`);
  return out;
}

function UsageBar({ label, current, max, icon: Icon }: { label: string; current: number; max: number; icon: typeof Truck }) {
  const { t } = useLang();
  const unlimited = isUnlimited(max);
  const pct = unlimited ? 0 : Math.min(100, Math.round((current / max) * 100));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <Icon className="h-4 w-4" />
          {t(label)}
        </span>
        <span className="font-medium tabular-nums">
          {current} / {unlimited ? t("Illimité") : max}
        </span>
      </div>
      {!unlimited && (
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full", pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

/**
 * Abonnement de l'entreprise : l'administrateur souscrit, change de plan ou renouvelle ; ses
 * gestionnaires le consultent en lecture seule.
 */
export function ManagerSubscriptionPage() {
  const { t } = useLang();
  const readOnly = !getCurrentUser()?.roles?.includes("FLEET_ADMIN");
  const { data: subscription, loading, error } = useApiQuery(fetchManagerSubscription, []);
  const { data: plans } = useApiQuery(fetchPublicSubscriptionPlans, []);
  const { data: orders, refetch: refetchOrders } = useApiQuery(
    () => (readOnly ? Promise.resolve([] as SubscriptionOrder[]) : fetchMySubscriptionOrders()),
    [readOnly]
  );
  const [cycle, setCycle] = useState<BillingCycle>("ANNUAL");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  const usage = {
    fleets: subscription?.currentFleets ?? 0,
    vehicles: subscription?.currentVehicles ?? 0,
    drivers: subscription?.currentDrivers ?? 0,
  };
  const pending = (orders ?? []).find((o) => o.status === "PENDING");
  const catalog = (plans ?? [])
    .filter((p) => p.isActive)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.monthlyPrice - b.monthlyPrice);
  const currentPlan = catalog.find((p) => p.id === subscription?.planId);
  const reloadAfterActivation = () => window.location.assign("/dashboard/admin/subscription");

  async function run(key: string, action: () => Promise<SubscriptionOrder | void>, activates: (o: SubscriptionOrder | void) => boolean) {
    setBusy(key);
    setMessage(null);
    try {
      const order = await action();
      if (activates(order)) {
        reloadAfterActivation();
        return;
      }
      await refetchOrders();
      if (order && order.status === "PENDING") {
        setMessage({ kind: "info", text: order.paymentInstructions ?? t("Commande créée : en attente de paiement.") });
      }
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof ApiError ? err.message : t("L'opération a échoué.") });
    } finally {
      setBusy(null);
    }
  }

  const choose = (plan: PublicSubscriptionPlan) =>
    run(plan.id, () => checkoutSubscription(plan.id, isFreePlan(plan) ? "MONTHLY" : cycle), (o) => !!o && o.status === "PAID");

  return (
    <div>
      <PageHeader
        title={t("Abonnement")}
        description={
          readOnly
            ? t("Le plan de votre entreprise et son usage. Seul l'administrateur de l'entreprise peut le modifier.")
            : t("Le plan de votre entreprise, son usage (toutes flottes confondues) et son renouvellement.")
        }
      />

      <DataGate loading={loading} error={error} empty={!subscription} emptyMessage={t("Aucun abonnement.")}>
        {subscription && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                  <CreditCard className="h-5 w-5 text-primary" />
                  {subscription.planName}
                  <Badge variant={subscription.accessAllowed ? "success" : "destructive"}>
                    {codeLabel(subscription.subscriptionStatus)}
                  </Badge>
                  {subscription.inGracePeriod && <Badge variant="warning">{t("Période de grâce")}</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">{t("Facturation")}</p>
                    <p className="font-medium">
                      {subscription.billingCycle === "ANNUAL"
                        ? t("Annuelle")
                        : subscription.billingCycle === "MONTHLY"
                          ? t("Mensuelle")
                          : t("Gratuit")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{t("Début")}</p>
                    <p className="font-medium">{subscription.subscriptionStart ? formatDate(subscription.subscriptionStart) : "-"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{t("Échéance")}</p>
                    <p className="font-medium">
                      {subscription.subscriptionEnd ? formatDate(subscription.subscriptionEnd) : t("Sans date de fin")}
                    </p>
                  </div>
                </div>
                {subscription.subscriptionEnd && subscription.daysUntilExpiry >= 0 && subscription.daysUntilExpiry <= 15 && (
                  <p className="flex items-center gap-2 rounded-lg bg-warning/10 p-3 text-warning">
                    <AlertTriangle className="h-4 w-4" />
                    {t("Votre abonnement arrive à échéance dans")} {subscription.daysUntilExpiry} {t("jour(s).")}
                  </p>
                )}
                <div className="space-y-3 rounded-lg bg-muted/30 p-4">
                  <UsageBar label={t("Flottes")} current={usage.fleets} max={subscription.maxFleets} icon={Truck} />
                  <UsageBar label={t("Véhicules")} current={usage.vehicles} max={subscription.maxVehicles} icon={Car} />
                  <UsageBar label={t("Conducteurs")} current={usage.drivers} max={subscription.maxDrivers} icon={Users} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">{t("Paiement")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {readOnly ? (
                  <p className="text-muted-foreground">
                    {t("L'abonnement est géré par l'administrateur de votre entreprise : adressez-lui vos demandes de changement de plan.")}
                  </p>
                ) : pending ? (
                  <>
                    <p>
                      {t("Commande en attente")} : <strong>{pending.planName}</strong> ({codeLabel(pending.billingCycle)}) · {" "}
                      <strong>{formatAmount(pending.amount, pending.currency)}</strong>
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{t("Référence")} : {pending.paymentReference ?? "-"}</p>
                    {pending.simulation && (
                      <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
                        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                        {t("Mode simulation : le service de paiement n'est pas encore branché, aucun montant n'est débité.")}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {pending.simulation && (
                        <Button
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => run("pay", () => simulateSubscriptionPayment(pending.id), (o) => !!o && o.status === "PAID")}
                        >
                          {busy === "pay" ? t("Traitement…") : t("Simuler le paiement")}
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => run("cancel", () => cancelSubscriptionOrder(pending.id), () => false)}>
                        {t("Annuler la commande")}
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">{t("Aucun paiement en attente.")}</p>
                )}
                {message && (
                  <p className={cn("text-sm", message.kind === "error" ? "text-destructive" : "text-muted-foreground")}>{message.text}</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">{readOnly ? t("Offres disponibles") : t("Changer de plan ou renouveler")}</h2>
          <div className="inline-flex rounded-lg border p-1 text-sm">
            {(["MONTHLY", "ANNUAL"] as BillingCycle[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                className={cn("rounded-md px-3 py-1.5", cycle === c ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              >
                {c === "MONTHLY" ? t("Mensuel") : t("Annuel")}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {catalog.map((plan) => {
            const free = isFreePlan(plan);
            const price = planPrice(plan, cycle);
            const months = annualFreeMonths(plan);
            const isCurrent = plan.id === subscription?.planId;
            const blocked = overflows(plan, usage);
            const unavailable = !free && price == null;
            const label = isCurrent
              ? free
                ? t("Plan actuel")
                : t("Renouveler")
              : free
                ? t("Passer à ce plan")
                : t("Choisir ce plan");
            return (
              <Card key={plan.id} className={cn("relative flex flex-col border-2", isCurrent ? "border-success" : plan.recommended ? "border-primary" : "border-border")}>
                <div className="absolute right-4 top-4 flex gap-1">
                  {isCurrent && <Badge className="bg-success text-white">{t("Actuel")}</Badge>}
                  {plan.recommended && !isCurrent && (
                    <Badge className="bg-primary text-white">
                      <Star className="mr-1 h-3 w-3 fill-current" />
                      {t("Recommandé")}
                    </Badge>
                  )}
                </div>
                <CardHeader className="pb-2">
                  <CardTitle className="pr-20 text-lg">{plan.name}</CardTitle>
                  {plan.description && <p className="text-sm text-muted-foreground">{plan.description}</p>}
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3 text-sm">
                  <div>
                    <span className="text-2xl font-bold">
                      {free ? t("Gratuit") : price != null ? formatAmount(price, plan.currency) : t("Non proposé")}
                    </span>
                    {!free && price != null && (
                      <span className="ml-1 text-muted-foreground">/{t(cycle === "MONTHLY" ? "mois" : "an")}</span>
                    )}
                    {!free && cycle === "ANNUAL" && months > 0 && (
                      <p className="text-xs font-medium text-success">
                        {months} {t(months > 1 ? "mois offerts" : "mois offert")}
                      </p>
                    )}
                  </div>
                  <ul className="space-y-1 text-muted-foreground">
                    <li>{limitLabel(plan.maxFleets, "flotte", "flottes", "Flottes illimitées")}</li>
                    <li>{limitLabel(plan.maxVehicles, "véhicule", "véhicules", "Véhicules illimités")}</li>
                    <li>{limitLabel(plan.maxDrivers, "conducteur", "conducteurs", "Conducteurs illimités")}</li>
                  </ul>
                  <ul className="flex-1 space-y-1">
                    {PLAN_FEATURE_KEYS.map((key) => {
                      const on = (plan.includedFeatures ?? []).includes(key);
                      return (
                        <li key={key} className={cn("flex items-center gap-2", !on && "text-muted-foreground/60")}>
                          {on ? <Check className="h-4 w-4 text-success" /> : <X className="h-4 w-4" />}
                          <span className={cn(!on && "line-through")}>{t(FEATURE_LABELS[key])}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {blocked.length > 0 && (
                    <p className="text-xs text-destructive">
                      {t("Votre usage dépasse ce plan")} : {blocked.join(", ")}
                    </p>
                  )}
                  {!readOnly && (
                    <Button
                      disabled={busy !== null || blocked.length > 0 || unavailable || (isCurrent && free)}
                      variant={isCurrent ? "secondary" : "default"}
                      onClick={() => choose(plan)}
                    >
                      {busy === plan.id ? t("Traitement…") : label}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {(orders ?? []).length > 0 && (
          <div className="mt-10">
            <h2 className="mb-3 font-display text-xl font-semibold">{t("Historique des commandes")}</h2>
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th className="px-4 py-3 text-left">{t("Date")}</th>
                    <th className="px-4 py-3 text-left">{t("Plan")}</th>
                    <th className="px-4 py-3 text-left">{t("Facturation")}</th>
                    <th className="px-4 py-3 text-right">{t("Montant")}</th>
                    <th className="px-4 py-3 text-left">{t("Période")}</th>
                    <th className="px-4 py-3 text-left">{t("Statut")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(orders ?? []).map((o) => (
                    <tr key={o.id} className="border-t">
                      <td className="px-4 py-3">{formatDate(o.createdAt)}</td>
                      <td className="px-4 py-3">{o.planName}</td>
                      <td className="px-4 py-3">{o.billingCycle ? codeLabel(o.billingCycle) : t("Gratuit")}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatAmount(o.amount, o.currency)}</td>
                      <td className="px-4 py-3">
                        {o.periodStart ? formatDate(o.periodStart) : "-"}
                        {o.periodEnd ? ` → ${formatDate(o.periodEnd)}` : ""}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={o.status === "PAID" ? "success" : o.status === "PENDING" ? "warning" : "muted"}>
                          {codeLabel(o.status, "orderStatus")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </DataGate>
    </div>
  );
}
