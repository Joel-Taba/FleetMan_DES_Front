"use client";

import { AlertTriangle, Gauge } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchVehicleOperationalUpdates } from "@/lib/api/manager";
import type { VehicleOperationalUpdate } from "@/lib/api/types/manager";
import { appLocale } from "@/lib/i18n-messages";
import { useLang } from "@/lib/i18n";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";

const ANOMALY_LABEL: Record<string, string> = {
  FUEL_LOW: "Carburant bas",
  ODOMETER_JUMP: "Saut de compteur",
  ODOMETER_DECREASE: "Compteur inférieur au dernier relevé",
};

function km(value: number | null) {
  return value == null ? "-" : `${value.toLocaleString(appLocale())} km`;
}

/** Relevés terrain du chauffeur (compteur, jauge) : qui, quand, avant / après, anomalies. */
export function VehicleReadingsCard({ vehicleId }: { vehicleId: string }) {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(() => fetchVehicleOperationalUpdates(vehicleId, 10), [vehicleId]);
  useRefetchOnFocus(refetch);
  const readings = data ?? [];
  const anomalies = readings.filter((r) => r.anomalies.length > 0).length;

  const line = (r: VehicleOperationalUpdate) => (
    <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
      <div className="min-w-0">
        <p className="font-medium">
          {new Date(r.createdAt).toLocaleString(appLocale())}
          <span className="text-muted-foreground"> · {r.authorName ?? t("Chauffeur")}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {r.odometerAfter != null ? `${t("Compteur")} : ${km(r.odometerBefore)} → ${km(r.odometerAfter)}` : null}
          {r.odometerAfter != null && r.fuelAfter ? " · " : null}
          {r.fuelAfter ? `${t("Jauge")} : ${r.fuelBefore ?? "-"} → ${r.fuelAfter}` : null}
        </p>
      </div>
      <div className="flex flex-wrap justify-end gap-1">
        {!r.accepted && <Badge variant="destructive">{t("Refusé")}</Badge>}
        {r.anomalies.map((a) => (
          <Badge key={a} variant="warning" className="gap-1">
            <AlertTriangle className="h-3 w-3" /> {t(ANOMALY_LABEL[a] ?? a)}
          </Badge>
        ))}
      </div>
    </li>
  );

  return (
    <Card className={anomalies > 0 ? "border-warning/50" : undefined}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">{t("Relevés terrain")}</CardTitle>
        </div>
        {anomalies > 0 && <Badge variant="warning">{anomalies} {t("anomalie(s)")}</Badge>}
      </CardHeader>
      <CardContent>
        {readings.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Aucun relevé saisi par un chauffeur.")}</p>
        ) : (
          <ul className="divide-y">{readings.map(line)}</ul>
        )}
      </CardContent>
    </Card>
  );
}
