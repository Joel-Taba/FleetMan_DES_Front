"use client";

import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { mapVehicleStatus, VEHICLE_STATUS_UI, type UiVehicleStatus } from "@/lib/api/mappers/manager";

/** Ordre d'affichage : du plus disponible au moins disponible. */
const ORDER: UiVehicleStatus[] = ["IN_SERVICE", "ON_TRIP", "MAINTENANCE", "IMMOBILIZED"];

export function fleetStatusCounts(vehicles: { status: string }[]): Record<UiVehicleStatus, number> {
  const counts = { IN_SERVICE: 0, ON_TRIP: 0, MAINTENANCE: 0, IMMOBILIZED: 0, RETIRED: 0 } as Record<UiVehicleStatus, number>;
  vehicles.forEach((v) => {
    counts[mapVehicleStatus(v.status)] += 1;
  });
  return counts;
}

/**
 * Composition du parc en une barre empilée (disponibles, en trajet, en maintenance, immobilisés)
 * avec sa légende. Les segments sont séparés par un fin espace ; les couleurs suivent les statuts.
 */
export function FleetStatusBar({ counts, compact = false }: { counts: Record<UiVehicleStatus, number>; compact?: boolean }) {
  const { t } = useLang();
  const total = ORDER.reduce((sum, s) => sum + counts[s], 0);
  return (
    <div>
      <div
        className={cn("flex w-full gap-0.5 overflow-hidden rounded-full bg-muted", compact ? "h-2" : "h-3")}
        role="img"
        aria-label={ORDER.map((s) => `${t(VEHICLE_STATUS_UI[s].label)} ${counts[s]}`).join(", ")}
      >
        {total > 0 &&
          ORDER.filter((s) => counts[s] > 0).map((s) => (
            <span
              key={s}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ width: `${(counts[s] / total) * 100}%`, backgroundColor: VEHICLE_STATUS_UI[s].color }}
              title={`${t(VEHICLE_STATUS_UI[s].label)} : ${counts[s]}`}
            />
          ))}
      </div>
      <ul className={cn("mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground", compact ? "text-[11px]" : "text-xs")}>
        {ORDER.map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: VEHICLE_STATUS_UI[s].color }} />
            {t(VEHICLE_STATUS_UI[s].label)}
            <span className="font-semibold text-foreground">{counts[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
