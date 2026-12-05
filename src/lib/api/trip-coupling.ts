import { apiFetch } from "@/lib/api/mock-wrapper";

/** Remorque (vue réduite). */
export type CouplingTrailer = { id: string; plate: string; brand: string | null; model: string | null; status: string | null };

/** Attelage d'un trajet : la remorque attelée, et si le véhicule du trajet peut en tracter une. */
export type TripCouplingView = {
  tripId: string;
  tripStatus: string;
  vehicleTypeCode: string | null;
  canTow: boolean;
  editable: boolean;
  trailer: CouplingTrailer | null;
};

/** Remorque de la flotte proposée à l'attelage ; blocker explique un refus. */
export type CouplingCandidate = { trailer: CouplingTrailer; available: boolean; blocker: string | null };

export function fetchTripCoupling(tripId: string) {
  return apiFetch<TripCouplingView>(`/api/v1/trips/${tripId}/coupling`);
}

export function fetchCouplingCandidates(tripId: string) {
  return apiFetch<CouplingCandidate[]>(`/api/v1/trips/${tripId}/coupling/candidates`);
}

export function attachTrailer(tripId: string, trailerId: string) {
  return apiFetch<TripCouplingView>(`/api/v1/trips/${tripId}/coupling`, {
    method: "PUT",
    body: JSON.stringify({ trailerId }),
  });
}

export function detachTrailer(tripId: string) {
  return apiFetch<TripCouplingView>(`/api/v1/trips/${tripId}/coupling`, { method: "DELETE" });
}
