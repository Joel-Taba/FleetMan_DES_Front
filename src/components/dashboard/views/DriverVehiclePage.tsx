"use client";

import { useState } from "react";
import { CalendarDays, CarFront, Droplets, Fuel, Gauge, Truck } from "lucide-react";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { SecureImage } from "@/components/ui/secure-image";
import {
  useDriverProfile,
  useDriverVehicle,
} from "@/lib/offline/hooks/useDriverResources";
import { updateVehicleOperationalOfflineAware } from "@/lib/offline/mutations/driver-declarations";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import { codeLabel } from "@/lib/labels";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchVehicleOperationalUpdates } from "@/lib/api/manager";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassEmpty,
  GlassNotice,
  PageIntro,
  StatRow,
  glassInputClass,
  glassLabelClass,
} from "@/components/driver/glass";

export function DriverVehiclePage() {
  const { t } = useLang();
  const { data: profile, loading: profileLoading, error, refetch: refetchProfile } = useDriverProfile();
  const { data: vehicle, loading: vehicleLoading, refetch } = useDriverVehicle(
    profile?.assignedVehicleId
  );
  const [odometer, setOdometer] = useState("");
  const [fuelLevel, setFuelLevel] = useState("50");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const vehicleId = vehicle?.id;
  const { data: readings, refetch: refetchReadings } = useApiQuery(
    () => (vehicleId ? fetchVehicleOperationalUpdates(vehicleId, 1) : Promise.resolve([])),
    [vehicleId]
  );
  // Véhicule attitré changé par le gestionnaire, relevé corrigé : relu au retour sur la page.
  useRefetchOnFocus(refetchProfile, refetch, refetchReadings);
  const lastReading = (readings ?? []).find((r) => r.accepted);

  async function saveOperational() {
    if (!vehicle) return;
    const km = odometer.trim() ? Number(odometer.replace(",", ".")) : undefined;
    if (km !== undefined && (!Number.isFinite(km) || km < 0)) {
      setMsg({ ok: false, text: t("Kilométrage invalide.") });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await updateVehicleOperationalOfflineAware(vehicle.id, {
        odometerReading: km,
        fuelLevel: `${fuelLevel}%`,
      });
      setOdometer("");
      setMsg({ ok: true, text: t("Relevé enregistré.") });
      await refetch();
      void refetchReadings();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : t("Échec de l'enregistrement.") });
    } finally {
      setSaving(false);
    }
  }

  const ops = vehicle?.operationalParameters;
  const odometerValue = ops?.odometerReading ?? ops?.mileage;

  return (
    <div className="space-y-6">
      <PageIntro title={t("Mon véhicule")} subtitle={t("Votre véhicule du jour et son check-up rapide.")} />
      <DataGate loading={profileLoading || vehicleLoading} error={error}>
        {vehicle ? (
          <>
            <GlassCard className="overflow-hidden p-4">
              <div className="relative flex h-44 items-center justify-center overflow-hidden rounded-[18px] border border-white/10 bg-gradient-to-br from-[#2696E4]/45 via-[#0F3552]/60 to-[#0A2334]/70">
                <div aria-hidden="true" className="absolute -left-10 -top-10 h-40 w-40 rounded-full bg-[#5BB4F0]/30 blur-3xl" />
                <SecureImage
                  src={vehicle.photoUrl}
                  alt={`${vehicle.brand} ${vehicle.model}`}
                  className="relative h-full w-full object-cover"
                  fallback={<Truck className="relative h-20 w-20 text-[#BFE3FB]/80" aria-hidden="true" />}
                />
                <GlassBadge tone="success" className="absolute left-3 top-3">
                  {t("Véhicule assigné")}
                </GlassBadge>
              </div>
              <div className="mt-4 flex items-end justify-between gap-3 px-1">
                <div className="min-w-0">
                  <p className="truncate font-display text-xl font-semibold text-[#F5F9FC]">
                    {vehicle.brand} {vehicle.model}
                  </p>
                  <p className="text-sm text-[#8CCBF5]">
                    {[vehicle.color, vehicle.transmissionType ? codeLabel(vehicle.transmissionType) : null].filter(Boolean).join(" · ") || t("Véhicule")}
                  </p>
                </div>
                <LicensePlate plate={vehicle.licensePlate} className="shrink-0 text-base" />
              </div>
            </GlassCard>

            <StatRow
              items={[
                { icon: Gauge, label: t("Odomètre (km)"), value: odometerValue != null ? odometerValue.toLocaleString(appLocale()) : "-" },
                { icon: Droplets, label: t("Carburant"), value: ops?.fuelLevel ? (/^\d+(\.\d+)?$/.test(ops.fuelLevel) ? `${ops.fuelLevel}%` : ops.fuelLevel) : "-" },
                { icon: Fuel, label: t("Énergie"), value: vehicle.fuelType ? codeLabel(vehicle.fuelType) : "-" },
                { icon: CalendarDays, label: t("Année"), value: vehicle.manufacturingYear ?? "-" },
              ]}
            />

            <GlassCard className="p-5">
              <h2 className="font-display text-lg font-semibold text-[#F5F9FC]">{t("Check-up rapide")}</h2>
              <div className="mt-4 space-y-5">
                <div>
                  <label htmlFor="drv-odometer" className={glassLabelClass}>{t("Odomètre (km)")}</label>
                  <input
                    id="drv-odometer"
                    type="number"
                    className={`${glassInputClass} text-lg`}
                    value={odometer}
                    onChange={(e) => setOdometer(e.target.value)}
                    placeholder={
                      vehicle.operationalParameters?.odometerReading != null
                        ? String(vehicle.operationalParameters.odometerReading)
                        : "87420"
                    }
                  />
                </div>
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="drv-fuel" className={glassLabelClass}>{t("Carburant (%)")}</label>
                    <span className="font-display text-2xl font-semibold text-[#F5F9FC]">{fuelLevel}%</span>
                  </div>
                  <input
                    id="drv-fuel"
                    type="range"
                    className="mt-2 h-2 w-full cursor-pointer"
                    min={0}
                    max={100}
                    value={fuelLevel}
                    onChange={(e) => setFuelLevel(e.target.value)}
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-white/45">
                    <span>0%</span>
                    <span>50%</span>
                    <span>100%</span>
                  </div>
                </div>
                {lastReading && (
                  <p className="text-xs text-white/55">
                    {t("Dernier relevé")} : {new Date(lastReading.createdAt).toLocaleString(appLocale())}
                    {lastReading.authorName ? ` · ${lastReading.authorName}` : ""}
                  </p>
                )}
                {msg && <GlassNotice tone={msg.ok ? "success" : "danger"}>{msg.text}</GlassNotice>}
                <GlassButton className="w-full" size="lg" arrow disabled={saving} onClick={() => void saveOperational()}>
                  {saving ? t("Enregistrement…") : t("Mettre à jour")}
                </GlassButton>
              </div>
            </GlassCard>
          </>
        ) : (
          <GlassEmpty icon={CarFront} title={t("Aucun véhicule assigné.")} text={t("Aucun véhicule assigné. Contactez votre gestionnaire.")} />
        )}
      </DataGate>
    </div>
  );
}
