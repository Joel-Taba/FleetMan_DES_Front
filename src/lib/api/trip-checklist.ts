import { apiFetch } from "@/lib/api/mock-wrapper";
import type {
  ChecklistAnswer,
  ChecklistDecision,
  ChecklistStateSummary,
  TripChecklistView,
} from "@/lib/trips/checklist";

/** Check-list avant départ d'un trajet (agent F). */
export function fetchTripChecklist(tripId: string) {
  return apiFetch<TripChecklistView>(`/api/v1/trips/${tripId}/checklist`);
}

/** Saisie par le gestionnaire à la place du chauffeur (remplace la précédente). */
export function submitTripChecklist(tripId: string, items: ChecklistAnswer[]) {
  return apiFetch<TripChecklistView>(`/api/v1/trips/${tripId}/checklist`, {
    method: "PUT",
    body: JSON.stringify({ items }),
  });
}

export function decideTripChecklist(tripId: string, decision: ChecklistDecision, reason: string) {
  return apiFetch<TripChecklistView>(`/api/v1/trips/${tripId}/checklist/decision`, {
    method: "POST",
    body: JSON.stringify({ decision, reason }),
  });
}

export function waiveTripChecklist(tripId: string, reason: string) {
  return apiFetch<TripChecklistView>(`/api/v1/trips/${tripId}/checklist/waiver`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

/** Indicateur de la liste des trajets planifiés (300 au plus). */
export function fetchTripChecklistStates(tripIds: string[]) {
  if (tripIds.length === 0) return Promise.resolve([] as ChecklistStateSummary[]);
  const ids = tripIds.slice(0, 300).map(encodeURIComponent).join(",");
  return apiFetch<ChecklistStateSummary[]>(`/api/v1/trips/checklist-states?tripIds=${ids}`);
}
