// Géofencing : zones des flottes (appliquées par Geofence aux véhicules en trajet) et alertes reçues.
import { apiFetch } from "@/lib/api/mock-wrapper";
import type { GeofenceZone } from "@/lib/api/manager";

export type { GeofenceZone };

export type GeofenceZoneInput = {
  fleetId?: string;
  name?: string;
  shape?: "CIRCLE" | "POLYGON";
  centerLat?: number | null;
  centerLng?: number | null;
  radiusM?: number | null;
  vertices?: [number, number][];
  alertOn?: "EXIT" | "ENTRY";
};

export type GeofenceAlertKind = "ZONE_EXIT" | "ZONE_ENTRY" | "SPEED" | "OTHER";

export type GeofenceAlert = {
  id: string;
  vehicleId: string | null;
  vehiclePlate: string | null;
  fleetId: string | null;
  tripId: string | null;
  zoneId: string | null;
  kind: GeofenceAlertKind;
  zoneName: string | null;
  severity: string | null;
  triggerValue: string | null;
  message: string;
  duplicate: boolean;
  occurredAt: string;
  readAt: string | null;
};

export type GeofenceServiceStatus = { enabled: boolean; alertMode: string };

export type VehicleTrackingStatus = {
  enabled: boolean;
  tracked: boolean;
  zonesUpToDate: boolean;
  zonesSyncedAt: string | null;
  lastPositionAt: string | null;
  lastError: string | null;
};

const BASE = "/api/v1/geofence";

export function fetchGeofenceStatus() {
  return apiFetch<GeofenceServiceStatus>(`${BASE}/status`);
}

export function fetchZones(fleetId?: string) {
  return apiFetch<GeofenceZone[]>(fleetId ? `${BASE}/zones?fleetId=${encodeURIComponent(fleetId)}` : `${BASE}/zones`);
}

export function createZone(body: GeofenceZoneInput) {
  return apiFetch<GeofenceZone>(`${BASE}/zones`, { method: "POST", body: JSON.stringify(body) });
}

export function updateZone(id: string, body: GeofenceZoneInput) {
  return apiFetch<GeofenceZone>(`${BASE}/zones/${id}`, { method: "PUT", body: JSON.stringify(body) });
}

export function setZoneActive(id: string, value: boolean) {
  return apiFetch<GeofenceZone>(`${BASE}/zones/${id}/active?value=${value}`, { method: "PATCH" });
}

export function deleteZone(id: string) {
  return apiFetch<void>(`${BASE}/zones/${id}`, { method: "DELETE" });
}

export function fetchGeofenceAlerts(params: { fleetId?: string; vehicleId?: string; unreadOnly?: boolean; limit?: number } = {}) {
  const q = new URLSearchParams();
  if (params.fleetId) q.set("fleetId", params.fleetId);
  if (params.vehicleId) q.set("vehicleId", params.vehicleId);
  if (params.unreadOnly) q.set("unreadOnly", "true");
  q.set("limit", String(params.limit ?? 100));
  return apiFetch<GeofenceAlert[]>(`${BASE}/alerts?${q.toString()}`);
}

export function markGeofenceAlertRead(id: string) {
  return apiFetch<void>(`${BASE}/alerts/${id}/read`, { method: "PATCH" });
}

export function markAllGeofenceAlertsRead(fleetId?: string) {
  return apiFetch<{ updated: number }>(
    fleetId ? `${BASE}/alerts/read-all?fleetId=${encodeURIComponent(fleetId)}` : `${BASE}/alerts/read-all`,
    { method: "PATCH" });
}

export function fetchVehicleTracking(vehicleId: string) {
  return apiFetch<VehicleTrackingStatus>(`${BASE}/vehicles/${vehicleId}/tracking`);
}
