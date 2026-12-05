"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Ban, Clock, Fuel, Gauge, Info, PackageCheck, Pencil, Play, RotateCcw, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGate } from "../DataGate";
import { InfoRow, MetricTile, ProgressMeter, SectionCard } from "../DashboardKit";
import { LicensePlate } from "../LicensePlate";
import { TripStopsPanel } from "../TripStopsPanel";
import { TripRouteMap } from "../TripRouteMap";
import { TripManifestCard } from "../TripManifestCard";
import { TripExpensesCard } from "../TripExpensesCard";
import { TripInterruptionNotice } from "../TripInterruptionNotice";
import { TripChecklistCard } from "../TripChecklistCard";
import { TripReturnValidationCard } from "../TripReturnValidationCard";
import { TripCancelDialog, TripEditDialog } from "../TripManageDialogs";
import { TripRepeatActions } from "../TripRepeatActions";
import { TripCrewCard } from "../crew/TripCrewCard";
import { TripCouplingCard } from "../coupling/TripCouplingCard";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  approveTripSubmission,
  fetchDrivers,
  fetchTrip,
  fetchTripPositions,
  fetchTripSubmissions,
  fetchVehicles,
  rejectTripSubmission,
} from "@/lib/api/manager";
import type { MissionSubmission, TripPositions } from "@/lib/api/types/manager";
import { startTripOfflineAware } from "@/lib/offline/mutations/trip-mutations";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { codeLabel } from "@/lib/labels";
import {
  driverFullName,
  driverLabel,
  formatTripDateTime,
  formatTripDistance,
  tripStatusBadgeVariant,
  tripStatusLabel,
  vehiclePlateById,
} from "@/lib/api/mappers/manager";
import { stopProgress, stopTime } from "@/lib/trips/stops";
import { useLang } from "@/lib/i18n";

