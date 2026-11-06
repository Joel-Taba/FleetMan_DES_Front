"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Activity, Archive, ArrowRightLeft, Cog, Container, Fuel, Gauge, Hash, Image as ImageIcon, Pencil, Tag, Truck, UserRound, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { InfoList, ProfileHero } from "../ProfileHero";
import { SectionCard } from "../DashboardKit";
import { DocumentDossier } from "../DocumentDossier";
import { VehicleReadingsCard } from "../VehicleReadingsCard";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchDrivers, fetchFleets, fetchVehicle, fetchVehicleTypes, updateVehicle } from "@/lib/api/manager";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { driverLabel, mapVehicleStatus, VEHICLE_STATUS_UI, vehicleFuelPct, vehicleMileage } from "@/lib/api/mappers/manager";
import { codeLabel } from "@/lib/labels";
import { formatDay } from "@/lib/subscription";
import { useLang } from "@/lib/i18n";
import { SecureImage } from "@/components/ui/secure-image";

export function VehicleDetailView({ id }: { id: string }) {
  const { t } = useLang();
  const { data: vehicle, loading, error } = useApiQuery(() => fetchVehicle(id), [id]);
  const { data: drivers } = useApiQuery(() => fetchDrivers(), []);
  const { data: vehicleTypes } = useApiQuery(fetchVehicleTypes, []);
  const { data: fleets } = useApiQuery(fetchFleets, []);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveFleet, setMoveFleet] = useState("");
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  async function moveToFleet() {
    setMoveBusy(true);
    setMoveError(null);
    try {
      await updateVehicle(id, { fleetId: moveFleet });
      setMoveOpen(false);
      window.location.reload();
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : t("Opération impossible."));
    } finally {
      setMoveBusy(false);
    }
  }

  const driver = (drivers ?? []).find((d) => d.assignedVehicleId === id);
  const uiStatus = vehicle ? mapVehicleStatus(vehicle.status) : "IMMOBILIZED";
  const statusUi = VEHICLE_STATUS_UI[uiStatus];
  const typeLabel = vehicleTypes?.find((vt) => vt.id === vehicle?.vehicleTypeId)?.label;

  const gallery = vehicle?.galleryUrls?.length
    ? vehicle.galleryUrls
    : vehicle?.photoUrl
      ? [vehicle.photoUrl]
      : [];

  const mileage = vehicle?.operationalParameters?.odometerReading != null ? `${vehicleMileage(vehicle).toLocaleString()} km` : "-";
  const fuel = vehicle?.operationalParameters?.fuelLevel ? `${vehicleFuelPct(vehicle)} %` : "-";

  return (
    <div className="space-y-6">
      <DataGate loading={loading} error={error}>
        {vehicle && (
          <>
            <ProfileHero
              backHref="/dashboard/manager/vehicles"
              backLabel={t("Retour aux véhicules")}
              media={
                <div className="relative h-24 w-36 overflow-hidden rounded-2xl bg-muted shadow-lg ring-4 ring-card sm:h-28 sm:w-44">
                  {vehicle.photoUrl ? (
                    <SecureImage src={vehicle.photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Image src="/assets/login-truck-highway.jpg" alt="" fill className="object-cover" />
                  )}
                </div>
              }
              title={<LicensePlate plate={vehicle.licensePlate} className="text-xl" />}
              badges={<Badge variant={statusUi.variant}>{t(statusUi.label)}</Badge>}
              subtitle={
                <>
                  {vehicle.brand} {vehicle.model}
                  {vehicle.manufacturingYear ? ` · ${vehicle.manufacturingYear}` : ""}
                  {typeLabel ? ` · ${t(typeLabel)}` : ""}
                  {vehicle.lifecycle?.statusReason ? ` · ${t("Motif")} : ${vehicle.lifecycle.statusReason}` : ""}
                </>
              }
              meta={[
                {
                  icon: UserRound,
                  text: driver ? (
                    <Link href={`/dashboard/manager/drivers/${driver.userId}`} className="font-medium text-primary hover:underline">
                      {driverLabel(driver)}
                    </Link>
                  ) : (
                    t("Aucun chauffeur attitré")
                  ),
                },
                ...(vehicle.fuelType ? [{ icon: Fuel, text: codeLabel(vehicle.fuelType) }] : []),
              ]}
              actions={
                uiStatus !== "RETIRED" ? (
                  <>
                    <Button asChild size="sm">
                      <Link href={`/dashboard/manager/vehicles/${id}/edit`}>
                        <Pencil className="h-4 w-4" /> {t("Modifier")}
                      </Link>
                    </Button>
                    {(fleets ?? []).length > 1 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setMoveFleet((fleets ?? []).find((f) => f.id !== vehicle.fleetId)?.id ?? ""); setMoveError(null); setMoveOpen(true); }}
                      >
                        <ArrowRightLeft className="h-4 w-4" /> {t("Changer de flotte")}
                      </Button>
                    )}
                  </>
                ) : undefined
              }
              stats={[
                {
                  icon: Gauge,
                  label: t("Compteur"),
                  value: mileage,
                  hint: vehicle.operationalParameters?.timestamp
                    ? `${t("Mis à jour le")} ${new Date(vehicle.operationalParameters.timestamp).toLocaleDateString()}`
                    : undefined,
                },
                { icon: Fuel, label: t("Jauge"), value: fuel },
                { icon: Container, label: t("Réservoir (L)"), value: vehicle.tankCapacity != null ? `${vehicle.tankCapacity} L` : "-" },
                { icon: Activity, label: t("Conso. réf."), value: vehicle.averageFuelConsumption != null ? `${vehicle.averageFuelConsumption} L/100` : "-" },
              ]}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="min-w-0 space-y-6 lg:col-span-2">
                <VehicleReadingsCard vehicleId={id} />
                <DocumentDossier kind="vehicle" targetId={id} canSubmit={uiStatus !== "RETIRED"} canReview={uiStatus !== "RETIRED"} />
              </div>

              <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
                {uiStatus === "RETIRED" && vehicle.lifecycle && (
                  <SectionCard title={t("Retiré du parc")} icon={Archive}>
                    <p className="text-sm font-medium">
                      {codeLabel(vehicle.lifecycle.retirementType)} · {formatDay(vehicle.lifecycle.retiredAt)}
                    </p>
                    {vehicle.lifecycle.retirementReason && <p className="mt-1 text-sm text-muted-foreground">{vehicle.lifecycle.retirementReason}</p>}
                    {vehicle.lifecycle.salePrice != null && (
                      <p className="mt-1 text-sm">{t("Prix de cession")} : {vehicle.lifecycle.salePrice.toLocaleString()} XAF</p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">{t("Fiche conservée pour l'historique.")}</p>
                  </SectionCard>
                )}
                <SectionCard title={t("Caractéristiques")} icon={Truck}>
                  <InfoList
                    items={[
                      { icon: Truck, label: t("Marque / Modèle"), value: `${vehicle.brand} ${vehicle.model}${vehicle.manufacturingYear ? ` (${vehicle.manufacturingYear})` : ""}` },
                      { icon: Tag, label: t("Type"), value: typeLabel ? t(typeLabel) : "-" },
                      { icon: Hash, label: t("N° de châssis (VIN)"), value: vehicle.vehicleSerialNumber ?? "-", mono: true },
                      {
                        icon: Cog,
                        label: t("Motorisation"),
                        value: `${vehicle.fuelType ? codeLabel(vehicle.fuelType) : "-"}${vehicle.transmissionType ? ` · ${codeLabel(vehicle.transmissionType, "transmission")}` : ""}`,
                      },
                      { icon: Users, label: t("Places"), value: vehicle.totalSeatNumber ?? "-" },
                    ]}
                  />
                </SectionCard>
                {gallery.length > 1 && (
                  <SectionCard title={t("Photos")} icon={ImageIcon}>
                    <div className="grid grid-cols-3 gap-2">
                      {gallery.map((url, i) => (
                        <SecureImage key={i} src={url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                      ))}
                    </div>
                  </SectionCard>
                )}
              </aside>
            </div>
          </>
        )}
      </DataGate>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Changer de flotte")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le véhicule rejoint la flotte choisie et sera planifié avec ses chauffeurs. Son chauffeur attitré lui est retiré. Son historique (trajets, incidents, entretiens, dépenses) reste dans la flotte actuelle. Ses trajets et postes non terminés doivent d'abord être terminés, annulés ou réaffectés.")}
          </p>
          <div className="space-y-2">
            <Label>{t("Nouvelle flotte")}</Label>
            <select className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={moveFleet} onChange={(e) => setMoveFleet(e.target.value)}>
              {(fleets ?? []).filter((f) => f.id !== vehicle?.fleetId).map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          {moveError && <p className="text-sm text-destructive">{moveError}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setMoveOpen(false)}>{t("Annuler")}</Button>
            <Button disabled={moveBusy || !moveFleet} onClick={() => void moveToFleet()}>
              <ArrowRightLeft className="h-4 w-4" /> {t("Confirmer le changement")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
