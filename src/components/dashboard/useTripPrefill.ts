"use client";

import { useEffect, useState } from "react";
import { fetchTripBlueprint, fetchTripTemplate } from "@/lib/api/trip-repeat";
import { blueprintSlot, plannedArrivals, type TripBlueprint } from "@/lib/trips/repeat";
import type { StopForm } from "./TripStopsPanel";
import type { PlaceResult } from "./LocationPicker";

export type TripPrefill = {
  blueprint: TripBlueprint;
  fleetId: string | null;
  /** « Copie du trajet TRJ-… » ou « Modèle … » */
  source: { kind: "trip"; code: string | null } | { kind: "template"; name: string };
};

/**
 * Formulaire de planification ouvert depuis « Dupliquer » (?fromTrip=) ou « Créer depuis un
 * modèle » (?fromTemplate=) : charge la trame une fois. Lit l'URL sans useSearchParams (page
 * statique sans Suspense).
 */
export function useTripPrefill() {
  const [prefill, setPrefill] = useState<TripPrefill | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const fromTrip = params.get("fromTrip");
    const fromTemplate = params.get("fromTemplate");
    if (!fromTrip && !fromTemplate) return;
    let cancelled = false;
    const load: Promise<TripPrefill> = fromTrip
      ? fetchTripBlueprint(fromTrip).then((v) => ({ blueprint: v.content, fleetId: v.fleetId ?? null, source: { kind: "trip" as const, code: v.sourceTripCode ?? null } }))
      : fetchTripTemplate(fromTemplate!).then((v) => ({ blueprint: v.content, fleetId: v.fleetId, source: { kind: "template" as const, name: v.name } }));
    load
      .then((p) => {
        if (!cancelled) setPrefill(p);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { prefill, error };
}

function place(label: string | null | undefined, lat?: number | null, lng?: number | null): PlaceResult | null {
  if (!label) return null;
  return { label, lat: lat ?? Number.NaN, lng: lng ?? Number.NaN };
}

export function prefillDeparture(bp: TripBlueprint): PlaceResult | null {
  return place(bp.departureLocation, bp.departureLat, bp.departureLng);
}

/** Retour prévu et heures des arrêts au créneau choisi (durée et écarts conservés). */
export function prefillSchedule(bp: TripBlueprint, date: string, time: string) {
  const { start, end } = blueprintSlot(bp, date, time);
  return {
    returnDate: end.slice(0, 10),
    returnTime: end.slice(11, 16),
    arrivals: plannedArrivals(bp, start).map((a) => (a ? a.slice(0, 16) : "")),
  };
}

export function prefillStops(bp: TripBlueprint, arrivals: string[]): StopForm[] {
  return bp.stops.map((s, i) => ({
    stopType: s.stopType,
    place: place(s.location, s.latitude, s.longitude),
    contactName: s.contactName ?? "",
    contactPhone: s.contactPhone ?? "",
    instructions: s.instructions ?? "",
    plannedArrival: arrivals[i] ?? "",
  }));
}

export function prefillManifest(bp: TripBlueprint) {
  return bp.details.map((l) => ({
    itemType: l.itemType,
    description: l.description ?? "",
    quantity: l.quantity,
    stopIndex: l.stopIndex ?? Math.max(0, bp.stops.length - 1),
  }));
}
