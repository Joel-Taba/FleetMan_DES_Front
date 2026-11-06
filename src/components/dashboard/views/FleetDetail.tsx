"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity,
  CalendarDays,
  Car,
  ChevronRight,
  Gauge,
  MessageSquare,
  Phone,
  Plus,
  Route,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { SectionCard } from "../DashboardKit";
import { InfoList, ProfileHero } from "../ProfileHero";
import { FleetStatusBar, fleetStatusCounts } from "../FleetStatusBar";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchFleet, fetchFleetKpi, fetchFleetKpiHistory } from "@/lib/api/manager";
import { useManagerDrivers, useManagerTrips, useManagerVehicles } from "@/lib/offline/hooks/useManagerResources";
import { useOfflineEntity } from "@/lib/offline/hooks/useOfflineEntity";
import { driverInitials, driverLabel, mapVehicleStatus, vehiclePlateById, VEHICLE_STATUS_UI } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { driverStatusUi } from "@/lib/drivers/status";
import { appLocale } from "@/lib/i18n-messages";
import { formatDay } from "@/lib/subscription";

const ACTIVE_TRIP = new Set(["DEPARTED", "ARRIVED", "RETURNING", "IN_PROGRESS"]);

function tripTone(status: string): "default" | "success" | "warning" | "destructive" | "muted" {
  if (ACTIVE_TRIP.has(status)) return "default";
  if (status === "COMPLETED" || status === "RETURNED") return "success";
  if (status === "CANCELLED" || status === "MISSED") return "destructive";
  return "muted";
}

