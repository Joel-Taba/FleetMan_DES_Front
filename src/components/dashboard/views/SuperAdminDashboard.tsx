"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  Banknote,
  Building2,
  Car,
  CalendarClock,
  ClipboardCheck,
  Clock,
  Layers,
  ListChecks,
  ReceiptText,
  Shield,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { PageHeader } from "../PageHeader";
import { PeriodSelector } from "../PeriodSelector";
import { DataGate } from "../DataGate";
import { AttentionList, MetricTile, ProgressMeter, SectionCard, type AttentionItem } from "../DashboardKit";
import { CompanyStateBadge, formatDate } from "../BillingWidgets";
import { formatAmount } from "../OverviewWidgets";
import { CostTrendChart, UserDonutChart, UserSignupChart } from "@/lib/lazy-charts";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchSuperAdminDashboardStats } from "@/lib/api/admin";
import { fetchBillingOverview } from "@/lib/api/billing";
import { useLang } from "@/lib/i18n";

const BASE = "/dashboard/super-admin";

export function SuperAdminDashboard() {
  const { t } = useLang();
  const [period, setPeriod] = useState("7 derniers jours");
  const { data: billing, loading, error } = useApiQuery(fetchBillingOverview, []);
  const { data: stats } = useApiQuery(() => fetchSuperAdminDashboardStats(period), [period]);

  const signupTrend = useMemo(() => stats?.signupTrend?.map((p) => ({ month: p.label, count: p.count })) ?? [], [stats?.signupTrend]);
  const userDistribution = useMemo(() => stats?.userDistribution ?? [], [stats?.userDistribution]);

  const countOf = (state: string) => billing?.states.find((s) => s.state === state)?.count ?? 0;
  const attention: AttentionItem[] = billing
    ? [
        { key: "requests", label: t("Demandes de souscription à traiter"), count: billing.pendingRequests, icon: ClipboardCheck, tone: "warning" as const, href: `${BASE}/subscriptions` },
        {
          key: "orders",
          label: t("Commandes en attente de règlement"),
          detail: billing.pendingOrders > 0 ? formatAmount(billing.pendingOrdersAmount) : undefined,
          count: billing.pendingOrders,
          icon: ReceiptText,
          tone: "warning" as const,
          href: `${BASE}/orders`,
        },
        { key: "grace", label: t("Abonnements en période de grâce"), count: countOf("GRACE"), icon: Clock, tone: "destructive" as const, href: `${BASE}/companies?state=GRACE` },
        { key: "expired", label: t("Abonnements expirés"), count: countOf("EXPIRED"), icon: AlertOctagon, tone: "destructive" as const, href: `${BASE}/companies?state=EXPIRED` },
        { key: "suspended", label: t("Entreprises suspendues"), count: countOf("SUSPENDED"), icon: AlertOctagon, tone: "muted" as const, href: `${BASE}/companies?state=SUSPENDED` },
        { key: "expiring", label: t("Échéances dans les 15 jours"), count: countOf("EXPIRING"), icon: CalendarClock, tone: "warning" as const, href: `${BASE}/companies?state=EXPIRING` },
      ].filter((i) => i.count > 0)
    : [];
  const planTotal = billing?.plans.reduce((sum, p) => sum + p.companies, 0) ?? 0;

  return (
    <div>
      <PageHeader
        title={t("Vue d'ensemble Système")}
        description={t("Revenus, abonnements et croissance de la plateforme.")}
      />
      <DataGate loading={loading} error={error}>
        {billing && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricTile
                label={t("Revenu mensuel")}
                value={formatAmount(billing.monthlyRecurringRevenue)}
                hint={`${formatAmount(billing.annualRecurringRevenue)} ${t("par an")}`}
                icon={TrendingUp}
                tone="success"
              />
              <MetricTile
                label={t("Encaissé ce mois")}
                value={formatAmount(billing.collectedThisMonth)}
                hint={`${formatAmount(billing.collectedTotal)} ${t("au total")}`}
                icon={Banknote}
                href={`${BASE}/orders`}
              />
              <MetricTile
                label={t("Entreprises clientes")}
                value={billing.companies}
                hint={`${billing.payingCompanies} ${t("payantes")} · ${billing.freeCompanies} ${t("gratuites")}`}
                icon={Building2}
                href={`${BASE}/companies`}
              />
              <MetricTile
                label={t("Demandes à traiter")}
                value={billing.pendingRequests}
                icon={ClipboardCheck}
                tone={billing.pendingRequests > 0 ? "warning" : "success"}
                href={`${BASE}/subscriptions`}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <SectionCard title={t("À traiter")} icon={ListChecks} flush>
                <AttentionList items={attention} emptyMessage={t("Rien à signaler pour le moment.")} />
              </SectionCard>
              <SectionCard title={t("Encaissements sur 12 mois")} icon={Banknote} className="xl:col-span-2">
                <CostTrendChart data={billing.revenue} seriesName={t("Encaissé")} />
              </SectionCard>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <SectionCard title={t("Répartition par plan")} icon={Layers}>
                {billing.plans.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("Aucun abonnement actif enregistré.")}</p>
                ) : (
                  <div className="space-y-4">
                    {billing.plans.map((p) => (
                      <ProgressMeter
                        key={p.planName}
                        label={p.planName}
                        value={p.companies}
                        max={planTotal}
                        display={`${p.companies} · ${formatAmount(p.monthlyRevenue)}/${t("mois")}`}
                      />
                    ))}
                  </div>
                )}
              </SectionCard>
              <SectionCard
                title={t("Prochaines échéances")}
                icon={CalendarClock}
                flush
                action={
                  <Link href={`${BASE}/companies`} className="text-sm font-medium text-primary hover:underline">
                    {t("Tout voir")}
                  </Link>
                }
              >
                {billing.expiringSoon.length === 0 ? (
                  <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucune échéance proche.")}</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {billing.expiringSoon.map((c) => (
                      <li key={c.id}>
                        <Link href={`${BASE}/companies/${c.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{c.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{c.planName} · {formatDate(c.subscriptionEnd)}</p>
                          </div>
                          <CompanyStateBadge state={c.state} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>

            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold">{t("Activité de la plateforme")}</h2>
                <PeriodSelector value={period} onChange={setPeriod} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricTile label={t("Nouveaux administrateurs")} value={stats?.activeAdmins ?? 0} icon={Shield} href={`${BASE}/admins`} />
                <MetricTile label={t("Nouveaux gestionnaires")} value={stats?.activeManagers ?? 0} icon={Users} />
                <MetricTile label={t("Nouvelles flottes")} value={stats?.totalFleets ?? 0} icon={Truck} />
                <MetricTile label={t("Nouveaux véhicules")} value={stats?.managedVehicles ?? 0} icon={Car} />
              </div>
              <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <UserSignupChart data={signupTrend} />
                <UserDonutChart data={userDistribution} />
              </div>
            </div>
          </div>
        )}
      </DataGate>
    </div>
  );
}
