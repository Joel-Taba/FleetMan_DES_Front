"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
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
      await createIncidentOfflineAware({ ...values, vehicleId, reportedBy });
      setDialogOpen(false);
      setVehicleId("");
      setReportedBy("");
      refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setSubmitting(false);
    }
  }

  const rows = (incidents ?? []).filter((i) => showAll || i.isOpen);

  return (
    <div>
      <PageHeader title={t("Incidents")} description={t("Registre des incidents terrain.")}>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4" /> {t("Déclarer un incident")}</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            <DialogHeader><DialogTitle>{t("Déclarer un incident")}</DialogTitle></DialogHeader>
            <IncidentDeclareForm onSubmit={(v) => void handleCreate(v)} submitting={submitting} error={formError} submitLabel={t("Déclarer")} showEstimate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inc-vehicle">{t("Véhicule *")}</Label>
                  <select id="inc-vehicle" required className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                    <option value="">{t("Sélectionner un véhicule")}</option>
                    {(vehicles ?? []).filter((v) => v.status !== "RETIRED").map((v) => (
                      <option key={v.id} value={v.id}>{v.licensePlate} — {v.brand} {v.model}</option>
                    ))}
                  </select>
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
                <th className="px-4 py-3 text-left align-middle">{t("Description")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Statut")}</th>
                <th className="px-4 py-3 text-right align-middle">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((inc) => (
                <tr key={inc.id} className={cn("border-t", inc.isCritical && "bg-destructive/5")}>
                  <td className="px-4 py-3 align-middle whitespace-nowrap">{formatDateTime(inc.incidentDateTime)}</td>
                  <td className="px-4 py-3 align-middle"><LicensePlate plate={inc.vehicleRegistration ?? "—"} /></td>
                  <td className="px-4 py-3 align-middle">{inc.driverFullName ?? "—"}</td>
                  <td className="px-4 py-3 align-middle"><Badge variant="outline">{codeLabel(inc.type)}</Badge></td>
                  <td className="px-4 py-3 align-middle"><Badge variant={severityVariant[inc.severity] ?? "muted"}>{codeLabel(inc.severity)}</Badge></td>
                  <td className="max-w-xs truncate px-4 py-3 align-middle">{inc.description ?? "—"}</td>
                  <td className="px-4 py-3 align-middle"><Badge>{codeLabel(inc.status)}</Badge><IncidentSyncBadge entityId={inc.id} /></td>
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
