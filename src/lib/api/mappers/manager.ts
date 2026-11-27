import type { ApiDriver, ApiTrip, ApiVehicle, FleetResponse } from "@/lib/api/types/manager";
import { tr } from "@/lib/i18n-messages";
import { appLocale } from "@/lib/i18n-messages";

/**
 * Cycle de vie (même règle que le backend, VehicleLifecycle) : disponible, en trajet
 * (automatique), en maintenance, immobilisé (motif obligatoire), retiré du parc (définitif).
 */
export type UiVehicleStatus = "IN_SERVICE" | "ON_TRIP" | "MAINTENANCE" | "IMMOBILIZED" | "RETIRED";

export const VEHICLE_STATUS_UI: Record<UiVehicleStatus, { label: string; variant: "success" | "warning" | "default" | "destructive" | "outline"; color: string }> = {
  IN_SERVICE: { label: "Disponible", variant: "success", color: "#22c55e" },
  ON_TRIP: { label: "En trajet", variant: "default", color: "#3b82f6" },
  MAINTENANCE: { label: "En maintenance", variant: "warning", color: "#f59e0b" },
  IMMOBILIZED: { label: "Immobilisé", variant: "destructive", color: "#ef4444" },
  RETIRED: { label: "Retiré du parc", variant: "outline", color: "#94a3b8" },
};

export function mapVehicleStatus(status: string): UiVehicleStatus {
  switch (status?.toUpperCase()) {
    case "AVAILABLE":
      return "IN_SERVICE";
    case "ON_TRIP":
      return "ON_TRIP";
    case "MAINTENANCE":
      return "MAINTENANCE";
    case "RETIRED":
      return "RETIRED";
    default:
      return "IMMOBILIZED";
  }
}

/** Un véhicule peut-il être engagé (trajet, affectation, véhicule attitré) ? */
export function isVehicleDispatchable(status: string | null | undefined): boolean {
  return !status || status === "AVAILABLE" || status === "ON_TRIP";
}

export function fleetNameById(fleets: FleetResponse[], fleetId: string) {
  return fleets.find((f) => f.id === fleetId)?.name ?? "-";
}

export function vehiclePlateById(vehicles: ApiVehicle[], vehicleId: string | null) {
  if (!vehicleId) return null;
  return vehicles.find((v) => v.id === vehicleId)?.licensePlate ?? null;
}

export function driverLabel(driver: ApiDriver) {
  const name = driverFullName(driver);
  if (name) return name;
  return `Permis ${driver.licenceNumber}`;
}

export function driverFullName(driver: ApiDriver) {
  const parts = [driver.firstName, driver.lastName].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

export function driverInitials(driver: ApiDriver) {
  if (driver.firstName && driver.lastName) {
    return `${driver.firstName[0]}${driver.lastName[0]}`.toUpperCase();
  }
  const parts = driver.licenceNumber.replace(/[^A-Za-z0-9]/g, "").slice(0, 2);
  return parts.toUpperCase() || "CH";
}

export function formatTripDateTime(date: string, time: string | null) {
  if (!date) return "-";
  const t = time ? time.slice(0, 5) : "";
  return `${new Date(date).toLocaleDateString(appLocale())}${t ? ` ${t}` : ""}`;
}

/** Distance affichable (odomètre retour − départ, ou legacy GPS). */
export function tripDisplayDistance(trip: ApiTrip): number | null {
  const raw = trip.computedDistanceKm ?? trip.distanceKm;
  if (raw == null || Number.isNaN(Number(raw))) return null;
  const km = Number(raw);
  return km >= 0 ? km : null;
}

export function formatTripDistance(trip: ApiTrip): string {
  const km = tripDisplayDistance(trip);
  return km != null ? `${km} km` : "-";
}

export function formatDateTime(iso: string | null) {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(appLocale(), {
    day: "2-digit",
    month: "short",
    // Année affichée hors de l'année en cours (un poste de 2027 ne doit pas passer pour cette année).
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(iso: string) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  const format = new Intl.RelativeTimeFormat(appLocale(), { numeric: "auto" });
  if (mins < 60) return format.format(-mins, "minute");
  const hours = Math.floor(mins / 60);
  if (hours < 24) return format.format(-hours, "hour");
  return format.format(-Math.floor(hours / 24), "day");
}

export function tripStatusLabel(status: string) {
  const map: Record<string, string> = {
    SCHEDULED: "Créé",
    DEPARTED: "En cours",
    ARRIVED: "Livraisons terminées",
    RETURN_DECLARED: "Retour à valider",
    MISSED: "Manqué",
    ONGOING: "En cours",
    COMPLETED: "Terminé",
    CANCELLED: "Annulé",
  };
  return tr(map[status] ?? status);
}

export function tripStatusBadgeVariant(
  status: string
): "default" | "success" | "muted" | "warning" | "destructive" {
  switch (status) {
    case "DEPARTED":
    case "ARRIVED":
    case "ONGOING":
      return "warning";
    case "MISSED":
      return "destructive";
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "destructive";
    case "SCHEDULED":
    case "RETURN_DECLARED":
      return "default";
    default:
      return "muted";
  }
}

export function ongoingTrips(trips: ApiTrip[]) {
  return trips.filter((t) => t.status === "DEPARTED" || t.status === "ARRIVED" || t.status === "ONGOING");
}

export function scheduledTrips(trips: ApiTrip[]) {
  return trips.filter((t) => t.status === "SCHEDULED");
}

export function openTrips(trips: ApiTrip[]) {
  return trips.filter((t) => t.status === "DEPARTED" || t.status === "ARRIVED");
}

/** Retours déclarés par le chauffeur, en attente de validation du gestionnaire. */
export function returnsToValidate(trips: ApiTrip[]) {
  return trips.filter((t) => t.status === "RETURN_DECLARED");
}

export function completedTrips(trips: ApiTrip[]) {
  return trips.filter((t) => t.status === "COMPLETED" || t.status === "CANCELLED" || t.status === "MISSED");
}

export function vehicleMileage(v: ApiVehicle) {
  return (
    v.operationalParameters?.odometerReading ??
    v.operationalParameters?.mileage ??
    0
  );
}

export function vehicleFuelPct(v: ApiVehicle) {
  const level = v.operationalParameters?.fuelLevel;
  if (!level) return 0;
  const n = parseFloat(level.replace("%", ""));
  return Number.isFinite(n) ? n : 0;
}
