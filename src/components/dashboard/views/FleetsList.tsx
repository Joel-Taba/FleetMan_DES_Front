"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Car, Gauge, Phone, Route, Search, Truck, Users, Wallet } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { MetricTile } from "../DashboardKit";
import { FleetStatusBar, fleetStatusCounts } from "../FleetStatusBar";
import { Input } from "@/components/ui/input";
import { useManagerDrivers, useManagerFleets, useManagerTrips, useManagerVehicles } from "@/lib/offline/hooks/useManagerResources";
import { FleetSyncBadge } from "@/components/offline/EntitySyncBadges";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import type { ApiDriver, ApiTrip, ApiVehicle } from "@/lib/api/types/manager";

const ACTIVE_TRIP = new Set(["DEPARTED", "ARRIVED", "RETURNING", "IN_PROGRESS"]);

function groupBy<T>(items: T[], key: (item: T) => string | null | undefined) {
  const map = new Map<string, T[]>();
  items.forEach((item) => {
    const k = key(item);
    if (!k) return;
    map.set(k, [...(map.get(k) ?? []), item]);
  });
  return map;
}

function money(value: number | null | undefined) {
  return value != null ? `${Number(value).toLocaleString(appLocale())} XAF` : null;
}

export function FleetsList() {
  const { t } = useLang();
  const [search, setSearch] = useState("");

  const { data: fleets, loading, error } = useManagerFleets();
  const { data: vehicles } = useManagerVehicles();
  const { data: drivers } = useManagerDrivers();
  const { data: trips } = useManagerTrips();

  const byFleet = useMemo(
    () => ({
      vehicles: groupBy<ApiVehicle>((vehicles ?? []).filter((v) => v.status !== "RETIRED"), (v) => v.fleetId),
      drivers: groupBy<ApiDriver>((drivers ?? []).filter((d) => d.status !== "LEFT"), (d) => d.fleetId),
      activeTrips: groupBy<ApiTrip>((trips ?? []).filter((tr) => ACTIVE_TRIP.has(tr.status)), (tr) => tr.fleetId),
    }),
    [vehicles, drivers, trips]
  );

  const totals = useMemo(() => {
    const active = (vehicles ?? []).filter((v) => v.status !== "RETIRED");
    const available = active.filter((v) => v.status === "AVAILABLE").length;
    return {
      vehicles: active.length,
      drivers: (drivers ?? []).filter((d) => d.status !== "LEFT").length,
      activeTrips: (trips ?? []).filter((tr) => ACTIVE_TRIP.has(tr.status)).length,
      availability: active.length ? Math.round((available / active.length) * 100) : null,
    };
  }, [vehicles, drivers, trips]);

  const filtered = (fleets ?? []).filter((f) => f.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader title={t("Mes Flottes")} description={t("Flottes qui vous ont été assignées par votre administrateur.")} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricTile label={t("Flottes")} value={(fleets ?? []).length} icon={Truck} />
        <MetricTile label={t("Véhicules en service")} value={totals.vehicles} icon={Car} />
        <MetricTile label={t("Conducteurs")} value={totals.drivers} icon={Users} />
        <MetricTile
          label={t("Disponibilité du parc")}
          value={totals.availability != null ? `${totals.availability} %` : "-"}
          hint={`${totals.activeTrips} ${t("trajet(s) en cours")}`}
          icon={Gauge}
          tone={totals.availability != null && totals.availability < 50 ? "warning" : "success"}
        />
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-10" placeholder={t("Rechercher par nom...")} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <DataGate loading={loading} error={error} empty={filtered.length === 0} emptyMessage={t("Aucune flotte ne vous a encore été assignée.")}>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((fleet) => {
            const fleetVehicles = byFleet.vehicles.get(fleet.id) ?? [];
            const counts = fleetStatusCounts(fleetVehicles);
            const href = `/dashboard/manager/fleets/${fleet.id}`;
            const budget = money(fleet.monthlyBudget);
            return (
              <Link
                key={fleet.id}
                href={href}
                className="group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-dashboard transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg"
              >
                <div className="relative h-20 bg-gradient-to-r from-primary via-primary/90 to-sky-400">
                  <div aria-hidden className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:16px_16px]" />
                  <div aria-hidden className="absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/10" />
                </div>
                <div className="relative z-10 -mt-8 px-5">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-card text-primary shadow-md ring-4 ring-card">
                    <Truck className="h-7 w-7" />
                  </span>
                </div>
                <div className="mt-3 min-w-0 px-5">
                  <h3 className="truncate font-display text-lg font-semibold transition-colors group-hover:text-primary">
                    {fleet.name}
                    <FleetSyncBadge entityId={fleet.id} />
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {t("Créée le")} {fleet.creationDate ? new Date(fleet.creationDate).toLocaleDateString(appLocale()) : "-"}
                  </p>
                </div>

                <dl className="mx-5 mt-4 grid grid-cols-3 divide-x divide-border/60 rounded-xl border border-border/60 bg-muted/30 text-center">
                  {[
                    { icon: Car, label: t("Véhicules"), value: fleetVehicles.length },
                    { icon: Users, label: t("Conducteurs"), value: (byFleet.drivers.get(fleet.id) ?? []).length },
                    { icon: Route, label: t("En trajet"), value: (byFleet.activeTrips.get(fleet.id) ?? []).length },
                  ].map(({ icon: Icon, label, value }) => (
                    <div key={label} className="px-2 py-3">
                      <dt className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </dt>
                      <dd className="mt-0.5 font-display text-xl font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="px-5 pt-4">
                  <FleetStatusBar counts={counts} compact />
                </div>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-border/60 px-5 py-3 text-sm">
                  <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {budget && (
                      <span className="inline-flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5" /> {budget} / {t("mois")}</span>
                    )}
                    {fleet.phoneNumber && (
                      <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {fleet.phoneNumber}</span>
                    )}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 font-medium text-primary">
                    {t("Voir la flotte")} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </DataGate>
    </div>
  );
}
