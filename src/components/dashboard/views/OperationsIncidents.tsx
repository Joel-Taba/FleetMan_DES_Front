"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Camera, ChevronRight, HelpCircle, Lock, MapPin, MessageSquare, Plus } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createIncidentOfflineAware } from "@/lib/offline/mutations/operations-mutations";
import { IncidentDeclareForm, type IncidentFormValues } from "../IncidentDeclareForm";
import {
  useManagerDrivers,
  useManagerIncidents,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { IncidentSyncBadge } from "@/components/offline/EntitySyncBadges";
import { useApiQuery } from "@/hooks/use-api-query";
import { useAuth } from "@/context/AuthProvider";
import { fetchManagerProfile } from "@/lib/api/manager";
import { driverLabel, formatDateTime } from "@/lib/api/mappers/manager";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { INCIDENT_STATUS_LABEL, incidentCoords, sortIncidents } from "@/lib/incidents";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";
import { FleetTag } from "../FleetTag";

const severityVariant: Record<string, "muted" | "warning" | "destructive"> = {
  LOW: "muted",
  MEDIUM: "warning",
  HIGH: "warning",
  CRITICAL: "destructive",
};

export function OperationsIncidents() {
  const { t } = useLang();
  const { user } = useAuth();
  const { data: incidents, loading, error, refetch } = useManagerIncidents();
  const { data: vehicles } = useManagerVehicles();
  const { data: drivers } = useManagerDrivers();
  const { fleetId: scopeFleet } = useFleetScope();
  const { data: manager } = useApiQuery(fetchManagerProfile, []);

  const reporters = useMemo(() => {
    const list: string[] = [];
    if (manager) list.push(`${manager.firstName} ${manager.lastName}`.trim());
    if (user) list.push(`${user.firstName} ${user.lastName}`.trim());
    (drivers ?? []).forEach((d) => list.push(driverLabel(d)));
    return [...new Set(list.filter(Boolean))];
  }, [manager, user, drivers]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [reportedBy, setReportedBy] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function handleCreate(values: IncidentFormValues) {
    if (!vehicleId) {
      setFormError(t("Sélectionner un véhicule"));
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await createIncidentOfflineAware({ ...values, vehicleId, driverId: driverId || undefined, reportedBy });
      setDialogOpen(false);
      setVehicleId("");
      setDriverId("");
      setReportedBy("");
      refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setSubmitting(false);
    }
  }

  // Les plus récemment déclarés en tête (une déclaration du chauffeur apparaît en haut de la liste).
  const vehicleFleet = new Map((vehicles ?? []).map((v) => [v.id, v.fleetId] as const));
  const rows = sortIncidents(
    (incidents ?? []).filter((i) => (showAll || i.isOpen) && (!scopeFleet || (i.fleetId ?? vehicleFleet.get(i.vehicleId)) === scopeFleet))
  );

  function pickVehicle(id: string) {
    setVehicleId(id);
    // Chauffeur concerné par défaut : celui qui conduit ou à qui le véhicule est confié.
    const v = (vehicles ?? []).find((x) => x.id === id);
    const regular = (drivers ?? []).find((d) => d.assignedVehicleId === id);
    setDriverId(v?.currentDriverId ?? regular?.userId ?? "");
  }

  return (
    <div>
      <PageHeader title={t("Incidents")} description={t("Registre des incidents terrain.")}>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4" /> {t("Déclarer un incident")}</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] sm:max-w-2xl overflow-y-auto">
            <DialogHeader><DialogTitle>{t("Déclarer un incident")}</DialogTitle></DialogHeader>
            <IncidentDeclareForm onSubmit={(v) => void handleCreate(v)} submitting={submitting} error={formError} submitLabel={t("Déclarer")} showEstimate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inc-vehicle">{t("Véhicule *")}</Label>
                  <select id="inc-vehicle" required className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={vehicleId} onChange={(e) => pickVehicle(e.target.value)}>
                    <option value="">{t("Sélectionner un véhicule")}</option>
                    {(vehicles ?? []).filter((v) => v.status !== "RETIRED").map((v) => (
                      <option key={v.id} value={v.id}>{v.licensePlate} · {v.brand} {v.model}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inc-driver">{t("Chauffeur concerné")}</Label>
                  <select id="inc-driver" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                    <option value="">{t("Aucun (ou celui du trajet en cours)")}</option>
                    {/* Seuls les chauffeurs de la flotte du véhicule : chaque flotte garde son personnel. */}
                    {(drivers ?? [])
                      .filter((d) => !vehicleId || d.fleetId === (vehicles ?? []).find((v) => v.id === vehicleId)?.fleetId)
                      .map((d) => <option key={d.userId} value={d.userId}>{driverLabel(d)}</option>)}
                  </select>
                  <p className="text-xs text-muted-foreground">{t("Il est notifié et suit le dossier depuis son application.")}</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inc-reporter">{t("Signalé par")}</Label>
                  <Input id="inc-reporter" list="incident-reporters" value={reportedBy} onChange={(e) => setReportedBy(e.target.value)} placeholder={t("Nom du déclarant")} />
                  <datalist id="incident-reporters">
                    {reporters.map((name) => <option key={name} value={name} />)}
                  </datalist>
                </div>
              </div>
            </IncidentDeclareForm>
          </DialogContent>
        </Dialog>
      </PageHeader>
      <FleetScopeNotice />

      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
        {t("Afficher aussi les dossiers résolus, clôturés et annulés")}
      </label>

      <DataGate loading={loading} error={error} empty={rows.length === 0} emptyMessage={t("Aucun incident déclaré.")}>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left align-middle">Date</th>
                <th className="px-4 py-3 text-left align-middle">{t("Véhicule")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Chauffeur")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Type")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Sévérité")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Lieu et pièces")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Statut")}</th>
                <th className="px-4 py-3 text-right align-middle">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((inc) => (
                <tr key={inc.id} className={cn("border-t", inc.isCritical && inc.isOpen && "bg-destructive/5")}>
                  <td className="px-4 py-3 align-middle whitespace-nowrap">{formatDateTime(inc.incidentDateTime)}</td>
                  <td className="px-4 py-3 align-middle">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <LicensePlate plate={inc.vehicleRegistration ?? "-"} />
                      <FleetTag fleetId={inc.fleetId ?? vehicleFleet.get(inc.vehicleId)} />
                      {inc.vehicleImmobilized ? <Lock className="h-3.5 w-3.5 text-destructive" aria-label={t("Véhicule immobilisé")} /> : null}
                    </span>
                    {inc.vehicleDrivable === false ? <span className="mt-1 block text-xs font-medium text-destructive">{t("Non roulant")}</span> : null}
                    {inc.tripInterrupted ? <span className="mt-1 block text-xs text-warning">{t("Mission interrompue")}{inc.tripCode ? ` · ${inc.tripCode}` : ""}</span> : null}
                  </td>
                  <td className="px-4 py-3 align-middle">{inc.driverFullName ?? "-"}</td>
                  <td className="px-4 py-3 align-middle"><Badge variant="outline">{codeLabel(inc.type)}</Badge></td>
                  <td className="px-4 py-3 align-middle"><Badge variant={severityVariant[inc.severity] ?? "muted"}>{codeLabel(inc.severity)}</Badge></td>
                  <td className="max-w-xs px-4 py-3 align-middle">
                    <span className="block truncate">{inc.description ?? "-"}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {inc.locationLabel || incidentCoords(inc) ? (
                        <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" aria-hidden="true" />{inc.locationLabel ?? incidentCoords(inc)}</span>
                      ) : null}
                      {inc.photoCount ? <span className="inline-flex items-center gap-0.5"><Camera className="h-3 w-3" aria-hidden="true" />{inc.photoCount}</span> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <Badge variant={inc.status === "REPORTED" ? "warning" : undefined}>{t(INCIDENT_STATUS_LABEL[inc.status] ?? inc.status)}</Badge>
                      {inc.isOpen && inc.infoRequestPending ? <HelpCircle className="h-4 w-4 text-warning" aria-label={t("En attente de la réponse du chauffeur")} /> : null}
                      {inc.isOpen && (inc.lastEventType === "INFO_PROVIDED" || inc.lastEventType === "DRIVER_COMMENT") ? (
                        <MessageSquare className="h-4 w-4 text-primary" aria-label={t("Message du chauffeur")} />
                      ) : null}
                    </span>
                    <IncidentSyncBadge entityId={inc.id} />
                  </td>
                  <td className="px-4 py-3 align-middle text-right">
                    <Button size="sm" variant="ghost" className="gap-1" asChild>
                      <Link href={`/dashboard/manager/operations/incidents/${inc.id}`}>
                        {t("Ouvrir le dossier")} <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataGate>
    </div>
  );
}
