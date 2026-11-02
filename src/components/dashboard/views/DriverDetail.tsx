"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Phone, IdCard, Truck, Pencil, Upload } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataGate } from "../DataGate";
import { PageHeader } from "../PageHeader";
import { DocumentDossier } from "../DocumentDossier";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  fetchDriver,
  fetchFleets,
  fetchVehicles,
  recordDriverDeparture,
  reinstateDriver,
} from "@/lib/api/manager";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { PhoneInput } from "@/components/ui/phone-input";
import { DriverAbsencesCard } from "../DriverAbsencesCard";
import { DriverRegularVehicleCard } from "../DriverRegularVehicleCard";
import { driverStatusUi } from "@/lib/drivers/status";
import { formatDay } from "@/lib/subscription";
import { localDay } from "@/lib/dates";
import { codeLabel } from "@/lib/labels";
import { createClientId } from "@/lib/offline/db";
import { uploadDocumentFileOfflineAware } from "@/lib/offline/mutations/document-mutations";
import { updateDriverOfflineAware } from "@/lib/offline/mutations/driver-mutations";
import { driverInitials, driverLabel, fleetNameById } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { SecureImage } from "@/components/ui/secure-image";

export function DriverDetail({ id }: { id: string }) {
  const { t } = useLang();
  const photoRef = useRef<HTMLInputElement>(null);
  const { data: driver, loading, error, refetch } = useApiQuery(() => fetchDriver(id), [id]);
  const { data: fleets } = useApiQuery(fetchFleets, []);
  const { data: vehicles, refetch: refetchVehicles } = useApiQuery(() => fetchVehicles(), []);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [contractError, setContractError] = useState<string | null>(null);
  const [departureOpen, setDepartureOpen] = useState(false);
  const [departure, setDeparture] = useState({ leftAt: localDay(), reason: "" });
  const [contractBusy, setContractBusy] = useState(false);
  // Le statut ne passe plus par le profil : absences datées et départ ont leur propre parcours.
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    licenceNumber: "",
    fleetId: "",
  });

  useEffect(() => {
    if (!driver) return;
    setForm({
      firstName: driver.firstName ?? "",
      lastName: driver.lastName ?? "",
      email: driver.email ?? "",
      phone: driver.phone ?? "",
      licenceNumber: driver.licenceNumber,
      fleetId: driver.fleetId,
    });
  }, [driver]);

  const name = driver ? driverLabel(driver) : "";
  const statusUi = driverStatusUi(driver?.status);
  const left = driver?.status === "LEFT";


  async function saveProfile() {
    if (!form.phone.trim()) {
      setProfileError(t("Le téléphone du chauffeur est obligatoire : c'est le moyen de le joindre pendant une mission."));
      return;
    }
    setSaving(true);
    setProfileError(null);
    try {
      await updateDriverOfflineAware(id, form);
      setEditing(false);
      refetch();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t("Enregistrement impossible."));
    } finally {
      setSaving(false);
    }
  }

  async function runContract(action: () => Promise<unknown>) {
    setContractBusy(true);
    setContractError(null);
    try {
      await action();
      setDepartureOpen(false);
      refetch();
      refetchVehicles();
    } catch (err) {
      setContractError(err instanceof Error ? err.message : t("Opération impossible."));
      setDepartureOpen(false);
    } finally {
      setContractBusy(false);
    }
  }

  async function handlePhotoUpload(file: File | null) {
    if (!file) return;
    const clientMutationId = createClientId();
    const uploaded = await uploadDocumentFileOfflineAware(
      file,
      "driver-photo",
      clientMutationId
    );
    await updateDriverOfflineAware(id, { photoUrl: uploaded.fileUrl }, clientMutationId);
    refetch();
  }

  return (
    <div>
      <PageHeader title={t("Profil conducteur")} description={name}>
        <div className="flex gap-2">
          {!left && (
            <Button variant="secondary" size="sm" onClick={() => setEditing((e) => !e)}>
              <Pencil className="h-4 w-4" /> {editing ? t("Annuler") : t("Modifier")}
            </Button>
          )}
          {driver && (left ? (
            <Button variant="outline" size="sm" disabled={contractBusy} onClick={() => void runContract(() => reinstateDriver(id))}>
              {t("Réintégrer")}
            </Button>
          ) : (
            <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDepartureOpen(true)}>
              {t("Enregistrer un départ")}
            </Button>
          ))}
        </div>
      </PageHeader>

      <DataGate loading={loading} error={error}>
        {driver && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardContent className="flex flex-col items-center p-6 text-center">
                <div className="relative">
                  {driver.photoUrl ? (
                    <SecureImage src={driver.photoUrl} alt="" className="h-24 w-24 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary">
                      {driverInitials(driver)}
                    </div>
                  )}
                  <button
                    type="button"
                    className="absolute bottom-0 right-0 rounded-full bg-primary p-1.5 text-white"
                    onClick={() => photoRef.current?.click()}
                    aria-label={t("Changer la photo")}
                  >
                    <Upload className="h-3.5 w-3.5" />
                  </button>
                  <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoUpload(e.target.files?.[0] ?? null)} />
                </div>
                <h2 className="mt-4 font-display text-xl font-bold">{name}</h2>
                <Badge className="mt-3" variant={statusUi.variant}>
                  {t(statusUi.label)}
                </Badge>
                {driver.currentAbsence && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {codeLabel(driver.currentAbsence.type)}
                    {driver.currentAbsence.endDate ? ` ${t("jusqu'au")} ${formatDay(driver.currentAbsence.endDate)}` : ` (${t("sans date de fin")})`}
                  </p>
                )}
                {left && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("A quitté l'entreprise le")} {formatDay(driver.leftAt)}
                    {driver.leftReason ? ` · ${driver.leftReason}` : ""}
                  </p>
                )}
                {contractError && (
                  <p className="mt-3 w-full rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-left text-xs text-destructive">{contractError}</p>
                )}

                {!editing ? (
                  <dl className="mt-6 w-full space-y-3 text-left text-sm">
                    <div className="flex items-center gap-2"><Mail className="h-4 w-4 text-muted-foreground" /><span>{driver.email ?? "—"}</span></div>
                    <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted-foreground" /><span>{driver.phone ?? "—"}</span></div>
                    <div className="flex items-center gap-2"><IdCard className="h-4 w-4 text-muted-foreground" /><span className="font-mono text-xs">{driver.licenceNumber}</span></div>
                    <div className="flex items-center gap-2"><Truck className="h-4 w-4 text-muted-foreground" /><span>{fleetNameById(fleets ?? [], driver.fleetId)}</span></div>
                    {driver.hireDate && (
                      <div className="text-xs text-muted-foreground">{t("Embauché le")} {formatDay(driver.hireDate)}</div>
                    )}
                  </dl>
                ) : (
                  <div className="mt-6 w-full space-y-3 text-left">
                    <div className="space-y-1"><Label>{t("Prénom")}</Label><Input value={form.firstName} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} /></div>
                    <div className="space-y-1"><Label>{t("Nom")}</Label><Input value={form.lastName} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} /></div>
                    <div className="space-y-1"><Label>{t("Email")}</Label><Input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></div>
                    <div className="space-y-1"><Label>{t("Téléphone")}</Label><PhoneInput value={form.phone} onChange={(phone) => setForm((f) => ({ ...f, phone }))} /></div>
                    <div className="space-y-1"><Label>{t("N° permis")}</Label><Input value={form.licenceNumber} onChange={(e) => setForm((f) => ({ ...f, licenceNumber: e.target.value }))} /></div>
                    {profileError && (
                      <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{profileError}</p>
                    )}
                    <Button className="w-full" onClick={() => void saveProfile()} disabled={saving}>
                      {saving ? t("Sauvegarde…") : t("Enregistrer")}
                    </Button>
                  </div>
                )}

              </CardContent>
            </Card>

            <div className="space-y-6 lg:col-span-2">
              <DriverRegularVehicleCard
                driver={driver}
                vehicles={vehicles ?? []}
                disabled={left}
                onChanged={() => {
                  refetch();
                  refetchVehicles();
                }}
              />
              <DriverAbsencesCard driverId={id} disabled={left} onChanged={refetch} />
              <DocumentDossier kind="driver" targetId={id} canSubmit={!left} canReview={!left} />
            </div>
          </div>
        )}
      </DataGate>

      <Dialog open={departureOpen} onOpenChange={setDepartureOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{t("Départ de l'entreprise")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le chauffeur sort des effectifs : il n'est plus engageable, son véhicule attitré est libéré et sa place dans votre abonnement est rendue. Son historique reste consultable et il peut être réintégré.")}
          </p>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>{t("Date de départ")}</Label>
              <Input type="date" max={localDay()} value={departure.leftAt} onChange={(e) => setDeparture((d) => ({ ...d, leftAt: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>{t("Motif (facultatif)")}</Label>
              <Textarea value={departure.reason} placeholder={t("Ex. démission, fin de contrat, licenciement")} onChange={(e) => setDeparture((d) => ({ ...d, reason: e.target.value }))} />
            </div>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDepartureOpen(false)}>{t("Annuler")}</Button>
            <Button
              variant="destructive"
              disabled={contractBusy || !departure.leftAt}
              onClick={() => void runContract(() => recordDriverDeparture(id, { leftAt: departure.leftAt, reason: departure.reason.trim() || null }))}
            >
              {t("Confirmer le départ")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
