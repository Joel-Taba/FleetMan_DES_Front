"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Trash2, Plus } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Tooltip } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchDrivers, fetchFleets, fetchVehicleTypes } from "@/lib/api/manager";
import {
  createVehicleOfflineAware,
  deleteVehicleOfflineAware,
} from "@/lib/offline/mutations/vehicle-mutations";
import { useManagerVehicles } from "@/lib/offline/hooks/useManagerVehicles";
import { VehicleSyncBadge } from "@/components/offline/VehicleSyncBadge";
import { validateVehicleCreate } from "@/lib/offline/validators/vehicle";
import {
  driverLabel,
  fleetNameById,
  mapVehicleStatus,
  type UiVehicleStatus,
  VEHICLE_STATUS_UI,
  vehicleFuelPct,
  vehicleMileage,
} from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { codeLabel } from "@/lib/labels";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";

const statusConfig = VEHICLE_STATUS_UI;

const FUEL_TYPES = ["DIESEL", "GASOLINE", "HYBRID", "ELECTRIC", "LPG"];

// Aucune valeur pré-remplie : un véhicule « Toyota Hilux 2022 bleu » enregistré par défaut
// faussait le parc dès qu'on oubliait un champ.
const emptyForm = {
  fleetId: "",
  vehicleTypeId: "",
  licensePlate: "",
  brand: "",
  model: "",
  manufacturingYear: "",
  vehicleSerialNumber: "",
  fuelType: "DIESEL",
  transmissionType: "MANUAL",
  color: "",
  tankCapacity: "",
  averageFuelConsumption: "",
  totalSeatNumber: "",
  initialOdometer: "",
};

const num = (value: string) => {
  const n = Number(value.replace(",", "."));
  return value.trim() === "" || !Number.isFinite(n) ? null : n;
};

