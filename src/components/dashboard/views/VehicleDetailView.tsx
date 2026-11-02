"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Pencil } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { PageHeader } from "../PageHeader";
import { DocumentDossier } from "../DocumentDossier";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchDrivers, fetchVehicle, fetchVehicleTypes } from "@/lib/api/manager";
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

  const driver = (drivers ?? []).find((d) => d.assignedVehicleId === id);
  const uiStatus = vehicle ? mapVehicleStatus(vehicle.status) : "IMMOBILIZED";
  const statusUi = VEHICLE_STATUS_UI[uiStatus];
  const typeLabel = vehicleTypes?.find((vt) => vt.id === vehicle?.vehicleTypeId)?.label;

  const gallery = vehicle?.galleryUrls?.length
    ? vehicle.galleryUrls
    : vehicle?.photoUrl
      ? [vehicle.photoUrl]
      : [];

  return (
    <div>
      <Link
        href="/dashboard/manager/vehicles"
        className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("Retour aux véhicules")}
      </Link>
      <PageHeader
        title={vehicle?.licensePlate ?? t("Détail véhicule")}
        description={vehicle ? `${vehicle.brand} ${vehicle.model}` : ""}
      >
        {vehicle && uiStatus !== "RETIRED" && (
          <Button asChild size="sm">
            <Link href={`/dashboard/manager/vehicles/${id}/edit`}>
              <Pencil className="h-4 w-4" /> {t("Modifier")}
            </Link>
          </Button>
        )}
      </PageHeader>

      <DataGate loading={loading} error={error}>
        {vehicle && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:sticky lg:top-24 lg:col-span-1 lg:self-start">
              <Card>
                <CardContent className="p-4">
                  <div className="relative mb-4 aspect-video overflow-hidden rounded-lg bg-muted">
                    {vehicle.photoUrl ? (
                      <SecureImage src={vehicle.photoUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Image src="/assets/login-truck-highway.jpg" alt="" fill className="object-cover" />
                    )}
                  </div>
                  {gallery.length > 1 && (
                    <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                      {gallery.map((url, i) => (
                        <SecureImage key={i} src={url} alt="" className="h-14 w-20 shrink-0 rounded-md object-cover" />
                      ))}
                    </div>
                  )}
                  <LicensePlate plate={vehicle.licensePlate} className="text-lg" />
                  <Badge className="mt-3" variant={statusUi.variant}>{t(statusUi.label)}</Badge>
                  {vehicle.lifecycle?.statusReason && (
                    <p className="mt-2 text-xs text-muted-foreground">{t("Motif")} : {vehicle.lifecycle.statusReason}</p>
                  )}
                  {uiStatus === "RETIRED" && vehicle.lifecycle && (
                    <div className="mt-3 rounded-lg border bg-muted/40 p-3 text-xs">
                      <p className="font-medium">
                        {codeLabel(vehicle.lifecycle.retirementType)} — {formatDay(vehicle.lifecycle.retiredAt)}
                      </p>
                      {vehicle.lifecycle.retirementReason && <p className="mt-1 text-muted-foreground">{vehicle.lifecycle.retirementReason}</p>}
                      {vehicle.lifecycle.salePrice != null && (
                        <p className="mt-1">{t("Prix de cession")} : {vehicle.lifecycle.salePrice.toLocaleString()} XAF</p>
                      )}
                      <p className="mt-1 text-muted-foreground">{t("Fiche conservée pour l'historique.")}</p>
                    </div>
                  )}
                  <dl className="mt-4 space-y-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">{t("Marque / Modèle")}</dt>
                      <dd className="font-medium">
                        {vehicle.brand} {vehicle.model}{vehicle.manufacturingYear ? ` (${vehicle.manufacturingYear})` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("Type")}</dt>
                      <dd>{typeLabel ? t(typeLabel) : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("N° de châssis (VIN)")}</dt>
                      <dd className="font-mono text-xs">{vehicle.vehicleSerialNumber ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("Motorisation")}</dt>
                      <dd>
                        {vehicle.fuelType ? codeLabel(vehicle.fuelType) : "—"}
                        {vehicle.transmissionType ? ` · ${codeLabel(vehicle.transmissionType, "transmission")}` : ""}
                      </dd>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <dt className="text-muted-foreground">{t("Réservoir (L)")}</dt>
                        <dd>{vehicle.tankCapacity != null ? `${vehicle.tankCapacity} L` : "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">{t("Conso. réf.")}</dt>
                        <dd>{vehicle.averageFuelConsumption != null ? `${vehicle.averageFuelConsumption} L/100` : "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">{t("Places")}</dt>
                        <dd>{vehicle.totalSeatNumber ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">{t("Jauge")}</dt>
                        <dd>{vehicle.operationalParameters?.fuelLevel ? `${vehicleFuelPct(vehicle)} %` : "—"}</dd>
                      </div>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("Compteur")}</dt>
                      <dd>{vehicle.operationalParameters?.odometerReading != null ? `${vehicleMileage(vehicle).toLocaleString()} km` : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("Chauffeur attitré")}</dt>
                      <dd>
                        {driver ? (
                          <Link href={`/dashboard/manager/drivers/${driver.userId}`} className="font-medium text-primary">
                            {driverLabel(driver)}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-2">
              <DocumentDossier kind="vehicle" targetId={id} canSubmit={uiStatus !== "RETIRED"} canReview={uiStatus !== "RETIRED"} />
            </div>
          </div>
        )}
      </DataGate>
    </div>
  );
}
