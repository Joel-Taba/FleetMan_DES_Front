"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  Gauge,
  History,
  ListChecks,
  Plus,
  Route,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { AttentionList, MetricTile, ProgressMeter, SectionCard } from "../DashboardKit";
import { ActivityFeed, FleetsTable, ParkStatus, buildAttention, formatAmount, parkTotals } from "../OverviewWidgets";
import { Button } from "@/components/ui/button";
import { CostTrendChart } from "@/lib/lazy-charts";
import { useAuth } from "@/context/AuthProvider";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchCompanyOverview } from "@/lib/api/organization";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import { codeLabel } from "@/lib/labels";

const BASE = "/dashboard/manager";

export function ManagerDashboard() {
  const { t } = useLang();
  const { user } = useAuth();
  const { data: overview, loading, error } = useApiQuery(fetchCompanyOverview, []);

  const today = new Date().toLocaleDateString(appLocale(), { weekday: "long", day: "numeric", month: "long" });
  const firstName = user?.firstName ?? "";
  const totals = overview ? parkTotals(overview.fleets) : null;
  const inService = totals ? totals.available + totals.onTrip : 0;
  const availability = totals && totals.vehicles > 0 ? Math.round((inService / totals.vehicles) * 100) : 0;
  const attention = overview
    ? buildAttention(overview, t, {
        incidents: `${BASE}/operations/incidents`,
        trips: `${BASE}/trips`,
        budget: `${BASE}/budget`,
        documents: `${BASE}/documents`,
        vehicles: `${BASE}/vehicles`,
      })
    : [];
  const monthCost = overview?.costsThisMonth.reduce((sum, c) => sum + c.amount, 0) ?? 0;

  return (
    <div>
      <PageHeader title={`${t("Bonjour")} ${firstName}`.trim()} description={today}>
        <Button asChild variant="secondary" className="gap-2">
          <Link href={`${BASE}/operations/incidents`}>
            <AlertTriangle className="h-4 w-4" />
            {t("Déclarer un incident")}
          </Link>
        </Button>
        <Button asChild className="gap-2">
          <Link href={`${BASE}/trips`}>
            <Plus className="h-4 w-4" />
            {t("Planifier un trajet")}
          </Link>
        </Button>
      </PageHeader>

      <DataGate loading={loading} error={error}>
        {overview && totals && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <MetricTile label={t("Flottes")} value={overview.fleets.length} icon={Truck} href={`${BASE}/fleets`} />
              <MetricTile
                label={t("Véhicules en service")}
                value={`${inService} / ${totals.vehicles}`}
                icon={Car}
                tone={availability >= 70 ? "success" : "warning"}
                href={`${BASE}/vehicles`}
              />
              <MetricTile
                label={t("Chauffeurs dispo.")}
                value={`${overview.staff.driversAvailable} / ${overview.staff.drivers}`}
                icon={Users}
                href={`${BASE}/drivers`}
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
                href={`${BASE}/operations/incidents`}
              />
            </div>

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
                </div>
              </SectionCard>
              <SectionCard title={t("Dernières activités")} icon={History} flush>
                <ActivityFeed items={overview.recent} />
              </SectionCard>
            </div>

            <SectionCard title={t("Mes flottes")} icon={Truck} flush>
              <FleetsTable fleets={overview.fleets} fleetHref={(f) => `${BASE}/fleets/${f.id}`} />
            </SectionCard>

            <div className="grid gap-6 xl:grid-cols-3">
              <SectionCard
                title={t("Dépenses approuvées sur 6 mois")}
                icon={TrendingUp}
                className="xl:col-span-2"
                action={
                  <Link href={`${BASE}/budget`} className="text-sm font-medium text-primary hover:underline">
                    {t("Voir le suivi")}
                  </Link>
                }
              >
                <CostTrendChart data={overview.costTrend} />
              </SectionCard>
              <SectionCard title={t("Ce mois-ci")} description={formatAmount(monthCost)} icon={Calendar}>
                {overview.costsThisMonth.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("Aucune dépense approuvée.")}</p>
                ) : (
                  <div className="space-y-3">
                    {overview.costsThisMonth.map((c) => (
                      <ProgressMeter
                        key={c.type}
                        label={codeLabel(c.type)}
                        value={c.amount}
                        max={monthCost}
                        display={formatAmount(c.amount)}
                      />
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>
          </div>
        )}
      </DataGate>
    </div>
  );
}
