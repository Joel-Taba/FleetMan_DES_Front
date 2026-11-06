"use client";

import { CalendarClock, Car, ClipboardList, FileText, MessageSquare, Navigation, Route, Truck } from "lucide-react";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import {
  useDriverActiveTrip,
  useDriverAssignments,
  useDriverProfile,
  useDriverTripHistory,
  useDriverVehicle,
} from "@/lib/offline/hooks/useDriverResources";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyUnreadMessageCount } from "@/lib/api/manager";
import { formatDateTime, tripStatusLabel } from "@/lib/api/mappers/manager";
import type { ApiTrip } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { isStopClosed, stopTime } from "@/lib/trips/stops";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { cn } from "@/lib/utils";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassListItem,
  IconChip,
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

function RecentTripRow({ trip }: { trip: ApiTrip }) {
  const { data: vehicle } = useDriverVehicle(trip.vehicleId);
  return (
    <GlassListItem
      href="/dashboard/driver/trips"
      leading={<IconTile icon={Route} />}
      title={`${trip.startDate} · ${trip.startTime?.slice(0, 5) ?? ""}`}
      subtitle={trip.tripCode ?? trip.id}
      trailing={
        <div className="flex flex-col items-end gap-1.5">
          <GlassBadge tone={trip.status === "COMPLETED" ? "success" : trip.status === "CANCELLED" ? "danger" : "neutral"}>
            {tripStatusLabel(trip.status)}
          </GlassBadge>
          {vehicle?.licensePlate ? <LicensePlate plate={vehicle.licensePlate} className="text-[10px]" /> : null}
        </div>
      }
    />
  );
}

