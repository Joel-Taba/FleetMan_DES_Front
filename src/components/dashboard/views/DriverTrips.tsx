"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, ChevronDown, History, Navigation, Route } from "lucide-react";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import {
  useDriverActiveTrip,
  useDriverAssignments,
  useDriverTripHistory,
  useDriverVehicle,
} from "@/lib/offline/hooks/useDriverResources";
import { formatDateTime, tripStatusLabel } from "@/lib/api/mappers/manager";
import type { ApiTrip, MissionSubmission } from "@/lib/api/types/manager";
import { fetchTripSubmissions } from "@/lib/api/manager";
import { isStopClosed, stopTime } from "@/lib/trips/stops";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { TripInterruptionNotice } from "../TripInterruptionNotice";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassListItem,
  IconTile,
  PageIntro,
  SectionTitle,
  type GlassTone,
} from "@/components/driver/glass";

const ASSIGNMENT_TONE: Record<string, GlassTone> = {
  IN_PROGRESS: "info",
  PLANNED: "neutral",
  PENDING: "neutral",
  COMPLETED: "success",
  CANCELLED: "danger",
};

function tripTone(status: string): GlassTone {
  if (status === "COMPLETED") return "success";
  if (status === "CANCELLED" || status === "MISSED") return "danger";
  if (status === "DEPARTED" || status === "ONGOING") return "info";
  return "neutral";
}

function tripKey(trip: ApiTrip) {
  return `${trip.startDate ?? ""}T${trip.startTime ?? ""}`;
}

