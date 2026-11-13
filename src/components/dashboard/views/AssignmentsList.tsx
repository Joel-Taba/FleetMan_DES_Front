"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Plus, Pencil, Trash2, UserX, XCircle } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { isOfflineModeEnabled } from "@/lib/offline/api-client";
import {
  useManagerAssignments,
  useManagerDrivers,
  useManagerFleets,
  useManagerSchedules,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { AssignmentSyncBadge } from "@/components/offline/EntitySyncBadges";
import { readBrowserOnline } from "@/lib/offline/network/online";
import { fetchAssignmentConflicts } from "@/lib/api/manager";
import { useApiQuery } from "@/hooks/use-api-query";
import { formatDateTime, vehiclePlateById, driverLabel } from "@/lib/api/mappers/manager";
import { ShiftAckBadge, ShiftTrace, useShiftActions } from "../planning/useShiftActions";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";
import { FleetTag } from "../FleetTag";

export function AssignmentsList() {
  const { t } = useLang();
  const [conflictsOnly, setConflictsOnly] = useState(false);

  const { data: assignments, loading, error, refetch } = useManagerAssignments();
  const { fleetId: scopeFleet } = useFleetScope();
  const offlineConflictsDisabled = isOfflineModeEnabled() && !readBrowserOnline();
  const { data: conflictsPage } = useApiQuery(
    () =>
      offlineConflictsDisabled
        ? Promise.resolve({
            content: [],
            page: 0,
            size: 0,
            totalElements: 0,
            totalPages: 0,
            first: true,
            last: true,
            empty: true,
          })
        : fetchAssignmentConflicts(0, 100),
    [offlineConflictsDisabled]
  );
  const { data: vehicles } = useManagerVehicles();
  const { data: drivers } = useManagerDrivers();
  const { data: fleets } = useManagerFleets();
  const { data: schedules } = useManagerSchedules();

  const actions = useShiftActions({
    schedules: schedules ?? [],
    fleets: fleets ?? [],
    vehicles: vehicles ?? [],
    drivers: drivers ?? [],
    onChanged: () => void refetch(),
  });

  const conflictIds = useMemo(
    () => new Set((conflictsPage?.content ?? []).map((a) => a.id)),
    [conflictsPage]
  );

  // Le cache hors ligne ne garde pas l'ordre du serveur : plus récents d'abord, comme l'API.
  const assignmentsList = (assignments ?? [])
    .filter((a) => !scopeFleet || a.fleetId === scopeFleet)
    .sort((a, b) => (b.startDatetime ?? "").localeCompare(a.startDatetime ?? ""));
  const conflicts = assignmentsList.filter((a) => conflictIds.has(a.id));
  const rows = conflictsOnly ? conflicts : assignmentsList;

  const driverName = (driverId: string) => {
    const d = (drivers ?? []).find((x) => x.userId === driverId);
    return d ? driverLabel(d) : driverId.slice(0, 8);
  };

  const scheduleTitle = (scheduleId: string) => (schedules ?? []).find((x) => x.id === scheduleId)?.title;

  return (
    <div>
      {conflicts.length > 0 && (
        <div className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4">
          <p className="flex items-center gap-2 font-semibold text-destructive">
            <AlertTriangle className="h-5 w-5" />
            {conflicts.length} {t("conflit(s) d'affectation détecté(s)")}
          </p>
        </div>
      )}

      <PageHeader title={t("Affectations")} description={t("Planning véhicule-conducteur avec détection de conflits.")}>
        <Button onClick={() => actions.openCreate()}>
          <Plus className="h-4 w-4" /> {t("Nouveau poste")}
        </Button>
      </PageHeader>
      <FleetScopeNotice />

      <div className="mb-4 flex items-center gap-2">
        <Checkbox id="conflicts" checked={conflictsOnly} onCheckedChange={(c) => setConflictsOnly(c === true)} />
        <Label htmlFor="conflicts">{t("Afficher uniquement les conflits")}</Label>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        {t("Un poste réserve un chauffeur et un véhicule sur un créneau. Il démarre au premier départ d'un trajet et se termine automatiquement à son heure de fin ; ses km sont ceux de ses trajets.")}
      </p>

      <DataGate loading={loading} error={error} empty={rows.length === 0}>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left align-middle">{t("Début")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Fin")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Véhicule")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Conducteur")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Planning")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Statut")}</th>
                <th className="px-4 py-3 text-right align-middle">{t("Trajets")}</th>
                <th className="px-4 py-3 text-right align-middle">{t("Km")}</th>
                <th className="px-4 py-3 text-center align-middle">{t("Conflit")}</th>
                <th className="px-4 py-3 text-right align-middle">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="px-4 py-3 align-middle whitespace-nowrap">{formatDateTime(a.startDatetime)}</td>
                  <td className="px-4 py-3 align-middle whitespace-nowrap">{formatDateTime(a.endDatetime)}</td>
                  <td className="px-4 py-3 align-middle">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <LicensePlate plate={vehiclePlateById(vehicles ?? [], a.vehicleId) ?? "-"} />
                      <FleetTag fleetId={a.fleetId} />
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle font-medium">
                    {driverName(a.driverId)}
                    <AssignmentSyncBadge entityId={a.id} />
                  </td>
                  <td className="px-4 py-3 align-middle text-muted-foreground">{scheduleTitle(a.scheduleId) ?? t("Hors planning")}</td>
                  <td className="px-4 py-3 align-middle">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">{codeLabel(a.status)}</Badge>
                      <ShiftAckBadge assignment={a} published={actions.isPublished(a)} />
                    </div>
                    <ShiftTrace assignment={a} />
                  </td>
                  <td className="px-4 py-3 align-middle text-right">{a.tripCount ?? 0}</td>
                  <td className="px-4 py-3 align-middle text-right">{a.actualKm != null ? `${a.actualKm} km` : "-"}</td>
                  <td className="px-4 py-3 align-middle text-center">
                    {conflictIds.has(a.id) ? <Badge variant="destructive">{t("Oui")}</Badge> : <span className="text-muted-foreground">-</span>}
                  </td>
                  <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                    {a.status === "PENDING" && (
                      <Button size="sm" variant="ghost" title={t("Modifier le poste")} onClick={() => actions.openEdit(a)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    {a.status === "PENDING" && (
                      <Button size="sm" variant="ghost" title={t("Chauffeur absent")} onClick={() => actions.openNoShow(a)}>
                        <UserX className="h-4 w-4" />
                      </Button>
                    )}
                    {(a.status === "PENDING" || a.status === "IN_PROGRESS") && (
                      <Button size="sm" variant="ghost" title={t("Annuler le poste")} onClick={() => actions.openCancel(a)}>
                        <XCircle className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                    {(a.status === "PENDING" || a.status === "CANCELLED" || a.status === "NO_SHOW") && (
                      <Button size="sm" variant="ghost" title={t("Supprimer le poste")} onClick={() => actions.openDelete(a)}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataGate>

      {actions.dialogs}
    </div>
  );
}
