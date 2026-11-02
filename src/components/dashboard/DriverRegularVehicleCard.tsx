"use client";

import { useState } from "react";
import Link from "next/link";
import { Car } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LicensePlate } from "./LicensePlate";
import { assignRegularVehicle, unassignRegularVehicle } from "@/lib/api/manager";
import type { ApiDriver, ApiVehicle } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";

/**
 * Véhicule attitré : celui que le chauffeur conduit habituellement, proposé par défaut à la
 * planification d'un trajet. Le serveur vérifie la flotte, le permis (catégorie exigée par le
 * type) et la conformité du véhicule ; un véhicule immobilisé ou retiré n'est pas proposé.
 */
export function DriverRegularVehicleCard({
  driver,
  vehicles,
  disabled,
  onChanged,
}: {
  driver: ApiDriver;
  vehicles: readonly ApiVehicle[];
  disabled?: boolean;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const [vehicleId, setVehicleId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = vehicles.find((v) => v.id === driver.assignedVehicleId) ?? null;
  const candidates = vehicles.filter(
    (v) =>
      v.fleetId === driver.fleetId &&
      v.id !== driver.assignedVehicleId &&
      v.status !== "RETIRED" &&
      v.status !== "IMMOBILIZED" &&
      !v.currentDriverId
  );

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setVehicleId("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Opération impossible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2">
        <Car className="h-5 w-5 text-primary" />
        <CardTitle className="text-base">{t("Véhicule attitré")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive">{error}</p>}
        {current ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/dashboard/manager/vehicles/${current.id}`} className="flex items-center gap-3">
              <LicensePlate plate={current.licensePlate} />
              <span className="text-muted-foreground">{current.brand} {current.model}</span>
            </Link>
            {!disabled && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => unassignRegularVehicle(driver.userId))}>
                {t("Retirer")}
              </Button>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">{t("Aucun véhicule attitré.")}</p>
        )}
        {!disabled && (
          <div className="flex flex-wrap gap-2">
            <select className="h-10 min-w-[14rem] flex-1 rounded-lg border px-3 text-sm" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              <option value="">{current ? t("Changer de véhicule…") : t("Choisir un véhicule de la flotte…")}</option>
              {candidates.map((v) => (
                <option key={v.id} value={v.id}>{v.licensePlate} — {v.brand} {v.model}</option>
              ))}
            </select>
            <Button size="sm" disabled={busy || !vehicleId} onClick={() => void run(() => assignRegularVehicle(driver.userId, vehicleId))}>
              {t("Attribuer")}
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {t("Proposé par défaut lors de la planification d'un trajet. Le permis doit couvrir la catégorie du véhicule et ses documents doivent être en règle.")}
        </p>
      </CardContent>
    </Card>
  );
}
