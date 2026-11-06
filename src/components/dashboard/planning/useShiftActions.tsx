"use client";

import { useState } from "react";
import { CheckCheck, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { deleteAssignment, updateAssignmentStatus } from "@/lib/api/manager";
import type {
  ApiDriver,
  ApiVehicle,
  AssignmentResponse,
  FleetResponse,
  ScheduleResponse,
} from "@/lib/api/types/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { ShiftDialog } from "./ShiftDialog";
import { ReasonDialog } from "./ReasonDialog";
import { isPublishedStatus } from "./planning-utils";

type Resources = {
  schedules: ScheduleResponse[];
  fleets: FleetResponse[];
  vehicles: ApiVehicle[];
  drivers: ApiDriver[];
  onChanged: () => void;
};

type PendingAction = { kind: "cancel" | "delete" | "noshow"; assignment: AssignmentResponse };

/** Dialogues partagés de création, modification, annulation et suppression de postes. */
export function useShiftActions({ schedules, fleets, vehicles, drivers, onChanged }: Resources) {
  const { t } = useLang();
  const [editing, setEditing] = useState<AssignmentResponse | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaults, setCreateDefaults] = useState<{ scheduleId?: string; fleetId?: string }>({});
  const [pending, setPending] = useState<PendingAction | null>(null);

  const isPublished = (a: AssignmentResponse) =>
    isPublishedStatus(schedules.find((s) => s.id === a.scheduleId)?.status);

  const copy: Record<PendingAction["kind"], { title: string; description: string; confirm: string }> = {
    cancel: {
      title: t("Annuler le poste"),
      description: t("Le poste est conservé dans l'historique avec son motif ; ses trajets planifiés n'y sont plus rattachés."),
      confirm: t("Annuler le poste"),
    },
    delete: {
      title: t("Supprimer le poste"),
      description: t("Le poste disparaît du planning. Préférez l'annulation pour garder une trace."),
      confirm: t("Supprimer"),
    },
    noshow: {
      title: t("Chauffeur absent"),
      description: t("Le chauffeur ne s'est pas présenté à ce poste."),
      confirm: t("Marquer absent"),
    },
  };

  async function runPending(reason: string | undefined) {
    if (!pending) return;
    const { kind, assignment } = pending;
    if (kind === "delete") await deleteAssignment(assignment.id, reason);
    else await updateAssignmentStatus(assignment.id, kind === "cancel" ? "CANCELLED" : "NO_SHOW", reason);
    onChanged();
  }

  const dialogs = (
    <>
      <ShiftDialog
        open={createOpen || !!editing}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        assignment={editing}
        defaultScheduleId={createDefaults.scheduleId}
        defaultFleetId={createDefaults.fleetId}
        schedules={schedules}
        fleets={fleets}
        vehicles={vehicles}
        drivers={drivers}
        onSaved={onChanged}
      />
      {pending && (
        <ReasonDialog
          open={!!pending}
          onOpenChange={(open) => !open && setPending(null)}
          title={copy[pending.kind].title}
          description={`${formatDateTime(pending.assignment.startDatetime)} → ${formatDateTime(pending.assignment.endDatetime)}. ${copy[pending.kind].description}`}
          reasonRequired={pending.kind !== "noshow" && isPublished(pending.assignment)}
          confirmLabel={copy[pending.kind].confirm}
          destructive={pending.kind !== "noshow"}
          onConfirm={runPending}
        />
      )}
    </>
  );

  return {
    dialogs,
    isPublished,
    openCreate: (defaults: { scheduleId?: string; fleetId?: string } = {}) => {
      setEditing(null);
      setCreateDefaults(defaults);
      setCreateOpen(true);
    },
    openEdit: (a: AssignmentResponse) => setEditing(a),
    openCancel: (a: AssignmentResponse) => setPending({ kind: "cancel", assignment: a }),
    openDelete: (a: AssignmentResponse) => setPending({ kind: "delete", assignment: a }),
    openNoShow: (a: AssignmentResponse) => setPending({ kind: "noshow", assignment: a }),
  };
}

/** Accusé de réception du chauffeur, utile seulement une fois le planning publié. */
export function ShiftAckBadge({ assignment, published }: { assignment: AssignmentResponse; published: boolean }) {
  const { t } = useLang();
  if (!published || (assignment.status !== "PENDING" && assignment.status !== "IN_PROGRESS")) return null;
  return assignment.acknowledgedAt ? (
    <Badge variant="success" className="gap-1" title={`${t("Lu le")} ${formatDateTime(assignment.acknowledgedAt)}`}>
      <CheckCheck className="h-3 w-3" /> {t("Lu")}
    </Badge>
  ) : (
    <Badge variant="warning" className="gap-1" title={t("Le chauffeur n'a pas encore accusé réception")}>
      <Clock className="h-3 w-3" /> {t("Non lu")}
    </Badge>
  );
}

/** Traces métier d'un poste : changement après publication, dépassement accepté, annulation. */
export function ShiftTrace({ assignment }: { assignment: AssignmentResponse }) {
  const { t } = useLang();
  const lines = [
    assignment.changeReason && `${t("Modifié")}${assignment.changedAt ? ` ${formatDateTime(assignment.changedAt)}` : ""} : ${assignment.changeReason}`,
    assignment.workRuleOverride && `${t("Dépassement accepté")} : ${assignment.workRuleOverride}`,
    assignment.cancelReason && `${t("Motif d'annulation")} : ${assignment.cancelReason}`,
  ].filter(Boolean) as string[];
  if (lines.length === 0) return null;
  return (
    <div className="mt-1 space-y-0.5">
      {lines.map((line) => (
        <p key={line} className="max-w-xs truncate text-xs text-muted-foreground" title={line}>{line}</p>
      ))}
    </div>
  );
}
