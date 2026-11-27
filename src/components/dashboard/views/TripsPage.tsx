"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Eye, Trash2, RotateCcw, Play, Truck } from "lucide-react";
import { TripRowRepeatButtons } from "../TripRepeatActions";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { MapView, type MapPoint, type LatLng, type LiveLayer } from "../MapView";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip } from "@/components/ui/tooltip";
import {
  deleteTripOfflineAware,
  startTripOfflineAware,
} from "@/lib/offline/mutations/trip-mutations";
import {
  useManagerDrivers,
  useManagerTrips,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { TripSyncBadge } from "@/components/offline/EntitySyncBadges";
import { TripCrewTag, useTripCrewSummary } from "../crew/TripCrewTag";
import type { ApiDriver, ApiTrip, ApiVehicle, LiveTripPosition } from "@/lib/api/types/manager";
import { fetchLiveTripPositions } from "@/lib/api/manager";
import { fetchTripChecklistStates } from "@/lib/api/trip-checklist";
import { CHECKLIST_STATE_LABELS, type ChecklistStateSummary } from "@/lib/trips/checklist";
import { useApiQuery } from "@/hooks/use-api-query";
import { isStalePosition, positionSummary } from "@/lib/trips/live-positions";
import {
  completedTrips,
  driverLabel,
  formatTripDateTime,
  formatTripDistance,
  ongoingTrips,
  returnsToValidate,
  scheduledTrips,
  tripDisplayDistance,
  tripStatusBadgeVariant,
  tripStatusLabel,
  vehiclePlateById,
} from "@/lib/api/mappers/manager";
import {
  filterTripsByPeriod,
  periodLabel,
  type TripPeriodPreset,
} from "@/lib/trips-period-filter";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { stopProgress, stopTime } from "@/lib/trips/stops";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { CAMEROON_VIEW, DEFAULT_MAP_CENTER } from "@/lib/geocoding";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";
import { FleetTag } from "../FleetTag";

const TripsHistoryToolbar = dynamic(
  () =>
    import("../TripsHistoryToolbar").then((mod) => ({
      default: mod.TripsHistoryToolbar,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="mb-4 h-36 animate-pulse rounded-2xl border border-border/60 bg-muted/20" />
    ),
  }
);

const VALID_TABS = new Set(["created", "ongoing", "validate", "history", "live"]);

function sortTripsByDeparture(trips: ApiTrip[]) {
  return [...trips].sort((a, b) => {
    const da = `${a.startDate ?? ""}T${a.startTime ?? ""}`;
    const db = `${b.startDate ?? ""}T${b.startTime ?? ""}`;
    return db.localeCompare(da);
  });
}

function exportTripsCsv(trips: ApiTrip[], vehicles: ApiVehicle[], drivers: ApiDriver[]) {
  const headers = ["Code", "Départ", "Fin", "Conducteur", "Véhicule", "Distance km", "Statut"];
  const rows = trips.map((trip) => {
    const driver = drivers.find((d) => d.userId === trip.driverId);
    return [
      trip.tripCode ?? trip.id,
      formatTripDateTime(trip.startDate, trip.startTime),
      trip.endDate ? formatTripDateTime(trip.endDate, trip.endTime) : "",
      driver ? driverLabel(driver) : trip.driverId,
      vehiclePlateById(vehicles, trip.vehicleId) ?? trip.vehicleId,
      tripDisplayDistance(trip) ?? "",
      tripStatusLabel(trip.status),
    ];
  });
  const csv = [headers, ...rows].map((r) => r.join(";")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `trajets-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** « Position : il y a 3 min · 42 km/h » ou « Position non partagée par le chauffeur ». */
function LivePositionLine({
  position,
  t,
  className,
}: {
  position: LiveTripPosition | undefined;
  t: (key: string) => string;
  className?: string;
}) {
  const last = position?.last ?? null;
  const fresh = last && !isStalePosition(last);
  return (
    <p className={cn("flex items-center gap-1.5 truncate text-xs", fresh ? "text-foreground" : "text-muted-foreground", className)}>
      <Truck className={cn("h-3.5 w-3.5 shrink-0", fresh ? "text-emerald-600" : "text-muted-foreground")} aria-hidden="true" />
      {last ? (
        <span className="truncate">
          {t("Position")} : {positionSummary(last, t)}
        </span>
      ) : (
        <span className="truncate">{t("Position non partagée par le chauffeur")}</span>
      )}
    </p>
  );
}

/** Indicateur de check-list dans la liste des planifiés : seulement ce qui demande une action. */
function ChecklistIndicator({ summary, t }: { summary?: ChecklistStateSummary; t: (key: string) => string }) {
  if (!summary) return null;
  if (summary.state === "MISSING" || summary.state === "OUTDATED") {
    return <Badge variant="muted" className="mt-1 block w-fit">{t("Check-list à faire")}</Badge>;
  }
  if (summary.state === "MAJOR_PENDING" || summary.state === "VEHICLE_IMMOBILIZED") {
    return <Badge variant="destructive" className="mt-1 block w-fit">{t(CHECKLIST_STATE_LABELS[summary.state])}</Badge>;
  }
  return null;
}

type TripTableProps = {
  trips: ApiTrip[];
  vehicles: ApiVehicle[];
  driverName: (driverId: string) => string;
  emptyMessage: string;
  showEndColumn?: boolean;
  showReturnAction?: boolean;
  showStartAction?: boolean;
  /** Check-list avant départ des trajets planifiés (indicateur « à faire » / « défaut grave »). */
  checklistStates?: Record<string, ChecklistStateSummary>;
  returnTab?: string;
  onDelete: (id: string, code?: string | null) => void;
  onStart?: (id: string) => void;
  startingId?: string | null;
  deletingId: string | null;
  t: (key: string) => string;
};

function TripTable({
  trips,
  vehicles,
  driverName,
  emptyMessage,
  showEndColumn = false,
  showReturnAction = false,
  showStartAction = false,
  checklistStates,
  returnTab,
  onDelete,
  onStart,
  startingId,
  deletingId,
  t,
}: TripTableProps) {
  const crewByTrip = useTripCrewSummary(trips.map((trip) => trip.id));
  const detailHref = (tripId: string) => {
    const base = `/dashboard/manager/trips/${tripId}`;
    return returnTab ? `${base}?returnTab=${returnTab}` : base;
  };

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/50 text-left [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
          <tr>
            <th>{t("Code")}</th>
            <th>{t("Départ")}</th>
            {showEndColumn && <th>{t("Fin")}</th>}
            <th>{t("Chauffeur")}</th>
            <th>{t("Véhicule")}</th>
            <th>{t("Distance")}</th>
            <th>{t("Statut")}</th>
            <th className="text-right">{t("Actions")}</th>
          </tr>
        </thead>
        <tbody>
          {trips.length === 0 ? (
            <tr>
              <td colSpan={showEndColumn ? 8 : 7} className="px-4 py-8 text-center text-muted-foreground">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            trips.map((trip, i) => (
              <tr key={trip.id} className={cn(i % 2 && "bg-muted/20")}>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                  {trip.tripCode ?? "-"}
                  <TripSyncBadge entityId={trip.id} />
                </td>
                <td className="px-4 py-3">{formatTripDateTime(trip.startDate, trip.startTime)}</td>
                {showEndColumn && (
                  <td className="px-4 py-3">
                    {trip.endDate ? formatTripDateTime(trip.endDate, trip.endTime) : "-"}
                  </td>
                )}
                <td className="px-4 py-3">{driverName(trip.driverId)}<TripCrewTag members={crewByTrip[trip.id]} t={t} /></td>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <LicensePlate plate={vehiclePlateById(vehicles, trip.vehicleId) ?? "-"} />
                    <FleetTag fleetId={trip.fleetId} />
                  </span>
                </td>
                <td className="px-4 py-3">{formatTripDistance(trip)}</td>
                <td className="px-4 py-3">
                  <Badge variant={tripStatusBadgeVariant(trip.status)}>{tripStatusLabel(trip.status)}</Badge>
                  {stopProgress(trip).total > 1 && (
                    <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                      {stopProgress(trip).done} / {stopProgress(trip).total} {t("arrêts")}
                    </p>
                  )}
                  {trip.interrupted && (
                    <Badge variant="destructive" className="ml-1">{t("Interrompu")}</Badge>
                  )}
                  <ChecklistIndicator summary={checklistStates?.[trip.id]} t={t} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {showStartAction && onStart && (
                      <Tooltip label={t("Lancer le trajet")}>
                        <button
                          type="button"
                          className="rounded-full p-2 text-muted-foreground hover:bg-success/10 hover:text-success disabled:opacity-50"
                          aria-label={t("Lancer le trajet")}
                          disabled={startingId === trip.id}
                          onClick={() => onStart(trip.id)}
                        >
                          <Play className="h-4 w-4" />
                        </button>
                      </Tooltip>
                    )}
                    {showReturnAction && (
                      <Tooltip label={t("Enregistrer le retour")}>
                        <Link
                          href={`/dashboard/manager/trips/return?code=${encodeURIComponent(trip.tripCode ?? "")}`}
                          className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                          aria-label={t("Enregistrer le retour")}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Link>
                      </Tooltip>
                    )}
                    <TripRowRepeatButtons trip={trip} />
                    <Tooltip label={t("Voir les détails")}>
                      <Link
                        href={detailHref(trip.id)}
                        className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                        aria-label={t("Voir les détails")}
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                    </Tooltip>
                    <Tooltip label={t("Supprimer")}>
                        <button
                          type="button"
                          className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
                          aria-label={t("Supprimer")}
                          disabled={deletingId === trip.id}
                          onClick={() => onDelete(trip.id, trip.tripCode)}
                        >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </Tooltip>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function TripsPage() {
  const { t } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab = tabParam && VALID_TABS.has(tabParam) ? tabParam : "ongoing";

  const { data: trips, loading, error, refetch } = useManagerTrips();
  const { fleetId: scopeFleet } = useFleetScope();
  const { data: vehicles } = useManagerVehicles();
  const { data: drivers } = useManagerDrivers();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; code?: string | null } | null>(null);
  const [periodPreset, setPeriodPreset] = useState<TripPeriodPreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  // Positions partagées par les chauffeurs (un appel pour tous les trajets en cours).
  const { data: livePositions, refetch: refetchLive } = useApiQuery(
    () => fetchLiveTripPositions().catch(() => [] as LiveTripPosition[]),
    []
  );
  // Suivi en direct : les actions des chauffeurs (arrêts, échecs, fin de tournée) et leurs positions remontent seules.
  useAutoRefresh(
    () => {
      void refetch();
      if (activeTab === "live") void refetchLive();
    },
    activeTab !== "history",
    activeTab === "live" ? 20_000 : 45_000
  );
  const positionByTrip = useMemo(
    () => new Map((livePositions ?? []).map((p) => [p.tripId, p] as const)),
    [livePositions]
  );

  const scopedTrips = useMemo(() => (trips ?? []).filter((tr) => !scopeFleet || tr.fleetId === scopeFleet), [trips, scopeFleet]);
  const created = useMemo(() => sortTripsByDeparture(scheduledTrips(scopedTrips)), [scopedTrips]);
  const createdIds = created.map((tr) => tr.id).join(",");
  const { data: checklistList } = useApiQuery(
    () => fetchTripChecklistStates(createdIds ? createdIds.split(",") : []).catch(() => [] as ChecklistStateSummary[]),
    [createdIds]
  );
  const checklistStates = useMemo(
    () => Object.fromEntries((checklistList ?? []).map((c) => [c.tripId, c])) as Record<string, ChecklistStateSummary>,
    [checklistList]
  );
  const ongoing = useMemo(() => sortTripsByDeparture(ongoingTrips(scopedTrips)), [scopedTrips]);
  const toValidate = useMemo(() => sortTripsByDeparture(returnsToValidate(scopedTrips)), [scopedTrips]);
  const allHistory = useMemo(() => sortTripsByDeparture(completedTrips(scopedTrips)), [scopedTrips]);
  const filteredHistory = useMemo(
    () => filterTripsByPeriod(allHistory, periodPreset, customFrom, customTo),
    [allHistory, periodPreset, customFrom, customTo]
  );

  const [selectedOngoing, setSelectedOngoing] = useState<string | undefined>();
  const selectedId = selectedOngoing ?? ongoing[0]?.id;

  const driverName = (driverId: string) => {
    const d = (drivers ?? []).find((x) => x.userId === driverId);
    return d ? driverLabel(d) : driverId.slice(0, 8);
  };

  const selectedTrip = ongoing.find((trip) => trip.id === selectedId);

  const selectedMap = useMemo(() => {
    if (!selectedTrip) {
      return {
        center: CAMEROON_VIEW.center as LatLng,
        points: [] as MapPoint[],
        route: [] as LatLng[],
        live: undefined as LiveLayer | undefined,
      };
    }

    const departure: LatLng | null =
      selectedTrip.departureLat != null && selectedTrip.departureLng != null
        ? [selectedTrip.departureLat, selectedTrip.departureLng]
        : null;

    // Position partagée par le chauffeur (suivi GPS), sinon dernière position connue du véhicule.
    const tracked = positionByTrip.get(selectedTrip.id);
    const vehicle = (vehicles ?? []).find((v) => v.id === selectedTrip.vehicleId);
    const current = vehicle?.operationalParameters?.currentLocation;
    const currentPos: LatLng | null = tracked?.last
      ? [tracked.last.lat, tracked.last.lng]
      : current
        ? [current.latitude, current.longitude]
        : null;
    const plate = tracked?.licensePlate ?? vehiclePlateById(vehicles ?? [], selectedTrip.vehicleId) ?? undefined;
    const track: LatLng[] = (tracked?.track ?? []).map((p) => [p.lat, p.lng] as LatLng);

    const STOP_COLORS: Record<string, string> = { PENDING: "#2696e4", ARRIVED: "#f59e0b", COMPLETED: "#10b981", FAILED: "#ef4444", SKIPPED: "#94a3b8" };
    const stops = (selectedTrip.stops ?? []).filter((st) => st.latitude != null && st.longitude != null);
    const points: MapPoint[] = [];
    if (departure) {
      points.push({
        position: departure,
        label: `${t("Départ")} · ${selectedTrip.departureLocation ?? selectedTrip.tripCode}`,
        color: "#0f3552",
        kind: "start",
        badge: "D",
      });
    }
    stops.forEach((st) =>
      points.push({
        position: [Number(st.latitude), Number(st.longitude)],
        label: `${st.sequence}. ${st.location} · ${codeLabel(st.status, "stopStatus")}`,
        color: STOP_COLORS[st.status] ?? "#2696e4",
        kind: "stop",
        badge: String(st.sequence),
      })
    );
    const live: LiveLayer | undefined =
      currentPos || track.length > 1
        ? {
            vehicles: currentPos
              ? [
                  {
                    position: currentPos,
                    plate,
                    label: [
                      plate ?? t("Véhicule"),
                      driverName(selectedTrip.driverId),
                      tracked?.last ? positionSummary(tracked.last, t) : "",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                    stale: isStalePosition(tracked?.last),
                  },
                ]
              : [],
            tracks: track.length > 1 ? [track] : [],
          }
        : undefined;

    // Itinéraire prévu : départ puis arrêts dans l'ordre de passage.
    const route: LatLng[] = [];
    if (departure) route.push(departure);
    stops.forEach((st) => route.push([Number(st.latitude), Number(st.longitude)]));

    return {
      center: departure ?? currentPos ?? (DEFAULT_MAP_CENTER as LatLng),
      points,
      route,
      live,
    };
  }, [selectedTrip, vehicles, drivers, positionByTrip, t]);

  function changeTab(tab: string) {
    router.replace(`/dashboard/manager/trips?tab=${tab}`, { scroll: false });
  }

  async function handleStartTrip(id: string) {
    setStartingId(id);
    setStartError(null);
    try {
      await startTripOfflineAware(id);
      refetch();
      router.replace("/dashboard/manager/trips?tab=ongoing", { scroll: false });
    } catch (err) {
      setStartError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setStartingId(null);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeletingId(id);
    try {
      await deleteTripOfflineAware(id);
      refetch();
      setDeleteTarget(null);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleExportPdf() {
    if (filteredHistory.length === 0) return;
    setExportingPdf(true);
    try {
      const { exportTripsHistoryPdf } = await import("@/lib/export/trips-history-pdf");
      await exportTripsHistoryPdf({
        trips: filteredHistory,
        vehicles: vehicles ?? [],
        drivers: drivers ?? [],
        periodLabel: periodLabel(periodPreset, customFrom, customTo),
      });
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div>
      <PageHeader title={t("Trajets")} description={t("Historique et suivi temps réel.")}>
        <div className="flex gap-2">
          <Button variant="secondary" asChild>
            <Link href="/dashboard/manager/trips/templates">{t("Modèles")}</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/dashboard/manager/trips/return">{t("Enregistrer un retour")}</Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/manager/trips/plan">
              <Plus className="h-4 w-4" /> {t("Planifier un trajet")}
            </Link>
          </Button>
        </div>
      </PageHeader>
      <FleetScopeNotice />

      <DataGate loading={loading} error={error}>
        <Tabs value={activeTab} onValueChange={changeTab}>
          <TabsList>
            <TabsTrigger value="created">
              {t("Créés")} ({created.length})
            </TabsTrigger>
            <TabsTrigger value="ongoing">
              {t("En cours")} ({ongoing.length})
            </TabsTrigger>
            <TabsTrigger value="validate">
              {t("Retours à valider")} ({toValidate.length})
            </TabsTrigger>
            <TabsTrigger value="history">
              {t("Historique")} ({filteredHistory.length})
            </TabsTrigger>
            <TabsTrigger value="live">{t("Temps réel")}</TabsTrigger>
          </TabsList>

          <TabsContent value="created">
            {startError ? <p className="mb-3 text-sm text-destructive">{startError}</p> : null}
            <TripTable
              trips={created}
              vehicles={vehicles ?? []}
              driverName={driverName}
              emptyMessage={t("Aucun trajet créé en attente de lancement.")}
              showStartAction
              checklistStates={checklistStates}
              returnTab="created"
              onStart={handleStartTrip}
              startingId={startingId}
              onDelete={(id, code) => setDeleteTarget({ id, code })}
              deletingId={deletingId}
              t={t}
            />
          </TabsContent>

          <TabsContent value="ongoing">
            <TripTable
              trips={ongoing}
              vehicles={vehicles ?? []}
              driverName={driverName}
              emptyMessage={t("Aucun trajet en cours.")}
              showReturnAction
              returnTab="ongoing"
              onDelete={(id, code) => setDeleteTarget({ id, code })}
              deletingId={deletingId}
              t={t}
            />
          </TabsContent>

          <TabsContent value="validate">
            <TripTable
              trips={toValidate}
              vehicles={vehicles ?? []}
              driverName={driverName}
              emptyMessage={t("Aucun retour déclaré en attente de validation.")}
              showEndColumn
              returnTab="validate"
              onDelete={(id, code) => setDeleteTarget({ id, code })}
              deletingId={deletingId}
              t={t}
            />
          </TabsContent>
          <TabsContent value="history">
            <TripsHistoryToolbar
              periodPreset={periodPreset}
              onPeriodChange={setPeriodPreset}
              customFrom={customFrom}
              customTo={customTo}
              onCustomFromChange={setCustomFrom}
              onCustomToChange={setCustomTo}
              filteredCount={filteredHistory.length}
              totalCount={allHistory.length}
              onExportCsv={() => exportTripsCsv(filteredHistory, vehicles ?? [], drivers ?? [])}
              onExportPdf={handleExportPdf}
              exportingPdf={exportingPdf}
            />
            <TripTable
              trips={filteredHistory}
              vehicles={vehicles ?? []}
              driverName={driverName}
              emptyMessage={t("Aucun trajet dans l'historique pour cette période.")}
              showEndColumn
              returnTab="history"
              onDelete={(id, code) => setDeleteTarget({ id, code })}
              deletingId={deletingId}
              t={t}
            />
          </TabsContent>

          <TabsContent value="live">
            {ongoing.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">{t("Aucun trajet en cours.")}</p>
            ) : (
              <div className="space-y-4">
                <Card className="overflow-hidden">
                  <CardContent className="p-0">
                    {selectedTrip && (
                      <div className="border-b bg-muted/30 px-4 py-2 text-sm">
                        <span className="font-mono font-semibold text-primary">{selectedTrip.tripCode}</span>
                        <span className="mx-2 text-muted-foreground">·</span>
                        <span>{driverName(selectedTrip.driverId)}</span>
                        <span className="mx-2 text-muted-foreground">·</span>
                        <LicensePlate plate={vehiclePlateById(vehicles ?? [], selectedTrip.vehicleId) ?? "-"} />
                        <LivePositionLine position={positionByTrip.get(selectedTrip.id)} t={t} className="mt-1" />
                      </div>
                    )}
                    <MapView
                      key={selectedId}
                      className="h-[380px] w-full"
                      center={selectedMap.center}
                      zoom={selectedMap.points.length || selectedMap.live ? 12 : CAMEROON_VIEW.zoom}
                      points={selectedMap.points}
                      route={selectedMap.route}
                      live={selectedMap.live}
                      routeStyle="planned"
                      fitToContent
                    />
                  </CardContent>
                </Card>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {ongoing.map((trip) => {
                    const progress = stopProgress(trip);
                    const upcoming = (trip.stops ?? []).find((st) => st.status === "ARRIVED") ?? (trip.stops ?? []).find((st) => st.status === "PENDING");
                    const failed = (trip.stops ?? []).filter((st) => st.status === "FAILED").length;
                    const late = (trip.stops ?? []).filter((st) => st.punctuality === "LATE").length;
                    const lastClosed = [...(trip.stops ?? [])]
                      .filter((st) => st.completedAt)
                      .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0];
                    return (
                      <div
                        role="button"
                        tabIndex={0}
                        key={trip.id}
                        onClick={() => setSelectedOngoing(trip.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedOngoing(trip.id);
                          }
                        }}
                        className={cn(
                          "cursor-pointer rounded-2xl border border-border/60 bg-card p-4 text-left shadow-dashboard transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          selectedId === trip.id && "border-primary ring-2 ring-primary/20"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">{trip.tripCode}</span>
                          <div className="flex gap-1">
                            {trip.interrupted && <Badge variant="destructive">{t("Interrompu")}</Badge>}
                            <Badge variant={tripStatusBadgeVariant(trip.status)}>{tripStatusLabel(trip.status)}</Badge>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium">{driverName(trip.driverId)}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {t("Départ")} {formatTripDateTime(trip.startDate, trip.startTime)}
                            </p>
                          </div>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <LicensePlate plate={vehiclePlateById(vehicles ?? [], trip.vehicleId) ?? "-"} className="shrink-0" />
                            <FleetTag fleetId={trip.fleetId} />
                          </span>
                        </div>
                        <LivePositionLine position={positionByTrip.get(trip.id)} t={t} className="mt-2" />
                        {progress.total > 0 && (
                          <div className="mt-3 border-t border-border/60 pt-3">
                            <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-muted">
                              {(trip.stops ?? []).map((st) => (
                                <div
                                  key={st.id}
                                  className={cn(
                                    "flex-1",
                                    st.status === "COMPLETED" ? "bg-emerald-500" : st.status === "FAILED" ? "bg-destructive" : st.status === "SKIPPED" ? "bg-muted-foreground/40" : st.status === "ARRIVED" ? "bg-warning" : "bg-transparent"
                                  )}
                                />
                              ))}
                            </div>
                            <p className="mt-2 truncate text-xs text-muted-foreground">
                              <span className="tabular-nums">{progress.done}/{progress.total}</span> {t("arrêts")}
                              {upcoming ? ` · ${t("Prochain")} : ${upcoming.location}` : ""}
                            </p>
                            {lastClosed && (
                              <p className="mt-1 truncate text-xs text-muted-foreground">
                                {t("Dernier arrêt")} : {lastClosed.location} · {codeLabel(lastClosed.status, "stopStatus")} {stopTime(lastClosed.completedAt)}
                              </p>
                            )}
                            {trip.interrupted && trip.interruptionIncidentId && (
                              <Link
                                href={`/dashboard/manager/operations/incidents/${trip.interruptionIncidentId}`}
                                onClick={(e) => e.stopPropagation()}
                                className="mt-1 block truncate text-xs font-medium text-destructive hover:underline"
                              >
                                {t("Véhicule immobilisé : voir l'incident")}
                              </Link>
                            )}
                            {(failed > 0 || late > 0) && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {failed > 0 && <Badge variant="destructive">{failed} {t("arrêt(s) non servi(s)")}</Badge>}
                                {late > 0 && <Badge variant="warning">{late} {t("arrivée(s) en retard")}</Badge>}
                              </div>
                            )}
                          </div>
                        )}
                        <Link
                          href={`/dashboard/manager/trips/${trip.id}?returnTab=live`}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-3 inline-flex text-xs font-medium text-primary hover:underline"
                        >
                          {t("Voir les détails")}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DataGate>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t("Supprimer le trajet")}
        description={
          deleteTarget
            ? t(`Confirmez la suppression du trajet ${deleteTarget.code ?? deleteTarget.id}. Cette action est irréversible.`)
            : ""
        }
        confirmLabel={t("Supprimer")}
        variant="destructive"
        loading={!!deletingId}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
