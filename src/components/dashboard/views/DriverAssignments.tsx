"use client";

import { useState } from "react";
import { BellRing, CalendarClock, CheckCheck, Moon } from "lucide-react";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassNotice,
  IconTile,
  ScreenTitle,
  toneFromVariant,
} from "@/components/driver/glass";
import { cn } from "@/lib/utils";
import { useDriverAssignments, useDriverVehicle } from "@/lib/offline/hooks/useDriverResources";
import { acknowledgeAssignment } from "@/lib/api/manager";
import type { AssignmentResponse } from "@/lib/api/types/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { getCurrentUser } from "@/lib/auth/session";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import { DriverAbsenceSection } from "./DriverAbsenceSection";

const statusLabel: Record<string, { label: string; variant: "default" | "muted" | "success" | "destructive" }> = {
  IN_PROGRESS: { label: "En cours", variant: "default" },
  PLANNED: { label: "À venir", variant: "muted" },
  PENDING: { label: "À venir", variant: "muted" },
  COMPLETED: { label: "Terminé", variant: "success" },
  CANCELLED: { label: "Annulé", variant: "destructive" },
  NO_SHOW: { label: "Absent", variant: "destructive" },
};

/** Poste à venir dont le chauffeur n'a pas encore accusé réception (création ou modification). */
function needsAck(a: AssignmentResponse): boolean {
  return (a.status === "PENDING" || a.status === "IN_PROGRESS") && !a.acknowledgedAt;
}

function AssignmentCard({ assignment, onAcknowledged }: { assignment: AssignmentResponse; onAcknowledged: () => void }) {
  const { t } = useLang();
  const { data: vehicle } = useDriverVehicle(assignment.vehicleId);
  const st = statusLabel[assignment.status] ?? statusLabel.PENDING;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingAck = needsAck(assignment);
  const night = assignment.endDatetime.slice(0, 10) !== assignment.startDatetime.slice(0, 10);

  async function acknowledge() {
    setBusy(true);
    setError(null);
    try {
      await acknowledgeAssignment(assignment.id);
      onAcknowledged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard className={cn("p-4", pendingAck && "border-[#FBBF24]/45")}>
      <div className="flex items-center gap-3">
        <IconTile icon={night ? Moon : CalendarClock} tone={pendingAck ? "warning" : "info"} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8CCBF5]">
            {codeLabel(assignment.status, "assignmentStatus")}
            {night ? <span className="ml-1.5 normal-case tracking-normal text-white/55">· {t("Poste de nuit")}</span> : null}
          </p>
          <p className="mt-0.5 font-semibold text-[#F5F9FC]">{formatDateTime(assignment.startDatetime)}</p>
          <p className="text-xs text-white/55">→ {formatDateTime(assignment.endDatetime)}</p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <GlassBadge tone={toneFromVariant(st.variant)}>{t(st.label)}</GlassBadge>
          {assignment.acknowledgedAt && (
            <GlassBadge tone="success"><CheckCheck className="h-3 w-3" /> {t("Confirmé")}</GlassBadge>
          )}
        </div>
      </div>
      {pendingAck && assignment.changeReason && (
        <GlassNotice tone="warning" className="mt-3">
          {t("Poste modifié")} : {assignment.changeReason}
        </GlassNotice>
      )}
      {assignment.notes && (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5">
          <p className="text-xs font-semibold text-[#8CCBF5]">{t("Consigne du gestionnaire")}</p>
          <p className="mt-0.5 whitespace-pre-line break-words text-sm text-white/80">{assignment.notes}</p>
        </div>
      )}
      {assignment.cancelReason && (
        <p className="mt-3 text-sm text-white/60">{t("Motif d'annulation")} : {assignment.cancelReason}</p>
      )}
      {assignment.status === "NO_SHOW" && (
        <GlassNotice tone="danger" className="mt-3">
          {t("Vous avez été marqué absent à ce poste. Contactez votre gestionnaire si c'est une erreur.")}
        </GlassNotice>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <span className="text-xs text-white/55">{t("Véhicule")}</span>
        <LicensePlate plate={vehicle?.licensePlate ?? "-"} className="text-xs" />
      </div>
      {error && <GlassNotice tone="danger" className="mt-3">{error}</GlassNotice>}
      {pendingAck && (
        <GlassButton className="mt-4 w-full" variant="secondary" icon={CheckCheck} disabled={busy} onClick={() => void acknowledge()}>
          {busy ? t("Patientez…") : t("J'ai pris connaissance de ce poste")}
        </GlassButton>
      )}
      {assignment.status === "PLANNED" || assignment.status === "PENDING" ? (
        <GlassButton href="/dashboard/driver/trips/active" arrow className="mt-3 w-full">
          {t("Démarrer le trajet")}
        </GlassButton>
      ) : null}
    </GlassCard>
  );
}

export function DriverAssignments() {
  const { t } = useLang();
  const { data: assignments, loading, error, refetch } = useDriverAssignments(false);
  useRefetchOnFocus(refetch);
  const driverId = getCurrentUser()?.id ?? "";
  const [ackAllBusy, setAckAllBusy] = useState(false);
  const toAck = (assignments ?? []).filter(needsAck);

  async function acknowledgeAll() {
    setAckAllBusy(true);
    try {
      for (const a of toAck) await acknowledgeAssignment(a.id);
    } finally {
      setAckAllBusy(false);
      refetch();
    }
  }

  return (
    <div className="space-y-6">
      <ScreenTitle
        title={t("Mes affectations")}
        subtitle={t("Vos créneaux planifiés par le gestionnaire de flotte.")}
        backHref="/dashboard/driver"
      />

      {toAck.length > 0 && (
        <GlassCard className="border-[#FBBF24]/40 bg-[#FBBF24]/[0.08] p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-[#FDE68A]">
            <BellRing className="h-4 w-4 shrink-0 text-[#FBBF24]" />
            {toAck.length} {t("poste(s) nouveau(x) ou modifié(s) à confirmer")}
          </p>
          <GlassButton className="mt-3 w-full" size="md" icon={CheckCheck} disabled={ackAllBusy} onClick={() => void acknowledgeAll()}>
            {t("Tout confirmer")}
          </GlassButton>
        </GlassCard>
      )}

      <DataGate loading={loading} error={error} empty={(assignments ?? []).length === 0}>
        <div className="space-y-4">
          {(assignments ?? []).map((assignment) => (
            <AssignmentCard key={assignment.id} assignment={assignment} onAcknowledged={() => refetch()} />
          ))}
        </div>
      </DataGate>

      {driverId && <DriverAbsenceSection driverId={driverId} />}

      <GlassButton href="/dashboard/driver" variant="ghost" icon={CalendarClock} className="w-full">
        {t("Retour à l'accueil")}
      </GlassButton>
    </div>
  );
}
