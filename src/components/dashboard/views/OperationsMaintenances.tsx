"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, MapPin, Play, Plus, XCircle } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createMaintenanceOfflineAware } from "@/lib/offline/mutations/operations-mutations";
import { useManagerMaintenances, useManagerVehicles } from "@/lib/offline/hooks/useManagerResources";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { parseDecimalInput, validateDecimalInput } from "@/lib/numeric-input";
import { appLocale } from "@/lib/i18n-messages";
import {
  MAINTENANCE_STATUS_LABEL,
  maintenanceActions,
  transitionMaintenance,
  type MaintenanceAction,
  type MaintenanceDetail,
} from "@/lib/operations/api";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";
import { FleetTag } from "../FleetTag";

const STATUS_VARIANT: Record<string, "default" | "success" | "warning" | "destructive" | "muted"> = {
  REQUESTED: "warning",
  PLANNED: "default",
  IN_PROGRESS: "default",
  COMPLETED: "success",
  CANCELLED: "muted",
};

const FILTERS = ["OPEN", "REQUESTED", "ALL"] as const;

function fmt(value?: string | null) {
  return value ? new Date(value).toLocaleString(appLocale()) : "-";
}

/** Valeur d'un champ datetime-local (heure locale) pour une date ISO. */
function toLocalInput(value?: string | null) {
  const d = value ? new Date(value) : new Date(Date.now() + 24 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OperationsMaintenances() {
  const { t } = useLang();
  const { data: maintenances, loading, error, refetch } = useManagerMaintenances();
  const { data: vehicles } = useManagerVehicles();
  const { fleetId: scopeFleet } = useFleetScope();
  const list = useMemo(() => {
    const fleetOf = new Map((vehicles ?? []).map((v) => [v.id, v.fleetId] as const));
    return ((maintenances ?? []) as MaintenanceDetail[]).filter((m) => !scopeFleet || (m.fleetId ?? fleetOf.get(m.vehicleId)) === scopeFleet);
  }, [maintenances, vehicles, scopeFleet]);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("OPEN");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ subject: "", cost: "", vehicleId: "", locationName: "", status: "COMPLETED", plannedAt: "" });
  const [formError, setFormError] = useState<string | null>(null);

  // Action en cours sur une maintenance (planifier, démarrer, terminer, annuler)
  const [acting, setActing] = useState<{ item: MaintenanceDetail; action: MaintenanceAction } | null>(null);
  const [actionForm, setActionForm] = useState({ plannedAt: "", garage: "", cost: "", report: "", reason: "" });
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const counts = useMemo(() => {
    const open = list.filter((m) => ["REQUESTED", "PLANNED", "IN_PROGRESS"].includes(m.status ?? ""));
    return { open: open.length, requested: list.filter((m) => m.status === "REQUESTED").length };
  }, [list]);

  const shown = useMemo(() => {
    if (filter === "ALL") return list;
    if (filter === "REQUESTED") return list.filter((m) => m.status === "REQUESTED");
    return list.filter((m) => ["REQUESTED", "PLANNED", "IN_PROGRESS"].includes(m.status ?? ""));
  }, [filter, list]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.vehicleId || !form.subject) return;
    if (form.cost.trim()) {
      const costErr = validateDecimalInput(form.cost, { min: 0, label: t("Coût") });
      if (costErr) {
        setFormError(costErr);
        return;
      }
    }
    if (form.status === "PLANNED" && !form.plannedAt) {
      setFormError(t("Indiquez la date prévue de l'intervention."));
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await createMaintenanceOfflineAware({
        subject: form.subject,
        cost: form.cost.trim() ? parseDecimalInput(form.cost) ?? undefined : undefined,
        vehicleId: form.vehicleId,
        locationName: form.locationName || undefined,
        status: form.status,
        plannedAt: form.status === "PLANNED" && form.plannedAt ? `${form.plannedAt}:00` : undefined,
      });
      setDialogOpen(false);
      setForm({ subject: "", cost: "", vehicleId: "", locationName: "", status: "COMPLETED", plannedAt: "" });
      refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("Échec de l'envoi."));
    } finally {
      setSubmitting(false);
    }
  }

  function startAction(item: MaintenanceDetail, action: MaintenanceAction) {
    setActionError(null);
    setActionForm({
      plannedAt: toLocalInput(item.plannedAt),
      garage: item.garage ?? "",
      cost: item.cost != null ? String(item.cost) : "",
      report: item.report ?? "",
      reason: "",
    });
    if (action === "START") {
      void runAction(item, action, {});
      return;
    }
    setActing({ item, action });
  }

  async function runAction(item: MaintenanceDetail, action: MaintenanceAction, extra: Record<string, unknown>) {
    setActionBusy(true);
    setActionError(null);
    try {
      await transitionMaintenance(item.id, { action, ...extra });
      setActing(null);
      refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : t("Opération impossible.");
      if (acting) setActionError(message);
      else window.alert(message);
    } finally {
      setActionBusy(false);
    }
  }

  function submitAction(e: React.FormEvent) {
    e.preventDefault();
    if (!acting) return;
    const { item, action } = acting;
    if (action === "PLAN") {
      if (!actionForm.plannedAt) return setActionError(t("Indiquez la date prévue de l'intervention."));
      void runAction(item, action, { plannedAt: `${actionForm.plannedAt}:00`, garage: actionForm.garage || undefined });
    } else if (action === "COMPLETE") {
      if (actionForm.cost.trim()) {
        const costErr = validateDecimalInput(actionForm.cost, { min: 0, label: t("Coût") });
        if (costErr) return setActionError(costErr);
      }
      void runAction(item, action, {
        cost: actionForm.cost.trim() ? parseDecimalInput(actionForm.cost) ?? undefined : undefined,
        report: actionForm.report || undefined,
      });
    } else if (action === "CANCEL") {
      if (!actionForm.reason.trim()) return setActionError(t("Indiquez le motif de l'annulation."));
      void runAction(item, action, { reason: actionForm.reason.trim() });
    }
  }

  const actionTitle: Record<MaintenanceAction, string> = {
    PLAN: "Planifier l'intervention",
    START: "Démarrer",
    COMPLETE: "Terminer l'intervention",
    CANCEL: "Annuler la maintenance",
  };

  return (
    <div>
      <PageHeader title={t("Maintenances")} description={t("Demandes des chauffeurs et registre des interventions.")}>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4" /> {t("Déclarer une maintenance")}</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle>{t("Déclarer une maintenance")}</DialogTitle></DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label>{t("Véhicule *")}</Label>
                <select
                  required
                  className="h-10 w-full rounded-lg border px-3 text-sm"
                  value={form.vehicleId}
                  onChange={(e) => setForm((f) => ({ ...f, vehicleId: e.target.value }))}
                >
                  <option value="">{t("Sélectionner un véhicule")}</option>
                  {(vehicles ?? []).filter((v) => v.status !== "RETIRED").map((v) => (
                    <option key={v.id} value={v.id}>{v.licensePlate} · {v.brand} {v.model}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("Objet / Titre *")}</Label>
                <Input
                  required
                  placeholder={t("Ex: Vidange moteur")}
                  value={form.subject}
                  onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("Statut")}</Label>
                <select
                  className="h-10 w-full rounded-lg border px-3 text-sm"
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="COMPLETED">{t("Intervention terminée")}</option>
                  <option value="PLANNED">{t("Planifiée")}</option>
                  <option value="IN_PROGRESS">{t("Véhicule à l'atelier")}</option>
                </select>
              </div>
              {form.status === "PLANNED" && (
                <div className="space-y-2">
                  <Label>{t("Date prévue *")}</Label>
                  <Input
                    type="datetime-local"
                    value={form.plannedAt}
                    onChange={(e) => setForm((f) => ({ ...f, plannedAt: e.target.value }))}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label>{t("Coût (FCFA)")}</Label>
                <NumericInput
                  mode="decimal"
                  placeholder={t("Ex: 45000")}
                  value={form.cost}
                  onValueChange={(v) => setForm((f) => ({ ...f, cost: v }))}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("Lieu")}</Label>
                <Input
                  placeholder={t("Ex: Garage Central Yaoundé")}
                  value={form.locationName}
                  onChange={(e) => setForm((f) => ({ ...f, locationName: e.target.value }))}
                />
              </div>
              {formError && <p className="text-sm text-destructive">{formError}</p>}
              <p className="text-xs text-muted-foreground">{t("Les chauffeurs du véhicule sont notifiés.")}</p>
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>{t("Annuler")}</Button>
                <Button type="submit" disabled={submitting}>{submitting ? t("Envoi…") : t("Enregistrer")}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>
      <FleetScopeNotice />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={
              (filter === key ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:bg-muted/80") +
              " rounded-full px-3 py-1.5 text-sm font-medium transition"
            }
          >
            {key === "OPEN"
              ? `${t("En cours de traitement")} (${counts.open})`
              : key === "REQUESTED"
                ? `${t("Demandes à traiter")} (${counts.requested})`
                : t("Toutes")}
          </button>
        ))}
      </div>

      <DataGate loading={loading} error={error} empty={shown.length === 0} emptyMessage={t("Aucune maintenance enregistrée.")}>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left align-middle">{t("Date")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Véhicule")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Objet")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Chauffeur")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Statut")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Planning")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Coût")}</th>
                <th className="px-4 py-3 text-right align-middle">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => {
                const status = m.status ?? "COMPLETED";
                const actions = maintenanceActions(status);
                const lat = m.location?.latitude;
                const lng = m.location?.longitude;
                return (
                  <tr key={m.id} className="border-t align-top">
                    <td className="whitespace-nowrap px-4 py-3">{fmt(m.dateTime)}</td>
                    <td className="px-4 py-3"><span className="flex flex-wrap items-center gap-1.5"><LicensePlate plate={m.vehicleRegistration ?? "-"} /><FleetTag fleetId={m.fleetId ?? (vehicles ?? []).find((v) => v.id === m.vehicleId)?.fleetId} /></span></td>
                    <td className="max-w-xs px-4 py-3">
                      <div className="font-medium">{codeLabel(m.subject)}</div>
                      {(m.maintenanceType || m.urgent) && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {m.maintenanceType && <Badge variant="outline">{codeLabel(m.maintenanceType)}</Badge>}
                          {m.urgent && <Badge variant="destructive">{t("Urgent")}</Badge>}
                        </div>
                      )}
                      {m.report && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.report}</p>}
                      {lat != null && lng != null && (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <MapPin className="h-3 w-3" /> {t("Position")}
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div>{m.driverFullName ?? "-"}</div>
                      {m.requestedBy && <span className="text-xs text-muted-foreground">{t("Demande du chauffeur")}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={STATUS_VARIANT[status] ?? "muted"}>{t(MAINTENANCE_STATUS_LABEL[status] ?? status)}</Badge>
                      {status === "CANCELLED" && m.cancelReason && (
                        <p className="mt-1 text-xs text-muted-foreground">{m.cancelReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {m.plannedAt && <div>{t("Prévue le")} {fmt(m.plannedAt)}</div>}
                      {m.garage && <div>{m.garage}</div>}
                      {m.startedAt && <div>{t("Début")} : {fmt(m.startedAt)}</div>}
                      {m.completedAt && status === "COMPLETED" && <div>{t("Terminée le")} {fmt(m.completedAt)}</div>}
                      {!m.plannedAt && !m.garage && !m.startedAt && !(m.completedAt && status === "COMPLETED") && "-"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {m.cost != null ? `${Number(m.cost).toLocaleString()} XAF` : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        {actions.includes("PLAN") && (
                          <Button size="sm" variant="secondary" onClick={() => startAction(m, "PLAN")} disabled={actionBusy}>
                            <CalendarClock className="h-3.5 w-3.5" /> {status === "PLANNED" ? t("Replanifier") : t("Planifier")}
                          </Button>
                        )}
                        {actions.includes("START") && (
                          <Button size="sm" variant="secondary" onClick={() => startAction(m, "START")} disabled={actionBusy}>
                            <Play className="h-3.5 w-3.5" /> {t("Démarrer")}
                          </Button>
                        )}
                        {actions.includes("COMPLETE") && (
                          <Button size="sm" onClick={() => startAction(m, "COMPLETE")} disabled={actionBusy}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> {t("Terminer")}
                          </Button>
                        )}
                        {actions.includes("CANCEL") && (
                          <Button size="sm" variant="ghost" onClick={() => startAction(m, "CANCEL")} disabled={actionBusy}>
                            <XCircle className="h-3.5 w-3.5" /> {t("Annuler")}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DataGate>

      <Dialog open={acting != null} onOpenChange={(open) => !open && setActing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{acting ? t(actionTitle[acting.action]) : ""}</DialogTitle>
          </DialogHeader>
          {acting && (
            <form onSubmit={submitAction} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {codeLabel(acting.item.subject)} · {acting.item.vehicleRegistration ?? ""}
              </p>
              {acting.action === "PLAN" && (
                <>
                  <div className="space-y-2">
                    <Label>{t("Date prévue *")}</Label>
                    <Input
                      type="datetime-local"
                      value={actionForm.plannedAt}
                      onChange={(e) => setActionForm((f) => ({ ...f, plannedAt: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Garage")}</Label>
                    <Input
                      placeholder={t("Ex: Garage Central Yaoundé")}
                      value={actionForm.garage}
                      onChange={(e) => setActionForm((f) => ({ ...f, garage: e.target.value }))}
                    />
                  </div>
                </>
              )}
              {acting.action === "COMPLETE" && (
                <>
                  <div className="space-y-2">
                    <Label>{t("Coût (FCFA)")}</Label>
                    <NumericInput
                      mode="decimal"
                      value={actionForm.cost}
                      onValueChange={(v) => setActionForm((f) => ({ ...f, cost: v }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Rapport")}</Label>
                    <Textarea
                      rows={3}
                      value={actionForm.report}
                      onChange={(e) => setActionForm((f) => ({ ...f, report: e.target.value }))}
                    />
                  </div>
                </>
              )}
              {acting.action === "CANCEL" && (
                <div className="space-y-2">
                  <Label>{t("Motif *")}</Label>
                  <Textarea
                    rows={3}
                    value={actionForm.reason}
                    onChange={(e) => setActionForm((f) => ({ ...f, reason: e.target.value }))}
                  />
                </div>
              )}
              {actionError && <p className="text-sm text-destructive">{actionError}</p>}
              <p className="text-xs text-muted-foreground">{t("Le chauffeur est notifié.")}</p>
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setActing(null)}>{t("Fermer")}</Button>
                <Button type="submit" disabled={actionBusy}>{actionBusy ? t("Envoi…") : t("Confirmer")}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