/** Détail d'un trajet pour le chauffeur : arrêts, manifeste, décisions du gestionnaire, remarques. */
function TripDetails({ trip }: { trip: ApiTrip }) {
  const { t } = useLang();
  const [submissions, setSubmissions] = useState<MissionSubmission[] | null>(null);
  const stops = trip.stops ?? [];
  const lines = (trip.details ?? []).filter((d) => d.id);

  useEffect(() => {
    if (trip.status === "SCHEDULED") return;
    let cancelled = false;
    fetchTripSubmissions(trip.id)
      .then((list) => !cancelled && setSubmissions(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [trip.id, trip.status]);

  return (
    <div className="mt-3 space-y-3 border-t border-white/10 pt-3 text-sm">
      <TripInterruptionNotice trip={trip} role="driver" />
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-white/50">{t("Départ")}</dt>
          <dd className="text-white/85">{trip.startDate} · {trip.startTime?.slice(0, 5) ?? "-"}{trip.departureLocation ? ` · ${trip.departureLocation}` : ""}</dd>
        </div>
        <div>
          <dt className="text-white/50">{t("Retour prévu")}</dt>
          <dd className="text-white/85">{trip.scheduledReturnDatetime ? stopTime(trip.scheduledReturnDatetime) : "-"}</dd>
        </div>
        {trip.missionObject ? (
          <div className="col-span-2">
            <dt className="text-white/50">{t("Objet de la mission")}</dt>
            <dd className="text-white/85">{trip.missionObject}</dd>
          </div>
        ) : null}
        {trip.cancelReason ? (
          <div className="col-span-2">
            <dt className="text-white/50">{t("Motif")}</dt>
            <dd className="text-[#FCA5A5]">{trip.cancelReason}</dd>
          </div>
        ) : null}
      </dl>

      {stops.length > 0 && (
        <ol className="space-y-2">
          {stops.map((s) => {
            const ofStop = lines.filter((l) => l.stopId === s.id);
            return (
              <li key={s.id} className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 text-white/90">
                    {s.sequence}. {s.location}
                    <span className="block text-xs text-white/50">
                      {codeLabel(s.stopType, "stopType")}
                      {s.plannedArrival ? ` · ${t("Prévu")} ${stopTime(s.plannedArrival)}` : ""}
                      {s.arrivedAt ? ` · ${t("Arrivée")} ${stopTime(s.arrivedAt)}` : ""}
                    </span>
                  </span>
                  {isStopClosed(s) || s.status === "ARRIVED" ? (
                    <GlassBadge tone={s.status === "COMPLETED" ? "success" : s.status === "FAILED" ? "danger" : "neutral"}>{codeLabel(s.status, "stopStatus")}</GlassBadge>
                  ) : null}
                </div>
                {s.recipientName || s.notes || s.failureReason || s.failureNotes ? (
                  <p className="mt-1 text-xs text-white/60">
                    {[s.recipientName ? `${t("Réceptionnaire")} : ${s.recipientName}` : null, s.failureReason ? codeLabel(s.failureReason, "stopFailure") : null, s.failureNotes, s.notes]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                {ofStop.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-white/70">
                    {ofStop.map((l) => (
                      <li key={l.id} className="flex justify-between gap-2">
                        <span className="truncate">{l.description || codeLabel(l.itemType ?? "")}</span>
                        <span className="tabular-nums">{l.deliveredQuantity != null ? `${l.deliveredQuantity} / ` : ""}{l.departureQuantity ?? l.quantity}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {(submissions ?? []).length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#8CCBF5]">{t("Changements de chargement signalés")}</p>
          <ul className="space-y-1.5">
            {(submissions ?? []).map((sub) => (
              <li key={sub.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 text-white/80">
                  {sub.changeType === "REMOVE" ? "−" : "+"} {sub.description || codeLabel(sub.itemType)} {sub.quantity ? `× ${sub.quantity}` : ""}
                  {sub.rejectionReason ? <span className="block text-[#FCA5A5]">{t("Motif du refus")} : {sub.rejectionReason}</span> : null}
                </span>
                <GlassBadge tone={sub.status === "APPROVED" ? "success" : sub.status === "REJECTED" ? "danger" : "neutral"}>{codeLabel(sub.status)}</GlassBadge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function TripRow({ trip, upcoming }: { trip: ApiTrip; upcoming?: boolean }) {
  const { t } = useLang();
  const { data: vehicle } = useDriverVehicle(trip.vehicleId);
  const [open, setOpen] = useState(false);
  const stops = trip.stops ?? [];

  return (
    <li>
      <GlassListItem
        leading={<IconTile icon={upcoming ? CalendarClock : History} tone={upcoming ? "info" : "neutral"} />}
        title={`${trip.startDate} · ${trip.startTime?.slice(0, 5) ?? ""}`}
        subtitle={
          <span>
            <span className="font-mono">{trip.tripCode ?? trip.id}</span>
            {stops.length > 0 ? ` · ${stops.length} ${t("arrêt(s)")}` : ""}
            {trip.destinationLocation ? ` · → ${trip.destinationLocation}` : ""}
          </span>
        }
        trailing={<GlassBadge tone={tripTone(trip.status)}>{tripStatusLabel(trip.status)}</GlassBadge>}
      >
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <span className="truncate text-xs text-white/55">{vehicle ? `${vehicle.brand} ${vehicle.model}` : ""}</span>
          <LicensePlate plate={vehicle?.licensePlate ?? "-"} className="text-xs" />
        </div>
        <button
          type="button"
          className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-medium text-[#8CCBF5] hover:bg-white/[0.06]"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? t("Masquer le détail") : t("Voir le détail")}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {open ? <TripDetails trip={trip} /> : null}
      </GlassListItem>
    </li>
  );
}

export function DriverTrips() {
  const { t } = useLang();
  const { data: activeTrip, refetch: refetchActive } = useDriverActiveTrip();
  const { data: assignments, loading, error } = useDriverAssignments(false);
  const { data: history, loading: historyLoading, error: historyError, refetch: refetchHistory } = useDriverTripHistory();
  // Trajets assignés, modifiés ou annulés par le gestionnaire : la liste se met à jour seule.
  useAutoRefresh(() => {
    void refetchActive();
    void refetchHistory();
  }, true, 60_000);

  const upcoming = useMemo(
    () => (history ?? []).filter((x) => x.status === "SCHEDULED").sort((a, b) => tripKey(a).localeCompare(tripKey(b))),
    [history]
  );
  const past = useMemo(
    () =>
      (history ?? [])
        .filter((x) => x.status !== "SCHEDULED" && x.id !== activeTrip?.id)
        .sort((a, b) => tripKey(b).localeCompare(tripKey(a))),
    [history, activeTrip?.id]
  );

  return (
    <div className="space-y-7">
      <PageIntro title={t("Mes trajets & affectations")} subtitle={t("Vos postes planifiés et vos courses passées.")} />

      <GlassCard className={activeTrip ? "border-[#8CCBF5]/40 p-4" : "p-4"}>
        <div className="flex items-center gap-3">
          <IconTile icon={activeTrip ? Navigation : Route} tone={activeTrip ? "success" : "info"} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[#F5F9FC]">{activeTrip ? t("Trajet en cours") : t("Aucune course active")}</p>
            <p className="truncate text-xs text-white/55">
              {activeTrip
                ? `${activeTrip.tripCode ?? ""} · ${activeTrip.destinationLocation ?? t("Destination non précisée")}`
                : t("Le départ est enregistré par votre gestionnaire.")}
            </p>
          </div>
        </div>
        {activeTrip ? <TripInterruptionNotice trip={activeTrip} role="driver" className="mt-4" /> : null}
        <GlassButton href="/dashboard/driver/trips/active" variant={activeTrip ? "primary" : "secondary"} arrow className="mt-4 w-full">
          {activeTrip ? t("Voir ma course active") : t("Ouvrir l'écran trajet")}
        </GlassButton>
      </GlassCard>

      <section>
        <SectionTitle title={t("Trajets à venir")} />
        <DataGate loading={historyLoading} error={historyError} empty={upcoming.length === 0}>
          <ul className="space-y-3">
            {upcoming.map((trip) => (
              <TripRow key={trip.id} trip={trip} upcoming />
            ))}
          </ul>
        </DataGate>
      </section>

      <section>
        <SectionTitle title={t("Affectations")} href="/dashboard/driver/assignments" />
        <DataGate loading={loading} error={error} empty={(assignments ?? []).length === 0}>
          <ul className="space-y-3">
            {(assignments ?? []).map((assignment) => (
              <AssignmentRow key={assignment.id} assignment={assignment} />
            ))}
          </ul>
        </DataGate>
      </section>

      <section>
        <SectionTitle title={t("Historique")} />
        <DataGate loading={historyLoading} error={historyError} empty={past.length === 0}>
          <ul className="space-y-3">
            {past.slice(0, 15).map((trip) => (
              <TripRow key={trip.id} trip={trip} />
            ))}
          </ul>
        </DataGate>
      </section>
    </div>
  );
}

function AssignmentRow({
  assignment,
}: {
  assignment: {
    id: string;
    startDatetime: string;
    endDatetime: string;
    vehicleId: string;
    status: string;
  };
}) {
  const { t } = useLang();
  const { data: vehicle } = useDriverVehicle(assignment.vehicleId);

  return (
    <li>
      <GlassListItem
        leading={<IconTile icon={CalendarClock} />}
        title={formatDateTime(assignment.startDatetime)}
        subtitle={`→ ${formatDateTime(assignment.endDatetime)}`}
        trailing={
          <GlassBadge tone={ASSIGNMENT_TONE[assignment.status] ?? "neutral"}>
            {codeLabel(assignment.status, "assignmentStatus")}
          </GlassBadge>
        }
      >
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <span className="truncate text-xs text-white/55">{vehicle ? `${vehicle.brand} ${vehicle.model}` : t("Véhicule")}</span>
          <LicensePlate plate={vehicle?.licensePlate ?? "-"} className="text-xs" />
        </div>
      </GlassListItem>
    </li>
  );
}