export function TripDetail({ id }: { id: string }) {
  const { t } = useLang();
  const searchParams = useSearchParams();
  const returnTab = searchParams.get("returnTab");
  const backHref =
    returnTab && ["ongoing", "validate", "history", "live"].includes(returnTab)
      ? `/dashboard/manager/trips?tab=${returnTab}`
      : "/dashboard/manager/trips";
  const { data: trip, loading, error, refetch } = useApiQuery(() => fetchTrip(id), [id]);
  const { data: vehicles } = useApiQuery(() => fetchVehicles(), []);
  const { data: drivers } = useApiQuery(() => fetchDrivers(), []);
  const { data: submissionData, refetch: refetchSubmissions } = useApiQuery(() => fetchTripSubmissions(id).catch(() => [] as MissionSubmission[]), [id]);
  const submissions = submissionData ?? [];
  const [actionError, setActionError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const live = trip?.status === "DEPARTED" || trip?.status === "ARRIVED";
  const modifiable = trip?.status === "SCHEDULED" || live;
  // Position partagée par le chauffeur et parcours réel (trajet en cours ou terminé).
  const tracked = live || trip?.status === "COMPLETED" || trip?.status === "RETURN_DECLARED";
  const { data: positions, refetch: refetchPositions } = useApiQuery(
    () => (tracked ? fetchTripPositions(id).catch(() => null as TripPositions | null) : Promise.resolve(null as TripPositions | null)),
    [id, tracked]
  );
  function refreshAll() {
    void refetch();
    void refetchSubmissions();
    if (live) void refetchPositions();
  }
  // En route, les actions du chauffeur (arrêts, preuves, signalements) et sa position apparaissent sans recharger.
  useAutoRefresh(refreshAll, Boolean(trip && (live || trip.status === "SCHEDULED")), live ? 20_000 : 60_000);

  async function start() {
    if (!trip) return;
    setStarting(true);
    setActionError(null);
    try {
      await startTripOfflineAware(trip.id);
      refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setStarting(false);
    }
  }

  async function review(sub: MissionSubmission, approve: boolean) {
    setActionError(null);
    try {
      if (approve) {
        await approveTripSubmission(sub.id);
      } else {
        const reason = typeof window !== "undefined" ? window.prompt(t("Motif du refus (facultatif)")) : null;
        await rejectTripSubmission(sub.id, reason ?? undefined);
      }
      await refetchSubmissions();
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  const driver = (drivers ?? []).find((d) => d.userId === trip?.driverId);
  const plate = trip ? vehiclePlateById(vehicles ?? [], trip.vehicleId) : null;
  const progress = trip ? stopProgress(trip) : { done: 0, total: 0 };
  const lastStop = trip?.stops?.[trip.stops.length - 1]?.location ?? trip?.destinationLocation ?? "-";

  return (
    <div className="space-y-6">
      <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> {t("Trajets")}
      </Link>

      <DataGate loading={loading} error={error}>
        {trip && (
          <>
            <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-dashboard">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm text-muted-foreground">{trip.tripCode ?? trip.id}</span>
                    <Badge variant={tripStatusBadgeVariant(trip.status)}>{tripStatusLabel(trip.status)}</Badge>
                    {trip.interrupted && <Badge variant="destructive">{t("Interrompu")}</Badge>}
                  </div>
                  <h1 className="flex flex-wrap items-center gap-2 font-display text-xl font-bold sm:text-2xl">
                    <span className="truncate">{trip.departureLocation ?? t("Départ")}</span>
                    <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{lastStop}</span>
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    {formatTripDateTime(trip.startDate, trip.startTime)}
                    {trip.scheduledReturnDatetime ? ` → ${stopTime(trip.scheduledReturnDatetime)}` : ""}
                    {trip.missionObject ? ` · ${trip.missionObject}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-4">
                  {plate && <LicensePlate plate={plate} />}
                  {progress.total > 0 && (
                    <div className="w-40">
                      <ProgressMeter
                        label={t("Arrêts")}
                        value={progress.done}
                        max={progress.total}
                        display={`${progress.done} / ${progress.total}`}
                        tone={progress.done === progress.total ? "success" : "default"}
                      />
                    </div>
                  )}
                </div>
              </div>
              {modifiable && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-border/60 pt-4">
                  {trip.status === "SCHEDULED" && (
                    <Button size="sm" className="gap-1.5" disabled={starting} onClick={() => void start()}>
                      <Play className="h-4 w-4" />
                      {t("Enregistrer le départ")}
                    </Button>
                  )}
                  {live && (
                    <Button size="sm" variant="secondary" className="gap-1.5" asChild>
                      <Link href={`/dashboard/manager/trips/return?code=${encodeURIComponent(trip.tripCode ?? "")}`}>
                        <RotateCcw className="h-4 w-4" />
                        {t("Enregistrer le retour")}
                      </Link>
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => setEditOpen(true)}>
                    <Pencil className="h-4 w-4" />
                    {t("Modifier le trajet")}
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5 text-destructive" onClick={() => setCancelOpen(true)}>
                    <Ban className="h-4 w-4" />
                    {t("Annuler le trajet")}
                  </Button>
                  {live && <span className="ml-auto self-center text-xs text-muted-foreground">{t("Suivi en direct : mise à jour automatique")}</span>}
                </div>
              )}
              {actionError ? <p className="mt-3 text-sm text-destructive">{actionError}</p> : null}
            </div>

            <TripInterruptionNotice trip={trip} role="manager" />
            <TripChecklistCard trip={trip} onChanged={refreshAll} />

            <TripReturnValidationCard trip={trip} onChanged={refreshAll} />
            <TripRepeatActions trip={trip} onChanged={refreshAll} />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricTile label={t("Chauffeur")} value={<span className="text-base">{driver ? (driverFullName(driver) ?? driverLabel(driver)) : "-"}</span>} icon={UserRound} />
              <MetricTile label={t("Distance")} value={formatTripDistance(trip)} icon={Gauge} />
              <MetricTile label={t("Durée")} value={trip.durationMinutes != null ? `${trip.durationMinutes} min` : "-"} icon={Clock} />
              <MetricTile
                label={t("Carburant consommé")}
                value={trip.computedFuelConsumed != null ? `${trip.computedFuelConsumed} L` : "-"}
                icon={Fuel}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-5">
              <div className="space-y-6 xl:col-span-3">
                {(trip.stops ?? []).length > 0 && <TripStopsPanel trip={trip} onChanged={refreshAll} />}
              </div>
              <div className="space-y-6 xl:col-span-2">
                <TripRouteMap trip={trip} positions={positions} />
                <TripCrewCard trip={trip} driverName={driver ? (driverFullName(driver) ?? driverLabel(driver)) : "-"} />
                <TripCouplingCard trip={trip} onChanged={refreshAll} />
                <SectionCard title={t("Informations")} icon={Info}>
                  <dl className="grid gap-4 sm:grid-cols-2">
                    <InfoRow label={t("Départ")} value={formatTripDateTime(trip.startDate, trip.startTime)} />
                    <InfoRow label={t("Retour")} value={trip.endDate ? formatTripDateTime(trip.endDate, trip.endTime) : "-"} />
                    <InfoRow label={t("Lieu de départ")} value={trip.departureLocation} />
                    <InfoRow label={t("Livraisons terminées")} value={trip.arrivedAt ? stopTime(trip.arrivedAt) : "-"} />
                    <InfoRow label={t("Index kilométrage")} value={trip.departureKmIndex != null ? `${trip.departureKmIndex}${trip.returnKmIndex != null ? ` → ${trip.returnKmIndex}` : ""}` : "-"} />
                    <InfoRow label={t("Index carburant (L)")} value={trip.departureFuelIndex != null ? `${trip.departureFuelIndex}${trip.returnFuelIndex != null ? ` → ${trip.returnFuelIndex}` : ""}` : "-"} />
                    {trip.arrivalNotes ? (
                      <div className="sm:col-span-2"><InfoRow label={t("Remarques du chauffeur")} value={trip.arrivalNotes} /></div>
                    ) : null}
                    {trip.status === "MISSED" || trip.status === "CANCELLED" ? (
                      <div className="sm:col-span-2"><InfoRow label={t("Motif")} value={trip.cancelReason} /></div>
                    ) : null}
                  </dl>
                </SectionCard>
              </div>
            </div>

            <TripManifestCard trip={trip} onChanged={refreshAll} />
            <TripExpensesCard trip={trip} />

            {submissions.length > 0 && (
              <SectionCard title={t("Changements de chargement signalés")} icon={PackageCheck} flush>
                <ul className="divide-y divide-border/60">
                  {submissions.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                      <span className="min-w-0">
                        <Badge variant="outline" className="mr-2">{s.changeType === "REMOVE" ? t("Retrait") : t("Ajout")}</Badge>
                        {s.description || codeLabel(s.itemType)} {s.quantity ? `× ${s.quantity}` : ""}
                        {s.rejectionReason ? <span className="ml-2 text-muted-foreground">({s.rejectionReason})</span> : null}
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {t("Signalé")} {stopTime(s.createdAt)}
                          {s.reviewedAt ? ` · ${t("Traité")} ${stopTime(s.reviewedAt)}` : ""}
                          {s.notes ? ` · ${s.notes}` : ""}
                        </span>
                      </span>
                      {s.status === "PENDING" ? (
                        <span className="flex gap-2">
                          <Button size="sm" onClick={() => void review(s, true)}>{t("Valider")}</Button>
                          <Button size="sm" variant="outline" onClick={() => void review(s, false)}>{t("Refuser")}</Button>
                        </span>
                      ) : (
                        <Badge variant={s.status === "APPROVED" ? "success" : "destructive"}>{codeLabel(s.status)}</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}
            <TripEditDialog trip={trip} open={editOpen} onOpenChange={setEditOpen} vehicles={vehicles ?? []} drivers={drivers ?? []} onSaved={refreshAll} />
            <TripCancelDialog trip={trip} open={cancelOpen} onOpenChange={setCancelOpen} onCancelled={refreshAll} />
          </>
        )}
      </DataGate>
    </div>
  );
}