export function DriverDashboard() {
  const { t } = useLang();
  const { data: profile, loading, error } = useDriverProfile();
  const { data: activeTrip, refetch: refetchActive } = useDriverActiveTrip();
  const { data: assignments } = useDriverAssignments(true);
  const { data: vehicle } = useDriverVehicle(profile?.assignedVehicleId);
  const { data: history, refetch: refetchHistory } = useDriverTripHistory();
  const { data: messagesUnread, refetch: refetchMessagesUnread } = useApiQuery(fetchMyUnreadMessageCount, []);
  // Départ enregistré ou trajet assigné par le gestionnaire : la carte principale suit sans recharger.
  useAutoRefresh(() => {
    void refetchActive();
    void refetchHistory();
    void refetchMessagesUnread();
  }, true, activeTrip ? 30_000 : 60_000);
  const nextTrip = (history ?? [])
    .filter((x) => x.status === "SCHEDULED")
    .sort((a, b) => `${a.startDate}T${a.startTime}`.localeCompare(`${b.startDate}T${b.startTime}`))[0];
  const { data: nextVehicle } = useDriverVehicle(!activeTrip && nextTrip ? nextTrip.vehicleId : null);

  const todays = assignments ?? [];
  const toAck = todays.filter((a) => (a.status === "PENDING" || a.status === "IN_PROGRESS") && !a.acknowledgedAt).length;
  const nextShift = todays.find((a) => a.status !== "COMPLETED" && a.status !== "CANCELLED");
  const stops = activeTrip?.stops ?? [];
  const closed = stops.filter(isStopClosed).length;

  return (
    <div className="space-y-7">
      <PageIntro
        eyebrow={t("Bonjour")}
        title={profile?.firstName ?? ""}
        subtitle={t("Prêt pour votre journée ?")}
      />

      <DataGate loading={loading} error={error}>
        {/* Carte principale : course en cours ou véhicule du jour. */}
        <GlassCard className="overflow-hidden p-5">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#5BB4F0]/25 blur-3xl" />
          <div className="relative flex items-start gap-4">
            <div className="min-w-0 flex-1">
              {activeTrip ? (
                <>
                  <GlassBadge tone="success">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" />
                    {t("Trajet en cours")}
                  </GlassBadge>
                  <p className="mt-3 font-mono text-xs text-white/60">{activeTrip.tripCode}</p>
                  <p className="mt-1 font-display text-xl font-semibold leading-snug text-[#F5F9FC]">
                    {activeTrip.destinationLocation ?? t("Destination non précisée")}
                  </p>
                  {stops.length > 0 ? (
                    <p className="mt-1 text-sm text-[#8CCBF5]">
                      {closed} / {stops.length} {t("arrêt(s) clos")}
                    </p>
                  ) : null}
                </>
              ) : nextTrip ? (
                <>
                  <GlassBadge tone="info">{t("Prochain trajet")}</GlassBadge>
                  <p className="mt-3 font-mono text-xs text-white/60">{nextTrip.tripCode}</p>
                  <p className="mt-1 font-display text-xl font-semibold leading-snug text-[#F5F9FC]">
                    {nextTrip.startDate} · {nextTrip.startTime?.slice(0, 5)}
                  </p>
                  <p className="mt-1 text-sm text-[#8CCBF5]">
                    {(nextTrip.stops ?? []).length} {t("arrêt(s)")}
                    {nextTrip.destinationLocation ? ` · → ${nextTrip.destinationLocation}` : ""}
                  </p>
                  {nextTrip.missionObject ? <p className="mt-1 truncate text-sm text-white/60">{nextTrip.missionObject}</p> : null}
                  {nextTrip.scheduledReturnDatetime ? (
                    <p className="mt-1 text-xs text-white/50">{t("Retour prévu")} {stopTime(nextTrip.scheduledReturnDatetime)}</p>
                  ) : null}
                  {nextVehicle?.licensePlate ? <LicensePlate plate={nextVehicle.licensePlate} className="mt-3 text-sm" /> : null}
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-[#8CCBF5]">{t("Mon véhicule")}</p>
                  {vehicle ? (
                    <>
                      <p className="mt-1 font-display text-xl font-semibold text-[#F5F9FC]">
                        {vehicle.brand} {vehicle.model}
                      </p>
                      <LicensePlate plate={vehicle.licensePlate} className="mt-3 text-base" />
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-white/70">{t("Aucun véhicule assigné. Contactez votre gestionnaire.")}</p>
                  )}
                </>
              )}
            </div>
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[22px] border border-white/15 bg-gradient-to-br from-[#2696E4]/50 to-[#0A2334]/40 text-[#BFE3FB] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
              <Truck className="h-9 w-9" aria-hidden="true" />
            </span>
          </div>

          {activeTrip && stops.length > 0 ? (
            <div className="relative mt-4 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-white/10">
              {stops.map((s) => (
                <div
                  key={s.id}
                  className={cn(
                    "flex-1",
                    s.status === "COMPLETED" ? "bg-[#34D399]" : s.status === "FAILED" ? "bg-[#F87171]" : s.status === "SKIPPED" ? "bg-white/40" : "bg-transparent"
                  )}
                />
              ))}
            </div>
          ) : null}

          {!activeTrip && !nextTrip && nextShift ? (
            <div className="relative mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5">
              <CalendarClock className="h-4 w-4 shrink-0 text-[#8CCBF5]" aria-hidden="true" />
              <p className="min-w-0 flex-1 truncate text-sm text-white/80">
                {t("Prochain poste")} : {formatDateTime(nextShift.startDatetime)} → {formatDateTime(nextShift.endDatetime)}
              </p>
            </div>
          ) : null}

          <GlassButton href={activeTrip ? "/dashboard/driver/trips/active" : "/dashboard/driver/trips"} size="lg" arrow className="relative mt-5 w-full">
            {activeTrip ? t("Voir ma course active") : t("Voir mes trajets")}
          </GlassButton>
          {!activeTrip && nextTrip ? (
            <p className="relative mt-2 text-center text-xs text-white/50">{t("Le départ est enregistré par votre gestionnaire.")}</p>
          ) : null}
        </GlassCard>

        {/* Actions rapides. */}
        <div className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6">
          <IconChip href="/dashboard/driver/trips/active" icon={Navigation} label={t("Trajet actif")} active={Boolean(activeTrip)} />
          <IconChip href="/dashboard/driver/assignments" icon={CalendarClock} label={t("Mes postes")} badge={toAck} />
          <IconChip href="/dashboard/driver/declarations" icon={ClipboardList} label={t("Déclarer")} />
          <IconChip href="/dashboard/driver/documents" icon={FileText} label={t("Documents")} />
          <IconChip href="/dashboard/driver/vehicle" icon={Car} label={t("Véhicule")} />
          <IconChip href="/dashboard/driver/messages" icon={MessageSquare} label={t("Messages")} badge={messagesUnread?.unread ?? 0} />
        </div>

        <section>
          <SectionTitle title={t("Aujourd'hui")} href="/dashboard/driver/assignments" />
          {todays.length === 0 ? (
            <GlassCard className="px-5 py-4 text-sm text-white/60">{t("Aucune affectation aujourd'hui.")}</GlassCard>
          ) : (
            <ul className="space-y-3">
              {todays.slice(0, 3).map((assignment) => (
                <li key={assignment.id}>
                  <GlassListItem
                    href="/dashboard/driver/assignments"
                    leading={<IconTile icon={CalendarClock} />}
                    title={formatDateTime(assignment.startDatetime)}
                    subtitle={`→ ${formatDateTime(assignment.endDatetime)}`}
                    trailing={
                      <GlassBadge tone={ASSIGNMENT_TONE[assignment.status] ?? "neutral"}>
                        {codeLabel(assignment.status, "assignmentStatus")}
                      </GlassBadge>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {(history ?? []).length > 0 ? (
          <section>
            <SectionTitle title={t("Trajets récents")} href="/dashboard/driver/trips" />
            <ul className="space-y-3">
              {(history ?? []).slice(0, 3).map((trip) => (
                <li key={trip.id}>
                  <RecentTripRow trip={trip} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </DataGate>
    </div>
  );
}
