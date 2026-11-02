"use client";

import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { DocumentDossier } from "../DocumentDossier";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyDriverProfile } from "@/lib/api/driver";
import { useLang } from "@/lib/i18n";

/** Espace chauffeur : ses pièces (dépôt, renouvellement) et les papiers du véhicule qu'il conduit. */
export function DriverDocuments() {
  const { t } = useLang();
  const { data: driver, loading, error } = useApiQuery(fetchMyDriverProfile, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Mes documents")}
        description={t("Déposez vos pièces : votre gestionnaire les contrôle. Une pièce obligatoire manquante ou expirée vous empêche d'être engagé.")}
      />
      <DataGate loading={loading} error={error}>
        {driver && (
          <>
            <DocumentDossier kind="driver" targetId={driver.userId} canSubmit title={t("Mon dossier")} />
            {driver.assignedVehicleId && (
              <DocumentDossier kind="vehicle" targetId={driver.assignedVehicleId} title={t("Papiers de mon véhicule")} />
            )}
          </>
        )}
      </DataGate>
    </div>
  );
}
