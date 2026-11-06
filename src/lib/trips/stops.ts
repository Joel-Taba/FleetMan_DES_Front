import type { ApiTrip, TripStop } from "@/lib/api/types/manager";
import { appLocale } from "@/lib/i18n-messages";

export const STOP_FAILURE_REASONS = ["REFUSED", "ABSENT", "CLOSED", "ADDRESS_NOT_FOUND", "DAMAGED", "NO_TIME", "OTHER"] as const;
export const SHORTAGE_REASONS = ["REFUSED", "DAMAGED", "MISSING", "OTHER"] as const;

export function isStopClosed(stop: Pick<TripStop, "status">) {
  return stop.status === "COMPLETED" || stop.status === "FAILED" || stop.status === "SKIPPED";
}

/** Arrêts clos / total, pour la liste des trajets. */
export function stopProgress(trip: Pick<ApiTrip, "stops">) {
  const stops = trip.stops ?? [];
  return { done: stops.filter(isStopClosed).length, total: stops.length };
}

/** Prochain arrêt à servir : celui où le chauffeur est sur place, sinon le premier en attente. */
export function nextStop(stops: TripStop[]) {
  return stops.find((s) => s.status === "ARRIVED") ?? stops.find((s) => s.status === "PENDING") ?? null;
}

export function stopTime(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString(appLocale(), { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Heure locale sans fuseau (format attendu par le serveur). */
export function localIsoNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function stopBadgeVariant(status: TripStop["status"]): "success" | "warning" | "destructive" | "muted" | "default" {
  if (status === "COMPLETED") return "success";
  if (status === "ARRIVED") return "default";
  if (status === "FAILED") return "destructive";
  if (status === "SKIPPED") return "muted";
  return "warning";
}