export function VehiclesList() {
  const { t } = useLang();
  const [search, setSearch] = useState("");
  const [fleet, setFleet] = useState("all");
  const [status, setStatus] = useState("all");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; plate: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: vehicles, loading, error, refetch } = useManagerVehicles();
  const { fleetId: scopeFleet } = useFleetScope();
  const { data: fleets } = useApiQuery(fetchFleets, []);
  const { data: drivers } = useApiQuery(() => fetchDrivers(), []);
  const { data: vehicleTypes } = useApiQuery(fetchVehicleTypes, []);
  const typeById = useMemo(() => new Map((vehicleTypes ?? []).map((vt) => [vt.id, vt])), [vehicleTypes]);

  const driverByVehicle = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    (drivers ?? []).forEach((d) => {
      if (d.assignedVehicleId) map.set(d.assignedVehicleId, { id: d.userId, label: driverLabel(d) });
    });
    return map;
  }, [drivers]);

  const filtered = (vehicles ?? []).filter((v) => {
    const q = search.toLowerCase();
    const uiStatus = mapVehicleStatus(v.status);
    const plate = v.licensePlate ?? "";
    const model = v.model ?? "";
    return (
      (plate.toLowerCase().includes(q) || model.toLowerCase().includes(q)) &&
      (fleet === "all" || v.fleetId === fleet) &&
      (!scopeFleet || v.fleetId === scopeFleet) &&
      // Les véhicules retirés du parc restent consultables (historique) mais sont masqués par défaut.
      (status === "all" ? uiStatus !== "RETIRED" : uiStatus === status)
    );
  });

  const resetFilters = () => {
    setSearch("");
    setFleet("all");
    setStatus("all");
  };

  function resetWizard() {
    setStep(0);
    setForm({ ...emptyForm, fleetId: fleets?.[0]?.id ?? "" });
    setFormError(null);
  }

  function buildPayload() {
    return {
      fleetId: form.fleetId,
      vehicleTypeId: form.vehicleTypeId,
      licensePlate: form.licensePlate.trim().toUpperCase(),
      brand: form.brand.trim(),
      model: form.model.trim(),
      manufacturingYear: num(form.manufacturingYear),
      vehicleSerialNumber: form.vehicleSerialNumber.trim() || null,
      fuelType: isTrailer ? null : form.fuelType,
      transmissionType: isTrailer ? null : form.transmissionType,
      color: form.color.trim(),
      tankCapacity: num(form.tankCapacity),
      averageFuelConsumption: num(form.averageFuelConsumption),
      totalSeatNumber: num(form.totalSeatNumber),
      initialOdometer: num(form.initialOdometer),
    };
  }

  const selectedTypeCode = typeById.get(form.vehicleTypeId)?.code ?? null;
  const isTrailer = selectedTypeCode === "TRAILER" || selectedTypeCode === "LIGHT_TRAILER";

  /** Contrôle l'étape courante avant de passer à la suivante. */
  function nextStep() {
    const payload = buildPayload();
    const checks: Array<string | null> = [
      step === 0 && !payload.vehicleTypeId ? t("Le type de véhicule est obligatoire : il détermine la catégorie de permis exigée.") : null,
      step === 0 && !payload.licensePlate ? t("L'immatriculation est obligatoire.") : null,
      step === 1 && (!payload.brand || !payload.model) ? t("La marque et le modèle sont obligatoires.") : null,
    ];
    const problem = checks.find(Boolean);
    if (problem) {
      setFormError(problem);
      return;
    }
    if (step === 2) {
      const validation = validateVehicleCreate(payload, selectedTypeCode);
      if (!validation.ok) {
        setFormError(validation.message);
        return;
      }
    }
    setFormError(null);
    setStep(step + 1);
  }

  async function handleCreate() {
    const payload = buildPayload();
    const validation = validateVehicleCreate(payload, selectedTypeCode);
    if (!validation.ok) {
      setFormError(validation.message);
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      await createVehicleOfflineAware(payload, selectedTypeCode);
      setWizardOpen(false);
      resetWizard();
      refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("Erreur lors de la création"));
    } finally {
      setCreating(false);
    }
  }

  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    setDeleteError(null);
    try {
      await deleteVehicleOfflineAware(deleteTarget.id);
      setDeleteTarget(null);
      refetch();
    } catch (err) {
      // Un véhicule qui a déjà roulé se retire du parc (fiche du véhicule) : le serveur l'explique.
      setDeleteError(err instanceof Error ? err.message : t("Suppression impossible."));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      <PageHeader title={t("Véhicules")} description={t("Gérez l'ensemble de votre parc automobile.")}>
        <Dialog
          open={wizardOpen}
          onOpenChange={(o) => {
            setWizardOpen(o);
            if (o) resetWizard();
            else resetWizard();
          }}
        >
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4" /> {t("Enregistrer un véhicule")}</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Nouveau véhicule · Étape {step + 1}/4</DialogTitle>
            </DialogHeader>
            {formError && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </p>
            )}
            {step === 0 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("Flotte")}</Label>
                  <select
                    className="h-11 w-full rounded-lg border px-3 text-sm"
                    value={form.fleetId}
                    onChange={(e) => setForm((f) => ({ ...f, fleetId: e.target.value }))}
                  >
                    {(fleets ?? []).map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>{t("Type de véhicule")}</Label>
                  <select
                    className="h-11 w-full rounded-lg border px-3 text-sm"
                    value={form.vehicleTypeId}
                    onChange={(e) => setForm((f) => ({ ...f, vehicleTypeId: e.target.value }))}
                  >
                    <option value="">{t("Choisir un type…")}</option>
                    {(vehicleTypes ?? []).map((vt) => (
                      <option key={vt.id} value={vt.id}>{t(vt.label)}</option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">{t("Le type détermine la catégorie de permis exigée du chauffeur.")}</p>
                </div>
                <div className="space-y-2">
                  <Label>{t("Immatriculation")}</Label>
                  <Input
                    value={form.licensePlate}
                    onChange={(e) => setForm((f) => ({ ...f, licensePlate: e.target.value }))}
                    placeholder={t("LT-892-CE")}
                  />
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("Marque")}</Label>
                  <Input value={form.brand} placeholder="Toyota" onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Modèle")}</Label>
                  <Input value={form.model} placeholder="Hilux" onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Année")}</Label>
                  <Input
                    type="number"
                    value={form.manufacturingYear}
                    onChange={(e) => setForm((f) => ({ ...f, manufacturingYear: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("Couleur")}</Label>
                  <Input value={form.color} onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>{t("N° de châssis (VIN)")}</Label>
                  <Input
                    value={form.vehicleSerialNumber}
                    onChange={(e) => setForm((f) => ({ ...f, vehicleSerialNumber: e.target.value }))}
                  />
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {!isTrailer && (
                  <>
                    <div className="space-y-2">
                      <Label>{t("Carburant")}</Label>
                      <select
                        className="h-11 w-full rounded-lg border px-3 text-sm"
                        value={form.fuelType}
                        onChange={(e) => setForm((f) => ({ ...f, fuelType: e.target.value }))}
                      >
                        {FUEL_TYPES.map((fuel) => (
                          <option key={fuel} value={fuel}>{codeLabel(fuel)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label>{t("Transmission")}</Label>
                      <select
                        className="h-11 w-full rounded-lg border px-3 text-sm"
                        value={form.transmissionType}
                        onChange={(e) => setForm((f) => ({ ...f, transmissionType: e.target.value }))}
                      >
                        <option value="MANUAL">{t("Manuelle")}</option>
                        <option value="AUTOMATIC">{t("Automatique")}</option>
                      </select>
                    </div>
                    {form.fuelType !== "ELECTRIC" && (
                      <div className="space-y-2">
                        <Label>{t("Réservoir (L)")}</Label>
                        <Input type="number" min={1} value={form.tankCapacity} onChange={(e) => setForm((f) => ({ ...f, tankCapacity: e.target.value }))} />
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label>{t("Consommation de référence (L/100 km)")}</Label>
                      <Input type="number" min={0} step="0.1" value={form.averageFuelConsumption} onChange={(e) => setForm((f) => ({ ...f, averageFuelConsumption: e.target.value }))} />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("Places")}</Label>
                      <Input type="number" min={1} value={form.totalSeatNumber} onChange={(e) => setForm((f) => ({ ...f, totalSeatNumber: e.target.value }))} />
                    </div>
                  </>
                )}
                <div className="space-y-2">
                  <Label>{t("Compteur à l'entrée dans le parc (km)")}</Label>
                  <Input type="number" min={0} value={form.initialOdometer} onChange={(e) => setForm((f) => ({ ...f, initialOdometer: e.target.value }))} />
                </div>
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  {t("Le réservoir et la consommation servent au suivi du carburant (niveau, anomalies).")}
                </p>
              </div>
            )}
            {step === 3 && (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">{t("Flotte")}</dt><dd>{fleetNameById(fleets ?? [], form.fleetId)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">{t("Type")}</dt><dd>{t(typeById.get(form.vehicleTypeId)?.label ?? "-")}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">{t("Immatriculation")}</dt><dd className="font-mono">{form.licensePlate.toUpperCase()}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">{t("Véhicule")}</dt><dd>{form.brand} {form.model}{form.manufacturingYear ? ` (${form.manufacturingYear})` : ""}</dd></div>
                {!isTrailer && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">{t("Motorisation")}</dt><dd>{codeLabel(form.fuelType)} · {codeLabel(form.transmissionType, "transmission")}</dd></div>
                )}
                {form.tankCapacity && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">{t("Réservoir (L)")}</dt><dd>{form.tankCapacity} L</dd></div>
                )}
                {form.initialOdometer && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">{t("Compteur")}</dt><dd>{Number(form.initialOdometer).toLocaleString()} km</dd></div>
                )}
              </dl>
            )}
            <div className="mt-4 flex justify-between">
              <Button type="button" variant="secondary" onClick={() => (step > 0 ? setStep(step - 1) : setWizardOpen(false))}>
                {step > 0 ? t("Précédent") : t("Annuler")}
              </Button>
              {step < 3 ? (
                <Button type="button" onClick={nextStep}>{t("Suivant")}</Button>
              ) : (
                <Button type="button" onClick={handleCreate} disabled={creating}>
                  {creating ? t("Enregistrement…") : t("Enregistrer")}
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </PageHeader>
      <FleetScopeNotice />

      <div className="mb-6 flex flex-wrap gap-3">
        <Input placeholder={t("Rechercher...")} className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="h-11 rounded-lg border px-3 text-sm" value={fleet} onChange={(e) => setFleet(e.target.value)}>
          <option value="all">{t("Toutes flottes")}</option>
          {(fleets ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select className="h-11 rounded-lg border px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{t("Tous statuts (hors retirés)")}</option>
          {Object.keys(statusConfig).map((s) => <option key={s} value={s}>{t(statusConfig[s as UiVehicleStatus].label)}</option>)}
        </select>
        <Button variant="secondary" size="sm" onClick={resetFilters}>{t("Réinitialiser")}</Button>
      </div>

      <DataGate loading={loading} error={error} empty={filtered.length === 0}>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="border-b bg-muted/50 text-left [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
              <tr>
                <th>{t("Véhicule")}</th>
                <th>{t("Flotte")}</th>
                <th>{t("Type")}</th>
                <th>{t("Statut")}</th>
                <th>{t("Chauffeur")}</th>
                <th>{t("Km")}</th>
                <th className="text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v, i) => {
                const uiStatus = mapVehicleStatus(v.status);
                const mileage = vehicleMileage(v);
                const fuelPct = vehicleFuelPct(v);
                const regularDriver = driverByVehicle.get(v.id);
                return (
                  <tr key={v.id} className={cn(i % 2 && "bg-muted/20")}>
                    <td className="px-4 py-3">
                      <LicensePlate plate={v.licensePlate} />
                      <p className="mt-1 text-xs text-muted-foreground">
                        {v.brand} {v.model}
                        <VehicleSyncBadge vehicleId={v.id} />
                      </p>
                    </td>
                    <td className="px-4 py-3">{fleetNameById(fleets ?? [], v.fleetId)}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{v.vehicleTypeId ? t(typeById.get(v.vehicleTypeId)?.label ?? "-") : "-"}</Badge>
                      {v.fuelType && <p className="mt-1 text-xs text-muted-foreground">{codeLabel(v.fuelType)}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusConfig[uiStatus].variant}>{t(statusConfig[uiStatus].label)}</Badge>
                      {v.lifecycle?.statusReason && uiStatus === "IMMOBILIZED" && (
                        <p className="mt-1 max-w-[12rem] truncate text-xs text-muted-foreground" title={v.lifecycle.statusReason}>{v.lifecycle.statusReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {regularDriver ? (
                        <Link href={`/dashboard/manager/drivers/${regularDriver.id}`} className="text-primary hover:underline">{regularDriver.label}</Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">{t("Aucun")}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span>{mileage.toLocaleString()} km</span>
                      <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                        <div className="h-full bg-warning" style={{ width: `${fuelPct}%` }} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Tooltip label={t("Voir les détails")}>
                          <Link href={`/dashboard/manager/vehicles/${v.id}`} className="flex rounded-full p-2 hover:bg-muted" aria-label={t("Voir les détails")}><Eye className="h-4 w-4" /></Link>
                        </Tooltip>
                        <Tooltip label={t("Modifier")}>
                          <Link href={`/dashboard/manager/vehicles/${v.id}/edit`} className="flex rounded-full p-2 hover:bg-muted" aria-label={t("Modifier")}><Pencil className="h-4 w-4" /></Link>
                        </Tooltip>
                        <Tooltip label={t("Supprimer")}>
                          <button
                            type="button"
                            className="rounded-full p-2 hover:bg-muted disabled:opacity-50"
                            aria-label={t("Supprimer")}
                            disabled={deletingId === v.id}
                            onClick={() => setDeleteTarget({ id: v.id, plate: v.licensePlate })}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </button>
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{filtered.length} {t("véhicule(s)")}</p>
      </DataGate>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => {
          if (!o) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title={t("Supprimer le véhicule")}
        description={
          deleteTarget
            ? `${deleteError ? `${deleteError} ` : ""}${t("La suppression est réservée à une fiche créée par erreur. Un véhicule vendu, réformé ou volé se retire du parc depuis sa fiche, avec son historique.")} (${deleteTarget.plate})`
            : ""
        }
        confirmLabel={t("Supprimer")}
        variant="destructive"
        loading={!!deletingId}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
