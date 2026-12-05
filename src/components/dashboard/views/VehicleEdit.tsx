"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Archive, Star, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { DocumentDossier } from "../DocumentDossier";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchVehicleTypes, retireVehicle } from "@/lib/api/manager";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { validateVehicleSpecs } from "@/lib/offline/validators/vehicle";
import { useRouter } from "next/navigation";
import { createClientId } from "@/lib/offline/db";
import { uploadGalleryFilesOfflineAware } from "@/lib/offline/mutations/document-mutations";
import {
  updateVehicleGalleryOfflineAware,
  updateVehicleOfflineAware,
} from "@/lib/offline/mutations/vehicle-mutations";
import { useOfflineEntity } from "@/lib/offline/hooks/useOfflineEntity";
import { fetchVehicle } from "@/lib/api/manager";
import { VehicleSyncBadge } from "@/components/offline/VehicleSyncBadge";
import { mapVehicleStatus, VEHICLE_STATUS_UI, vehicleMileage } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { localDay } from "@/lib/dates";
import { SecureImage } from "@/components/ui/secure-image";
import { codeLabel } from "@/lib/labels";

export function VehicleEdit({ id }: { id: string }) {
  const { t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: vehicle, loading, error, refetch } = useOfflineEntity("vehicle", id, () => fetchVehicle(id));

  const [saving, setSaving] = useState(false);
  const [gallery, setGallery] = useState<string[]>([]);
  const [mainPhoto, setMainPhoto] = useState<string | null>(null);
  const router = useRouter();
  const { data: vehicleTypes } = useApiQuery(fetchVehicleTypes, []);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [immobilizeReason, setImmobilizeReason] = useState("");
  const [immobilizeOpen, setImmobilizeOpen] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [retire, setRetire] = useState({
    retiredAt: localDay(),
    retirementType: "SOLD",
    reason: "",
    salePrice: "",
  });
  const [form, setForm] = useState({
    licensePlate: "",
    vehicleTypeId: "",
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
  });

  useEffect(() => {
    if (!vehicle) return;
    setForm({
      licensePlate: vehicle.licensePlate,
      vehicleTypeId: vehicle.vehicleTypeId ?? "",
      brand: vehicle.brand,
      model: vehicle.model,
      manufacturingYear: String(vehicle.manufacturingYear ?? ""),
      vehicleSerialNumber: vehicle.vehicleSerialNumber ?? "",
      fuelType: vehicle.fuelType ?? "DIESEL",
      transmissionType: vehicle.transmissionType ?? "MANUAL",
      color: vehicle.color ?? "",
      tankCapacity: vehicle.tankCapacity != null ? String(vehicle.tankCapacity) : "",
      averageFuelConsumption: vehicle.averageFuelConsumption != null ? String(vehicle.averageFuelConsumption) : "",
      totalSeatNumber: vehicle.totalSeatNumber != null ? String(vehicle.totalSeatNumber) : "",
    });
    setGallery(vehicle.galleryUrls ?? (vehicle.photoUrl ? [vehicle.photoUrl] : []));
    setMainPhoto(vehicle.photoUrl);
  }, [vehicle]);

  const num = (value: string) => {
    const n = Number(value.replace(",", "."));
    return value.trim() === "" || !Number.isFinite(n) ? null : n;
  };
  const typeCode = vehicleTypes?.find((vt) => vt.id === form.vehicleTypeId)?.code ?? null;
  const isTrailer = typeCode === "TRAILER" || typeCode === "LIGHT_TRAILER";

  async function saveVehicle() {
    if (!vehicle) return;
    const specs = {
      fuelType: isTrailer ? null : form.fuelType,
      tankCapacity: num(form.tankCapacity),
      averageFuelConsumption: num(form.averageFuelConsumption),
      totalSeatNumber: num(form.totalSeatNumber),
    };
    if (!form.vehicleTypeId) {
      setFormError(t("Le type de véhicule est obligatoire : il détermine la catégorie de permis exigée."));
      return;
    }
    const validation = validateVehicleSpecs(specs, typeCode);
    if (!validation.ok) {
      setFormError(validation.message);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await updateVehicleOfflineAware(id, {
        licensePlate: form.licensePlate.trim().toUpperCase(),
        vehicleTypeId: form.vehicleTypeId,
        brand: form.brand.trim(),
        model: form.model.trim(),
        manufacturingYear: num(form.manufacturingYear),
        vehicleSerialNumber: form.vehicleSerialNumber.trim() || null,
        transmissionType: isTrailer ? null : form.transmissionType,
        color: form.color.trim(),
        ...specs,
      });
      await updateVehicleGalleryOfflineAware(id, { photoUrl: mainPhoto, galleryUrls: gallery });
      refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("Enregistrement impossible."));
    } finally {
      setSaving(false);
    }
  }

  /** Changement de statut manuel (disponible, maintenance, immobilisé avec motif). */
  async function changeStatus(status: string, statusReason?: string) {
    setStatusBusy(true);
    setStatusError(null);
    try {
      await updateVehicleOfflineAware(id, { status, statusReason: statusReason ?? null });
      setImmobilizeOpen(false);
      setImmobilizeReason("");
      refetch();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : t("Changement de statut impossible."));
    } finally {
      setStatusBusy(false);
    }
  }

  async function confirmRetire() {
    setStatusBusy(true);
    setStatusError(null);
    try {
      await retireVehicle(id, {
        retiredAt: retire.retiredAt,
        retirementType: retire.retirementType,
        reason: retire.reason.trim() || null,
        salePrice: retire.retirementType === "SOLD" ? num(retire.salePrice) : null,
      });
      setRetireOpen(false);
      router.push(`/dashboard/manager/vehicles/${id}`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : t("Retrait impossible."));
      setRetireOpen(false);
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleGalleryUpload(files: FileList | null) {
    if (!files?.length) return;
    const clientMutationId = createClientId();
    const uploaded = await uploadGalleryFilesOfflineAware(
      Array.from(files),
      "vehicle-photo",
      clientMutationId
    );
    const urls = uploaded.map((entry) => entry.fileUrl);
    const next = [...gallery, ...urls];
    setGallery(next);
    if (!mainPhoto && next.length > 0) setMainPhoto(next[0]);
    await updateVehicleGalleryOfflineAware(
      id,
      { photoUrl: mainPhoto ?? urls[0] ?? null, galleryUrls: next },
      clientMutationId
    );
  }

  const uiStatus = vehicle ? mapVehicleStatus(vehicle.status) : "IMMOBILIZED";
  const statusUi = VEHICLE_STATUS_UI[uiStatus];

  return (
    <div>
      <Link
        href={`/dashboard/manager/vehicles/${id}`}
        className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("Retour au détail")}
      </Link>

      <DataGate loading={loading} error={error}>
        {vehicle && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader><CardTitle className="text-base">{t("Photos du véhicule")}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
                  {mainPhoto ? (
                    <SecureImage src={mainPhoto} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      {t("Aucune photo")}
                    </div>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleGalleryUpload(e.target.files)}
                />
                <Button type="button" variant="secondary" className="w-full gap-2" onClick={() => fileRef.current?.click()}>
                  <Upload className="h-4 w-4" /> {t("Ajouter des photos")}
                </Button>
                {gallery.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {gallery.map((url) => (
                      <button
                        key={url}
                        type="button"
                        className={`relative overflow-hidden rounded-md border-2 ${mainPhoto === url ? "border-primary" : "border-transparent"}`}
                        onClick={() => setMainPhoto(url)}
                      >
                        <SecureImage src={url} alt="" className="aspect-video w-full object-cover" />
                        {mainPhoto === url && (
                          <span className="absolute right-1 top-1 rounded bg-primary p-0.5 text-white">
                            <Star className="h-3 w-3 fill-current" />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{t("Cliquez sur une vignette pour définir la photo principale.")}</p>
              </CardContent>
            </Card>

            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t("Informations véhicule")}
                    <VehicleSyncBadge vehicleId={id} />
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  {formError && (
                    <p className="sm:col-span-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>
                  )}
                  <div className="space-y-2">
                    <Label>{t("Immatriculation")}</Label>
                    <Input value={form.licensePlate} onChange={(e) => setForm((f) => ({ ...f, licensePlate: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Type de véhicule")}</Label>
                    <select className="h-11 w-full rounded-lg border px-3 text-sm" value={form.vehicleTypeId} onChange={(e) => setForm((f) => ({ ...f, vehicleTypeId: e.target.value }))}>
                      <option value="">{t("Choisir un type…")}</option>
                      {(vehicleTypes ?? []).map((vt) => (
                        <option key={vt.id} value={vt.id}>{t(vt.label)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Marque")}</Label>
                    <Input value={form.brand} onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Modèle")}</Label>
                    <Input value={form.model} onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Année")}</Label>
                    <Input type="number" value={form.manufacturingYear} onChange={(e) => setForm((f) => ({ ...f, manufacturingYear: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Couleur")}</Label>
                    <Input value={form.color} onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>{t("N° de châssis (VIN)")}</Label>
                    <Input value={form.vehicleSerialNumber} onChange={(e) => setForm((f) => ({ ...f, vehicleSerialNumber: e.target.value }))} />
                  </div>
                  {!isTrailer && (
                    <>
                      <div className="space-y-2">
                        <Label>{t("Carburant")}</Label>
                        <select className="h-11 w-full rounded-lg border px-3 text-sm" value={form.fuelType} onChange={(e) => setForm((f) => ({ ...f, fuelType: e.target.value }))}>
                          {["DIESEL", "GASOLINE", "HYBRID", "ELECTRIC", "LPG"].map((fuel) => (
                            <option key={fuel} value={fuel}>{codeLabel(fuel)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label>{t("Transmission")}</Label>
                        <select className="h-11 w-full rounded-lg border px-3 text-sm" value={form.transmissionType} onChange={(e) => setForm((f) => ({ ...f, transmissionType: e.target.value }))}>
                          <option value="MANUAL">{t("Manuelle")}</option>
                          <option value="AUTOMATIC">{t("Automatique")}</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label>{t("Réservoir (L)")}</Label>
                        <Input type="number" min={1} value={form.tankCapacity} onChange={(e) => setForm((f) => ({ ...f, tankCapacity: e.target.value }))} />
                      </div>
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
                    <Label>{t("Compteur")}</Label>
                    <p className="flex h-11 items-center text-sm text-muted-foreground">
                      {vehicle.operationalParameters?.odometerReading != null ? `${vehicleMileage(vehicle).toLocaleString()} km` : "-"}
                      <span className="ml-2 text-xs">({t("mis à jour par les trajets")})</span>
                    </p>
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button onClick={() => void saveVehicle()} disabled={saving}>
                      {saving ? t("Sauvegarde…") : t("Enregistrer les modifications")}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t("Statut et cycle de vie")}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {statusError && (
                    <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive">{statusError}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusUi.variant}>{t(statusUi.label)}</Badge>
                    {vehicle.lifecycle?.statusReason && (
                      <span className="text-xs text-muted-foreground">{t("Motif")} : {vehicle.lifecycle.statusReason}</span>
                    )}
                  </div>
                  {uiStatus === "ON_TRIP" ? (
                    <p className="text-xs text-muted-foreground">{t("Le statut « en trajet » est géré par les trajets : il redevient disponible au retour.")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {uiStatus !== "IN_SERVICE" && (
                        <Button size="sm" variant="secondary" disabled={statusBusy} onClick={() => void changeStatus("AVAILABLE")}>
                          {t("Remettre en service")}
                        </Button>
                      )}
                      {uiStatus !== "MAINTENANCE" && (
                        <Button size="sm" variant="secondary" disabled={statusBusy} onClick={() => void changeStatus("MAINTENANCE")}>
                          {t("Envoyer en maintenance")}
                        </Button>
                      )}
                      {uiStatus !== "IMMOBILIZED" && (
                        <Button size="sm" variant="secondary" disabled={statusBusy} onClick={() => setImmobilizeOpen(true)}>
                          {t("Immobiliser")}
                        </Button>
                      )}
                      <Button size="sm" variant="outline" className="text-destructive" disabled={statusBusy} onClick={() => setRetireOpen(true)}>
                        <Archive className="h-4 w-4" /> {t("Retirer du parc")}
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {t("Immobilisé : véhicule non conforme ou hors d'usage, non engageable. Retiré du parc : vente, réforme, vol… définitif, l'historique est conservé.")}
                  </p>
                </CardContent>
              </Card>

              <DocumentDossier kind="vehicle" targetId={id} canSubmit canReview />
            </div>
          </div>
        )}
      </DataGate>

      <Dialog open={immobilizeOpen} onOpenChange={setImmobilizeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Immobiliser le véhicule")}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Label>{t("Motif")}</Label>
            <Textarea
              value={immobilizeReason}
              placeholder={t("Ex. assurance expirée, panne en attente de pièce, accident")}
              onChange={(e) => setImmobilizeReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setImmobilizeOpen(false)}>{t("Annuler")}</Button>
            <Button disabled={statusBusy || !immobilizeReason.trim()} onClick={() => void changeStatus("IMMOBILIZED", immobilizeReason.trim())}>
              {t("Immobiliser")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={retireOpen} onOpenChange={setRetireOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Retirer du parc")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le véhicule ne pourra plus être engagé ni modifié. Ses trajets, dépenses et documents restent consultables, et sa place dans votre abonnement est libérée.")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("Motif de sortie")}</Label>
              <select className="h-11 w-full rounded-lg border px-3 text-sm" value={retire.retirementType} onChange={(e) => setRetire((r) => ({ ...r, retirementType: e.target.value }))}>
                {["SOLD", "SCRAPPED", "STOLEN", "TOTAL_LOSS", "RETURNED", "OTHER"].map((type) => (
                  <option key={type} value={type}>{codeLabel(type)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>{t("Date de sortie")}</Label>
              <Input type="date" max={localDay()} value={retire.retiredAt} onChange={(e) => setRetire((r) => ({ ...r, retiredAt: e.target.value }))} />
            </div>
            {retire.retirementType === "SOLD" && (
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("Prix de cession (XAF)")}</Label>
                <Input type="number" min={0} value={retire.salePrice} onChange={(e) => setRetire((r) => ({ ...r, salePrice: e.target.value }))} />
              </div>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label>{t("Précisions")}{retire.retirementType === "OTHER" ? " *" : ""}</Label>
              <Textarea value={retire.reason} onChange={(e) => setRetire((r) => ({ ...r, reason: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRetireOpen(false)}>{t("Annuler")}</Button>
            <Button
              variant="destructive"
              disabled={statusBusy || !retire.retiredAt || (retire.retirementType === "OTHER" && !retire.reason.trim())}
              onClick={() => void confirmRetire()}
            >
              {t("Confirmer le retrait")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
