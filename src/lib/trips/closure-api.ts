import { apiFetch } from "@/lib/api/mock-wrapper";
import type { ReturnCorrections, TripClosure } from "./closure";

// Routes de la clôture en deux temps (backend TripClosureController).
const base = (tripId: string) => `/api/v1/trips/${tripId}/return-declaration`;

export function fetchTripClosure(tripId: string) {
  return apiFetch<TripClosure>(base(tripId));
}

/** Sans `corrections` : validation telle quelle. Avec : motif obligatoire. */
export function validateTripReturn(tripId: string, corrections?: ReturnCorrections, reason?: string) {
  return apiFetch<TripClosure>(`${base(tripId)}/validate`, {
    method: "POST",
    body: JSON.stringify(corrections ? { corrections, reason } : {}),
  });
}

export function requestTripReturnCorrection(tripId: string, reason: string) {
  return apiFetch<TripClosure>(`${base(tripId)}/request-correction`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

