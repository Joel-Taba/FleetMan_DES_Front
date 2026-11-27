/** Trajets répétés : dupliquer, répéter sur plusieurs dates, séries, modèles de trajet. */
import { apiFetch } from "@/lib/api/mock-wrapper";
import type {
  CancelReport,
  RepeatReport,
  RepeatRequest,
  SeriesView,
  TemplateView,
  TripTemplateView,
} from "@/lib/trips/repeat";

function slotQuery(startDate?: string, startTime?: string) {
  const q = new URLSearchParams();
  if (startDate) q.set("startDate", startDate);
  if (startTime) q.set("startTime", startTime.length === 5 ? `${startTime}:00` : startTime);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Trame d'un trajet ; avec une date, le véhicule et le chauffeur proposés sont re-vérifiés. */
export function fetchTripBlueprint(tripId: string, startDate?: string, startTime?: string) {
  return apiFetch<TripTemplateView>(`/api/v1/trips/${tripId}/template${slotQuery(startDate, startTime)}`);
}

export function repeatTrip(tripId: string, body: RepeatRequest) {
  return apiFetch<RepeatReport>(`/api/v1/trips/${tripId}/repeat`, { method: "POST", body: JSON.stringify(body) });
}

export function fetchTripSeries(tripId: string) {
  return apiFetch<SeriesView>(`/api/v1/trips/${tripId}/series`);
}

export function cancelUpcomingSeries(seriesId: string, reason: string) {
  return apiFetch<CancelReport>(`/api/v1/trips/series/${seriesId}/cancel-upcoming`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function fetchTripTemplates(fleetId?: string) {
  return apiFetch<TemplateView[]>(`/api/v1/trip-templates${fleetId ? `?fleetId=${encodeURIComponent(fleetId)}` : ""}`);
}

export function fetchTripTemplate(id: string, startDate?: string, startTime?: string) {
  return apiFetch<TemplateView>(`/api/v1/trip-templates/${id}${slotQuery(startDate, startTime)}`);
}

export function createTripTemplate(sourceTripId: string, name: string) {
  return apiFetch<TemplateView>(`/api/v1/trip-templates`, { method: "POST", body: JSON.stringify({ sourceTripId, name }) });
}

export function renameTripTemplate(id: string, name: string) {
  return apiFetch<TemplateView>(`/api/v1/trip-templates/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });
}

export function deleteTripTemplate(id: string) {
  return apiFetch<void>(`/api/v1/trip-templates/${id}`, { method: "DELETE" });
}