export function FleetDetail({ id }: { id: string }) {
  const { t } = useLang();
  const { data: fleet, loading, error } = useOfflineEntity("fleet", id, () => fetchFleet(id));
  const { data: vehicles } = useManagerVehicles(id);
  const { data: drivers } = useManagerDrivers(id);
  const { data: kpi } = useApiQuery(() => fetchFleetKpi(id), [id]);
  const { data: kpiHistory } = useApiQuery(() => {
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
    return fetchFleetKpiHistory(id, "MONTHLY", from, to);
  }, [id]);
  const { data: trips } = useManagerTrips();

  const fleetVehicles = useMemo(() => (vehicles ?? []).filter((v) => v.status !== "RETIRED"), [vehicles]);
  const fleetDrivers = useMemo(() => (drivers ?? []).filter((d) => d.status !== "LEFT"), [drivers]);
  const fleetTrips = useMemo(
    () => (trips ?? []).filter((tr) => tr.fleetId === id).sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? "")),
    [trips, id]
  );
  const counts = useMemo(() => fleetStatusCounts(fleetVehicles), [fleetVehicles]);
  const activeTrips = fleetTrips.filter((tr) => ACTIVE_TRIP.has(tr.status)).length;
  const availability = fleetVehicles.length ? Math.round((counts.IN_SERVICE / fleetVehicles.length) * 100) : null;

  const kpiTrend = useMemo(
    () =>
      [...(kpiHistory ?? [])]
        .sort((x, y) => (x.periodStart ?? "").localeCompare(y.periodStart ?? ""))
        .slice(-6)
        .map((snap) => ({
        label: snap.periodStart ? new Date(snap.periodStart).toLocaleDateString(appLocale(), { month: "short" }) : "",
        km: snap.totalKm ?? 0,
      })),
    [kpiHistory]
  );
  const budget = fleet?.monthlyBudget != null ? `${Number(fleet.monthlyBudget).toLocaleString(appLocale())} XAF` : null;

  return (
    <DataGate loading={loading} error={error}>
      {fleet && (
        <div className="space-y-6">
          <ProfileHero
            backHref="/dashboard/manager/fleets"
            backLabel={t("Retour aux flottes")}
            media={
              <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-card bg-gradient-to-br from-primary/10 to-primary/25 text-primary shadow-lg ring-4 ring-card sm:h-28 sm:w-28">
                <Truck className="h-11 w-11" />
              </span>
            }
            title={fleet.name}
            badges={<Badge variant="success">{t("Actif")}</Badge>}
            subtitle={`${t("Flotte")} · ${t("Créée le")} ${fleet.creationDate ? new Date(fleet.creationDate).toLocaleDateString(appLocale()) : "-"}`}
            meta={[
              ...(fleet.phoneNumber ? [{ icon: Phone, text: fleet.phoneNumber }] : []),
              ...(budget ? [{ icon: Wallet, text: `${budget} / ${t("mois")}` }] : []),
            ]}
            actions={
              <>
                <Button asChild size="sm">
                  <Link href="/dashboard/manager/trips/plan"><Plus className="h-4 w-4" /> {t("Planifier un trajet")}</Link>
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/dashboard/manager/messages"><MessageSquare className="h-4 w-4" /> {t("Écrire à la flotte")}</Link>
                </Button>
              </>
            }
            stats={[
              { icon: Car, label: t("Véhicules en service"), value: fleetVehicles.length },
              { icon: Users, label: t("Conducteurs"), value: fleetDrivers.length },
              { icon: Route, label: t("Trajets en cours"), value: activeTrips },
              { icon: Gauge, label: t("Disponibilité"), value: availability != null ? `${availability} %` : "-" },
            ]}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <SectionCard title={t("État du parc")} description={t("Répartition des véhicules en service par statut.")} icon={Activity}>
                <FleetStatusBar counts={counts} />
              </SectionCard>

              <SectionCard title={t("Activité sur 6 mois")} icon={Gauge}>
                <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    { label: t("Distance (période)"), value: kpi?.totalKm != null ? `${Number(kpi.totalKm).toLocaleString(appLocale())} km` : "-" },
                    { label: t("Coût/km"), value: kpi?.costPerKm != null ? `${Number(kpi.costPerKm).toFixed(0)} XAF` : "-" },
                    { label: t("Taux de disponibilité"), value: kpi?.availabilityRate != null ? `${Number(kpi.availabilityRate).toFixed(0)} %` : "-" },
                  ].map((k) => (
                    <div key={k.label} className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3">
                      <p className="text-xs text-muted-foreground">{k.label}</p>
                      <p className="mt-0.5 font-display text-xl font-bold">{k.value}</p>
                    </div>
                  ))}
                </div>
                <div className="h-56">
                  {kpiTrend.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={kpiTrend} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                        <YAxis tickLine={false} axisLine={false} fontSize={12} />
                        <Tooltip
                          cursor={{ fill: "hsl(var(--muted))" }}
                          formatter={(value) => [`${Number(value).toLocaleString(appLocale())} km`, t("Distance")]}
                        />
                        <Bar dataKey="km" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{t("Pas encore d'historique sur cette période.")}</p>
                  )}
                </div>
              </SectionCard>

              <SectionCard title={t("Véhicules")} icon={Car} flush action={<Link href="/dashboard/manager/vehicles" className="text-sm text-primary hover:underline">{t("Tout voir")}</Link>}>
                {fleetVehicles.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-muted-foreground">{t("Aucun véhicule dans cette flotte.")}</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {fleetVehicles.map((v) => {
                      const ui = VEHICLE_STATUS_UI[mapVehicleStatus(v.status)];
                      return (
                        <li key={v.id}>
                          <Link href={`/dashboard/manager/vehicles/${v.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40">
                            <LicensePlate plate={v.licensePlate} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{[v.brand, v.model].filter(Boolean).join(" ") || "-"}</p>
                            </div>
                            <Badge variant={ui.variant}>{t(ui.label)}</Badge>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title={t("Conducteurs")} icon={Users} flush action={<Link href="/dashboard/manager/drivers" className="text-sm text-primary hover:underline">{t("Tout voir")}</Link>}>
                {fleetDrivers.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-muted-foreground">{t("Aucun conducteur dans cette flotte.")}</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {fleetDrivers.map((d) => {
                      const ui = driverStatusUi(d.status);
                      const plate = vehiclePlateById(vehicles ?? [], d.assignedVehicleId);
                      return (
                        <li key={d.userId}>
                          <Link href={`/dashboard/manager/drivers/${d.userId}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                              {driverInitials(d)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{driverLabel(d)}</p>
                              <p className="truncate text-xs text-muted-foreground">{t("Permis")} : {d.licenceNumber}</p>
                            </div>
                            {plate && <span className="hidden sm:block"><LicensePlate plate={plate} className="text-xs" /></span>}
                            {d.onActiveTrip && <Badge>{t("En trajet")}</Badge>}
                            <Badge variant={ui.variant}>{t(ui.label)}</Badge>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>
            </div>

            <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
              <SectionCard title={t("Informations")} icon={Truck}>
                <InfoList
                  items={[
                    { icon: Truck, label: t("Nom de la flotte"), value: fleet.name },
                    { icon: Phone, label: t("Téléphone"), value: fleet.phoneNumber ?? "-" },
                    { icon: Wallet, label: t("Enveloppe mensuelle"), value: budget ?? "-" },
                    { icon: CalendarDays, label: t("Créée le"), value: fleet.creationDate ? new Date(fleet.creationDate).toLocaleDateString(appLocale()) : "-" },
                  ]}
                />
              </SectionCard>

              <SectionCard title={t("Trajets récents")} icon={Route} flush action={<Link href="/dashboard/manager/trips" className="text-sm text-primary hover:underline">{t("Tout voir")}</Link>}>
                {fleetTrips.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-muted-foreground">{t("Aucun trajet pour cette flotte.")}</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {fleetTrips.slice(0, 6).map((tr) => (
                      <li key={tr.id}>
                        <Link href={`/dashboard/manager/trips/${tr.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{tr.destinationLocation ?? tr.tripCode ?? "-"}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {tr.startDate ? formatDay(tr.startDate.slice(0, 10)) : "-"} · {vehiclePlateById(vehicles ?? [], tr.vehicleId) ?? ""}
                            </p>
                          </div>
                          <Badge variant={tripTone(tr.status)}>{codeLabel(tr.status, "tripStatus")}</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </aside>
          </div>
        </div>
      )}
    </DataGate>
  );
}
