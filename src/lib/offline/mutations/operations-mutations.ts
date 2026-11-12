import type {
  FuelRechargeResponse,
  IncidentResponse,
  MaintenanceResponse,
} from "@/lib/api/types/manager";
import { executeOfflineMutation } from "@/lib/offline/mutations/helpers";
import { getEntity, upsertEntity } from "@/lib/offline/repositories/entity-store";
import { tr } from "@/lib/i18n-messages";

export type CreateIncidentInput = {
  type: string;
  description?: string;
  severity?: string;
  estimatedCost?: number;
  vehicleId: string;
  driverId?: string;
  reportedBy?: string;
  /** Date réelle de l'incident, s'il est déclaré après coup. */
  occurredAt?: string;
  vehicleDrivable?: boolean;
  locationLabel?: string;
  latitude?: number;
  longitude?: number;
  injuries?: boolean;
  injuriesCount?: number;
  thirdPartyInvolved?: boolean;
  thirdPartyName?: string;
  thirdPartyPlate?: string;
  thirdPartyInsurer?: string;
  thirdPartyContact?: string;
};

export type CreateMaintenanceInput = {
  subject: string;
  cost?: number;
  report?: string;
  vehicleId: string;
  driverId?: string;
  locationName?: string;
  /** Statut initial (gestionnaire) : PLANNED, IN_PROGRESS ou COMPLETED ; une demande du chauffeur est REQUESTED. */
  status?: string;
  maintenanceType?: string;
  urgent?: boolean;
  plannedAt?: string;
  latitude?: number;
  longitude?: number;
};

export type CreateFuelRechargeInput = {
  quantity: number;
  price: number;
  vehicleId: string;
  stationName?: string;
  driverId?: string;
  odometerKm?: number;
  latitude?: number;
  longitude?: number;
  receiptUrl?: string;
  receiptName?: string;
  receiptMime?: string;
};

export async function createIncidentOfflineAware(
  body: CreateIncidentInput
): Promise<IncidentResponse> {
  if (!body.vehicleId) throw new Error(tr("Le véhicule est obligatoire."));
  return executeOfflineMutation({
    method: "POST",
    path: "/api/v1/operations/incidents",
    body,
    entityType: "incident",
    optimistic: (clientEntityId) => ({
      id: clientEntityId,
      type: body.type,
      description: body.description ?? "",
      severity: body.severity ?? "MEDIUM",
      status: "OPEN",
      incidentDateTime: new Date().toISOString(),
      resolvedAt: null,
      cost: null,
      isCritical: body.severity === "CRITICAL",
      isOpen: true,
      vehicleId: body.vehicleId,
      vehicleRegistration: null,
      driverId: body.driverId ?? null,
      driverFullName: null,
    }),
  });
}

export async function createMaintenanceOfflineAware(
  body: CreateMaintenanceInput
): Promise<MaintenanceResponse> {
  if (!body.vehicleId || !body.subject.trim()) {
    throw new Error(tr("Véhicule et objet sont obligatoires."));
  }
  return executeOfflineMutation({
    method: "POST",
    path: "/api/v1/operations/maintenances",
    body,
    entityType: "maintenance",
    optimistic: (clientEntityId) => ({
      id: clientEntityId,
      subject: body.subject,
      cost: body.cost ?? null,
      dateTime: new Date().toISOString(),
      report: body.report ?? body.locationName ?? null,
      vehicleId: body.vehicleId,
      vehicleRegistration: null,
      driverId: body.driverId ?? null,
      driverFullName: null,
    }),
  });
}

export async function createFuelRechargeOfflineAware(
  body: CreateFuelRechargeInput
): Promise<FuelRechargeResponse> {
  if (!body.vehicleId || body.quantity <= 0 || body.price < 0) {
    throw new Error(tr("Véhicule, quantité et prix sont obligatoires."));
  }
  return executeOfflineMutation({
    method: "POST",
    path: "/api/v1/operations/fuel-recharges",
    body,
    entityType: "fuelRecharge",
    optimistic: (clientEntityId) => ({
      id: clientEntityId,
      quantity: body.quantity,
      price: body.price,
      unitCost: body.quantity > 0 ? body.price / body.quantity : null,
      rechargeDateTime: new Date().toISOString(),
      stationName: body.stationName ?? null,
      vehicleId: body.vehicleId,
      vehicleRegistration: null,
      driverId: null,
      driverFullName: null,
    }),
  });
}
