"use client";

import { useEffect, useMemo, useState } from "react";
import { Users } from "lucide-react";
import { fetchTripCrewSummary } from "@/lib/api/trip-crew";
import { crewShortLabel, type TripCrewMember } from "@/lib/trips/crew";

/** Équipages des trajets affichés (une requête pour toute la liste). */
export function useTripCrewSummary(tripIds: string[]) {
  const key = useMemo(() => [...tripIds].sort().join(","), [tripIds]);
  const [byTrip, setByTrip] = useState<Record<string, TripCrewMember[]>>({});
  useEffect(() => {
    let alive = true;
    const ids = key ? key.split(",") : [];
    fetchTripCrewSummary(ids)
      .then((rows) => {
        if (!alive) return;
        const next: Record<string, TripCrewMember[]> = {};
        (rows ?? []).forEach((r) => (next[r.tripId] = r.members));
        setByTrip(next);
      })
      .catch(() => alive && setByTrip({}));
    return () => {
      alive = false;
    };
  }, [key]);
  return byTrip;
}

/** Indicateur d'équipage sous le nom du chauffeur principal. */
export function TripCrewTag({ members, t }: { members?: TripCrewMember[]; t: (k: string) => string }) {
  const label = crewShortLabel(members, t);
  if (!label) return null;
  return (
    <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
      <Users className="h-3 w-3 shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}
