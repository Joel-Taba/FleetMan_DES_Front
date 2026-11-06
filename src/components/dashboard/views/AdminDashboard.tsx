"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileClock,
  FileText,
  FileWarning,
  FileX,
  Gauge,
  History,
  ListChecks,
  Route,
  TrendingUp,
  Truck,
  UserCog,
  UserRoundX,
  Users,
  Wallet,
} from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { AttentionList, MetricTile, ProgressMeter, SectionCard, type AttentionItem } from "../DashboardKit";
import { ActivityFeed, FleetsTable, ParkStatus, budgetTone, buildAttention, formatAmount, parkTotals } from "../OverviewWidgets";
import { Badge } from "@/components/ui/badge";
import { SecureImage } from "@/components/ui/secure-image";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CostTrendChart } from "@/lib/lazy-charts";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchFleetManagers } from "@/lib/api/admin";
import { fetchManagerSubscription } from "@/lib/api/manager";
import { formatLastLogin, managerFullName, managerInitials } from "@/lib/api/mappers/admin";
import { fetchCompanyOverview, fetchOrganizationProfile } from "@/lib/api/organization";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

const BASE = "/dashboard/admin";

function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="text-sm font-medium text-primary hover:underline">
      {label}
    </Link>
  );
}

/** Tableau de bord de l'administrateur : l'entreprise, ses flottes, son personnel, ses coûts et sa conformité. */
export function AdminDashboard() {
  const { t } = useLang();
  const { data: overview, loading, error } = useApiQuery(fetchCompanyOverview, []);
  const { data: profile } = useApiQuery(fetchOrganizationProfile, []);
  const { data: subscription } = useApiQuery(fetchManagerSubscription, []);
  const { data: managers } = useApiQuery(fetchFleetManagers, []);

  const totals = overview ? parkTotals(overview.fleets) : null;
  const inService = totals ? totals.available + totals.onTrip : 0;
  const availability = totals && totals.vehicles > 0 ? Math.round((inService / totals.vehicles) * 100) : 0;

  const attention = useMemo<AttentionItem[]>(() => {
    if (!overview) return [];
    const items = buildAttention(overview, t, {
      incidents: `${BASE}/incidents`,
      trips: `${BASE}/trips`,
      budget: `${BASE}/budget`,
      documents: `${BASE}/documents`,
      vehicles: `${BASE}/vehicles?status=IMMOBILIZED`,
    });
    const frozen = overview.fleets.filter((f) => f.managerStatus && f.managerStatus !== "ACTIVE").length;
    const orphan = overview.fleets.filter((f) => !f.managerId).length;
    if (frozen + orphan > 0) {
      items.unshift({
        key: "frozen",
        label: t("Flottes dont le gestionnaire est suspendu ou absent"),
        detail: t("Transférez-les pour reprendre l'exploitation."),
        count: frozen + orphan,
        icon: UserRoundX,
        tone: "destructive",
        href: `${BASE}/fleets`,
      });
    }
    if (subscription && subscription.subscriptionEnd && subscription.daysUntilExpiry <= 15) {
      items.unshift({
        key: "subscription",
        label: subscription.daysUntilExpiry >= 0 ? t("Abonnement à renouveler") : t("Abonnement expiré"),
        detail: subscription.daysUntilExpiry >= 0 ? `${subscription.daysUntilExpiry} ${t("j restants")}` : undefined,
        icon: CreditCard,
        tone: subscription.daysUntilExpiry >= 0 ? "warning" : "destructive",
        href: `${BASE}/subscription`,
      });
    }
    if (profile && profile.completeness < 100) {
      items.push({
        key: "profile",
        label: t("Fiche de l'entreprise à compléter"),
        detail: `${profile.completeness} %`,
        icon: Building2,
        tone: "muted",
        href: `${BASE}/organization`,
      });
    }
    return items;
  }, [overview, subscription, profile, t]);

  const budgeted = overview?.fleets.filter((f) => f.budget) ?? [];
  const allocated = budgeted.reduce((sum, f) => sum + (f.budget ?? 0), 0);
  const consumed = overview?.fleets.reduce((sum, f) => sum + f.consumed, 0) ?? 0;
  const monthCost = overview?.costsThisMonth.reduce((sum, c) => sum + c.amount, 0) ?? 0;
  const activeManagers = (managers ?? []).filter((m) => m.accountStatus !== "CLOSED");

  return (
    <div>
      <PageHeader title={t("Vue d'ensemble")} description={t("Votre entreprise, vos flottes et votre personnel, en un coup d'œil.")} />
      <DataGate loading={loading} error={error}>
        {overview && totals && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-dashboard md:flex-row md:items-center">
              <Link href={`${BASE}/organization`} className="flex min-w-0 flex-1 items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-primary/10 text-primary">
                  {profile?.logoUrl ? (
                    <SecureImage src={profile.logoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Building2 className="h-7 w-7" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold">{profile?.organizationName ?? "-"}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {[
                      profile?.sector ? codeLabel(profile.sector, "sector") : null,
                      profile?.city,
                      profile ? `${profile.siteCount} ${t("site(s)")}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </Link>
              {subscription && (
                <Link href={`${BASE}/subscription`} className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 md:border-l md:border-border/60 md:pl-5">
                  <div>
                    <p className="text-xs text-muted-foreground">{t("Abonnement")}</p>
                    <p className="font-semibold">{subscription.planName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{t("Véhicules")}</p>
                    <p className="font-semibold tabular-nums">
                      {subscription.currentVehicles} / {subscription.maxVehicles > 0 ? subscription.maxVehicles : "∞"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{t("Conducteurs")}</p>
                    <p className="font-semibold tabular-nums">
                      {subscription.currentDrivers} / {subscription.maxDrivers > 0 ? subscription.maxDrivers : "∞"}
                    </p>
                  </div>
                </Link>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              <MetricTile label={t("Flottes")} value={overview.fleets.length} icon={Truck} href={`${BASE}/fleets`} />
              <MetricTile
                label={t("Véhicules en service")}
                value={`${inService} / ${totals.vehicles}`}
                icon={Car}
                tone={availability >= 70 ? "success" : "warning"}
                href={`${BASE}/vehicles`}
              />
              <MetricTile
                label={t("Conducteurs disponibles")}
                value={`${overview.staff.driversAvailable} / ${overview.staff.drivers}`}
                icon={Users}
                href={`${BASE}/drivers`}
              />
              <MetricTile
                label={t("Gestionnaires actifs")}
                value={`${overview.staff.managersActive} / ${overview.staff.managers}`}
                icon={UserCog}
                href={`${BASE}/managers`}
              />
              <MetricTile
                label={t("Trajets en cours")}
                value={overview.operations.activeTrips}
                hint={`${overview.operations.plannedToday} ${t("prévus aujourd'hui")}`}
                icon={Route}
                href={`${BASE}/trips`}
              />
              <MetricTile
                label={t("Incidents ouverts")}
                value={overview.operations.openIncidents}
                icon={AlertTriangle}
                tone={overview.operations.criticalIncidents > 0 ? "destructive" : overview.operations.openIncidents > 0 ? "warning" : "success"}
                href={`${BASE}/incidents`}
              />
            </div>

            <Tabs defaultValue="general">
              <div className="overflow-x-auto">
                <TabsList>
                  <TabsTrigger value="general">{t("L'essentiel")}</TabsTrigger>
                  <TabsTrigger value="fleets">{t("Flottes")}</TabsTrigger>
                  <TabsTrigger value="people">{t("Personnel")}</TabsTrigger>
                  <TabsTrigger value="finance">{t("Finances")}</TabsTrigger>
                  <TabsTrigger value="compliance">{t("Conformité")}</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="general">
                <div className="grid gap-6 xl:grid-cols-3">
                  <SectionCard title={t("À traiter")} icon={ListChecks} flush>
                    {attention.length === 0 ? (
                      <p className="flex items-center gap-2 px-5 pb-4 text-sm text-muted-foreground">
                        <CheckCircle2 className="h-4 w-4 text-success" />
                        {t("Rien à signaler pour le moment.")}
                      </p>
                    ) : (
                      <AttentionList items={attention} emptyMessage="" />
                    )}
                  </SectionCard>
                  <SectionCard title={t("État du parc")} icon={Gauge}>
                    <ParkStatus fleets={overview.fleets} />
                    <div className="mt-6 space-y-4 border-t border-border/60 pt-4">
                      <ProgressMeter
                        label={t("Disponibilité des véhicules")}
                        value={availability}
                        display={`${availability} %`}
                        tone={availability >= 70 ? "success" : "warning"}
                      />
                      <ProgressMeter
                        label={t("Conformité documentaire")}
                        value={overview.documents.complianceRate}
                        display={`${Math.round(overview.documents.complianceRate)} %`}
                        tone={overview.documents.complianceRate >= 80 ? "success" : "warning"}
                      />
                      {allocated > 0 && (
                        <ProgressMeter
                          label={t("Budget du mois")}
                          value={consumed}
                          max={allocated}
                          display={`${Math.round((consumed / allocated) * 100)} %`}
                          tone={budgetTone(consumed, allocated)}
                        />
                      )}
                    </div>
                  </SectionCard>
                  <SectionCard title={t("Dernières activités")} icon={History} flush>
                    <ActivityFeed items={overview.recent} />
                  </SectionCard>
                </div>
              </TabsContent>

              <TabsContent value="fleets">
                <SectionCard
                  title={t("Vos flottes")}
                  description={t("Disponibilité, équipes, opérations et consommation du mois.")}
                  icon={Truck}
                  flush
                  action={<SeeAll href={`${BASE}/fleets`} label={t("Gérer les flottes")} />}
                >
                  {overview.fleets.length === 0 ? (
                    <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucune flotte pour le moment.")}</p>
                  ) : (
                    <FleetsTable fleets={overview.fleets} showManager fleetHref={(f) => `${BASE}/vehicles?fleet=${f.id}`} />
                  )}
                </SectionCard>
              </TabsContent>

              <TabsContent value="people">
                <div className="grid gap-6 xl:grid-cols-3">
                  <SectionCard
                    title={t("Gestionnaires")}
                    icon={UserCog}
                    flush
                    className="xl:col-span-2"
                    action={<SeeAll href={`${BASE}/managers`} label={t("Gérer les gestionnaires")} />}
                  >
                    {activeManagers.length === 0 ? (
                      <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucun gestionnaire enregistré pour le moment.")}</p>
                    ) : (
                      <ul className="divide-y divide-border/60">
                        {activeManagers.map((m) => (
                          <li key={m.id}>
                            <Link href={`${BASE}/managers/${m.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                                {managerInitials(m)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">{managerFullName(m)}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {t("Dernière connexion")} : {formatLastLogin(m.lastLoginAt)}
                                </p>
                              </div>
                              <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block">
                                {m.fleetCount ?? 0} {t((m.fleetCount ?? 0) > 1 ? "flottes" : "flotte")}
                              </span>
                              <Badge variant={m.accountStatus === "SUSPENDED" ? "warning" : "success"}>
                                {codeLabel(m.accountStatus ?? "ACTIVE")}
                              </Badge>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </SectionCard>
                  <SectionCard title={t("Conducteurs")} icon={Users} action={<SeeAll href={`${BASE}/drivers`} label={t("Tout voir")} />}>
                    <dl className="space-y-3">
                      {[
                        { label: t("Disponibles"), value: overview.staff.driversAvailable, tone: "success" as const },
                        { label: t("Absents"), value: overview.staff.driversAbsent, tone: "warning" as const },
                        { label: t("Suspendus"), value: overview.staff.driversSuspended, tone: "destructive" as const },
                      ].map((row) => (
                        <ProgressMeter
                          key={row.label}
                          label={row.label}
                          value={row.value}
                          max={Math.max(overview.staff.drivers, 1)}
                          display={String(row.value)}
                          tone={row.tone}
                        />
                      ))}
                    </dl>
                    <p className="mt-4 border-t border-border/60 pt-3 text-sm text-muted-foreground">
                      {overview.staff.drivers} {t("conducteurs")} · {overview.operations.activeTrips} {t("en mission")}
                    </p>
                  </SectionCard>
                </div>
              </TabsContent>

              <TabsContent value="finance">
                <div className="grid gap-6 xl:grid-cols-3">
                  <SectionCard
                    title={t("Budget du mois par flotte")}
                    description={allocated > 0 ? `${formatAmount(consumed)} / ${formatAmount(allocated)}` : undefined}
                    icon={Wallet}
                    action={<SeeAll href={`${BASE}/budget`} label={t("Voir le suivi")} />}
                  >
                    {overview.expensesToApprove.count > 0 && (
                      <Link href={`${BASE}/budget`} className="mb-4 block rounded-lg bg-warning/10 px-3 py-2 text-sm">
                        <span className="font-medium">{overview.expensesToApprove.count} {t("dépense(s) à valider")}</span> · {formatAmount(overview.expensesToApprove.amount)}
                      </Link>
                    )}
                    {budgeted.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("Aucune enveloppe fixée pour ce mois.")}</p>
                    ) : (
                      <div className="space-y-4">
                        {budgeted.map((f) => (
                          <ProgressMeter
                            key={f.id}
                            label={f.name}
                            value={f.consumed}
                            max={f.budget ?? 0}
                            display={`${formatAmount(f.consumed)} / ${formatAmount(f.budget ?? 0)}`}
                            tone={budgetTone(f.consumed, f.budget ?? 0)}
                          />
                        ))}
                      </div>
                    )}
                  </SectionCard>
                  <SectionCard title={t("Dépenses approuvées sur 6 mois")} icon={TrendingUp}>
                    <CostTrendChart data={overview.costTrend} />
                  </SectionCard>
                  <SectionCard title={t("Ce mois-ci")} description={formatAmount(monthCost)} icon={Calendar}>
                    {overview.costsThisMonth.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("Aucune dépense approuvée.")}</p>
                    ) : (
                      <div className="space-y-3">
                        {overview.costsThisMonth.map((c) => (
                          <ProgressMeter key={c.type} label={codeLabel(c.type)} value={c.amount} max={monthCost} display={formatAmount(c.amount)} />
                        ))}
                      </div>
                    )}
                  </SectionCard>
                </div>
              </TabsContent>

              <TabsContent value="compliance">
                <div className="grid gap-6 xl:grid-cols-3">
                  <SectionCard title={t("Conformité documentaire")} icon={FileCheck2} action={<SeeAll href={`${BASE}/documents`} label={t("Ouvrir les documents")} />}>
                    <p className="font-display text-4xl font-bold tabular-nums">{Math.round(overview.documents.complianceRate)} %</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {overview.documents.compliantTargets} / {overview.documents.totalTargets} {t("dossiers en règle")}
                    </p>
                    <div className="mt-4">
                      <ProgressMeter
                        value={overview.documents.complianceRate}
                        tone={overview.documents.complianceRate >= 80 ? "success" : "warning"}
                      />
                    </div>
                  </SectionCard>
                  <div className="grid grid-cols-2 gap-4 xl:col-span-2 2xl:grid-cols-4">
                    <MetricTile label={t("Valides")} value={overview.documents.validDocuments} icon={FileText} tone="success" href={`${BASE}/documents`} />
                    <MetricTile label={t("À contrôler")} value={overview.documents.pendingDocuments} icon={FileClock} tone="warning" href={`${BASE}/documents`} />
                    <MetricTile label={t("Manquants")} value={overview.documents.missingDocuments} icon={FileWarning} tone="warning" href={`${BASE}/documents`} />
                    <MetricTile label={t("Expirés")} value={overview.documents.expiredDocuments} icon={FileX} tone="destructive" href={`${BASE}/documents`} />
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DataGate>
    </div>
  );
}
