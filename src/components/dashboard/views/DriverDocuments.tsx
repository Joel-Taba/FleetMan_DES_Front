"use client";

import { DataGate } from "../DataGate";
import { DocumentDossier } from "../DocumentDossier";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyDriverProfile } from "@/lib/api/driver";
import { fetchMyOperatedVehicles } from "@/lib/api/driver-vehicles";
import { VehiclePapersSection } from "@/components/driver/VehiclePapersSection";
import { useLang } from "@/lib/i18n";
import { GlassCard, ScreenTitle } from "@/components/driver/glass";
import { ShieldCheck } from "lucide-react";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";

/** Espace chauffeur : ses pièces (dépôt, renouvellement) et les papiers des véhicules qu'il exploite, exportables en PDF. */
export function DriverDocuments() {
  const { t } = useLang();
  const { data: driver, loading, error, refetch } = useApiQuery(fetchMyDriverProfile, []);
  // Véhicule attitré changé par le gestionnaire : ses papiers suivent.
  const {
    data: vehicles,
    error: vehiclesError,
    refetch: refetchVehicles,
  } = useApiQuery(() => (driver ? fetchMyOperatedVehicles(driver) : Promise.resolve(null)), [driver?.userId, driver?.assignedVehicleId]);
  useRefetchOnFocus(refetch, refetchVehicles);

  return (
    <div className="space-y-6">
      <ScreenTitle title={t("Mes documents")} backHref="/dashboard/driver" />
      <GlassCard className="flex items-start gap-3 p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#8CCBF5]" aria-hidden="true" />
        <p className="text-sm text-white/70">
          {t("Déposez vos pièces : votre gestionnaire les contrôle. Une pièce obligatoire manquante ou expirée vous empêche d'être engagé.")}
        </p>
      </GlassCard>
      <DataGate loading={loading} error={error}>
        {driver && (
          <>
            <DocumentDossier kind="driver" targetId={driver.userId} canSubmit title={t("Mon dossier")} />
            {vehiclesError ? <p className="text-sm text-destructive">{vehiclesError}</p> : null}
            {(vehicles ?? []).map((v) => (
              <VehiclePapersSection key={v.vehicleId} vehicle={v} />
            ))}
          </>
        )}
      </DataGate>
    </div>
  );
}
