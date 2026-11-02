"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Label } from "@/components/ui/label";
import { createMaintenanceOfflineAware } from "@/lib/offline/mutations/operations-mutations";
import { useManagerMaintenances, useManagerVehicles } from "@/lib/offline/hooks/useManagerResources";
import { useLang } from "@/lib/i18n";
import { parseDecimalInput, validateDecimalInput } from "@/lib/numeric-input";
import { appLocale } from "@/lib/i18n-messages";

export function OperationsMaintenances() {
  const { t } = useLang();
  const { data: maintenances, loading, error, refetch } = useManagerMaintenances();
  const { data: vehicles } = useManagerVehicles();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ subject: "", cost: "", vehicleId: "", locationName: "" });

  const [formError, setFormError] = useState<string | null>(null);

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
    setFormError(null);
    setSubmitting(true);
    try {
      await createMaintenanceOfflineAware({
        subject: form.subject,
        cost: form.cost.trim() ? parseDecimalInput(form.cost) ?? undefined : undefined,
        vehicleId: form.vehicleId,
        locationName: form.locationName || undefined,
      });
      setDialogOpen(false);
      setForm({ subject: "", cost: "", vehicleId: "", locationName: "" });
      refetch();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader title={t("Maintenances")} description={t("Registre des opérations de maintenance.")}>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4" /> {t("Déclarer une maintenance")}</Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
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
                    <option key={v.id} value={v.id}>{v.licensePlate} — {v.brand} {v.model}</option>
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
                <Label>{t("Coût (FCFA)")}</Label>
                <NumericInput
                  mode="decimal"
                  placeholder={t("Ex: 45000")}
                  value={form.cost}
                  onValueChange={(v) => setForm((f) => ({ ...f, cost: v }))}
                />
              </div>
              {formError && <p className="text-sm text-destructive">{formError}</p>}
              <div className="space-y-2">
                <Label>{t("Lieu")}</Label>
                <Input
                  placeholder={t("Ex: Garage Central Yaoundé")}
                  value={form.locationName}
                  onChange={(e) => setForm((f) => ({ ...f, locationName: e.target.value }))}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>{t("Annuler")}</Button>
                <Button type="submit" disabled={submitting}>{submitting ? t("Envoi…") : t("Enregistrer")}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <DataGate loading={loading} error={error} empty={(maintenances ?? []).length === 0} emptyMessage={t("Aucune maintenance enregistrée.")}>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left align-middle">Date</th>
                <th className="px-4 py-3 text-left align-middle">{t("Véhicule")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Objet")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Rapport")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Coût")}</th>
                <th className="px-4 py-3 text-left align-middle">{t("Chauffeur")}</th>
              </tr>
            </thead>
            <tbody>
              {(maintenances ?? []).map((m) => (
                <tr key={m.id} className="border-t">
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    {m.dateTime ? new Date(m.dateTime).toLocaleString(appLocale()) : "—"}
                  </td>
                  <td className="px-4 py-3 align-middle"><LicensePlate plate={m.vehicleRegistration ?? "—"} /></td>
                  <td className="px-4 py-3 align-middle font-medium">{m.subject}</td>
                  <td className="max-w-xs truncate px-4 py-3 align-middle text-muted-foreground">{m.report ?? "—"}</td>
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    {m.cost != null ? `${Number(m.cost).toLocaleString()} XAF` : "—"}
                  </td>
                  <td className="px-4 py-3 align-middle">{m.driverFullName ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataGate>
    </div>
  );
}
