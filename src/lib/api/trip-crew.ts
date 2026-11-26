import { apiFetch } from "@/lib/api/mock-wrapper";
import type { CrewCandidate, CrewDraft, CrewRole, TripCrewMember, TripCrewSummary } from "@/lib/trips/crew";

// Équipage du trajet (backend TripCrewController, codes CRW_9xx).

export function fetchTripCrew(tripId: string, history = false) {
  return apiFetch<TripCrewMember[]>(`/api/v1/trips/${tripId}/crew${history ? "?history=true" : ""}`);
}

export type AddCrewBody = { role: CrewRole; driverId?: string | null; fullName?: string; phone?: string };

export function addTripCrewMember(tripId: string, body: AddCrewBody) {
  return apiFetch<TripCrewMember>(`/api/v1/trips/${tripId}/crew`, { method: "POST", body: JSON.stringify(body) });
}

export function removeTripCrewMember(tripId: string, memberId: string, reason?: string) {
  return apiFetch<void>(`/api/v1/trips/${tripId}/crew/${memberId}/remove`, {
    method: "POST",
    body: JSON.stringify({ reason: reason?.trim() || null }),
  });
}

export function fetchCrewCandidatesForTrip(tripId: string) {
  return apiFetch<CrewCandidate[]>(`/api/v1/trips/${tripId}/crew/candidates`);
}

export type CrewSlotQuery = {
  startDate: string;
  startTime: string;
  scheduledReturn?: string;
  fleetId?: string;
  vehicleId?: string;
  driverId?: string;
};

export function fetchCrewCandidatesForSlot(query: CrewSlotQuery) {
  const q = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v) q.set(k, v);
  });
  return apiFetch<CrewCandidate[]>(`/api/v1/trips/crew/candidates?${q.toString()}`);
}

export async function fetchTripCrewSummary(tripIds: string[]) {
  if (tripIds.length === 0) return [] as TripCrewSummary[];
  const q = new URLSearchParams();
  tripIds.slice(0, 300).forEach((id) => q.append("tripIds", id));
  return apiFetch<TripCrewSummary[]>(`/api/v1/trips/crew/summary?${q.toString()}`);
}

/**
 * Ajoute l'équipage saisi au planning, juste après la création du trajet. Chaque équipier est contrôlé par
 * le serveur ; les refus sont rendus (le trajet reste créé, l'équipage se complète depuis sa fiche).
 */
export async function addCrewAfterCreate(tripId: string, drafts: CrewDraft[]) {
  const failures: { name: string; message: string }[] = [];
  for (const d of drafts) {
    try {
      await addTripCrewMember(tripId, d.driverId
        ? { role: d.role, driverId: d.driverId }
        : { role: "ASSISTANT", fullName: d.fullName, phone: d.phone ?? "" });
    } catch (err) {
      failures.push({ name: d.fullName, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return failures;
}
