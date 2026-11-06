"use client";

import { useManagerFleets } from "@/lib/offline/hooks/useManagerResources";
import { useFleetScope } from "@/lib/fleets/scope";
import { cn } from "@/lib/utils";

/**
 * Nom de la flotte d'une ligne, affiché seulement en vue « toutes les flottes » quand le
 * gestionnaire en a plusieurs : chaque trajet, poste, incident ou dépense reste rattaché à sa flotte.
 */
export function FleetTag({ fleetId, className }: { fleetId: string | null | undefined; className?: string }) {
  const { data: fleets } = useManagerFleets();
  const { fleetId: scope } = useFleetScope();
  if (scope || !fleetId || (fleets ?? []).length < 2) return null;
  const name = (fleets ?? []).find((f) => f.id === fleetId)?.name;
  if (!name) return null;
  return (
    <span className={cn("inline-flex max-w-[10rem] items-center truncate rounded-md border border-border/60 bg-muted/60 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground", className)}>
      {name}
    </span>
  );
}
