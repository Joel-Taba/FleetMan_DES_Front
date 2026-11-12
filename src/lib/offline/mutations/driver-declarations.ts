import { getCurrentUser } from "@/lib/auth/session";
import {
  createFuelRechargeOfflineAware,
  createIncidentOfflineAware,
  type CreateIncidentInput,
  createMaintenanceOfflineAware,
} from "@/lib/offline/mutations/operations-mutations";
import { findMyDriverProfileFromCache } from "@/lib/offline/driver-lookup";
import { executeOfflineMutation } from "@/lib/offline/mutations/helpers";
import { getEntity, upsertEntity } from "@/lib/offline/repositories/entity-store";
import type { ApiVehicle } from "@/lib/api/types/manager";
import { tr } from "@/lib/i18n-messages";

async function resolveDriverContext() {
  const user = getCurrentUser();
  if (!user?.id) {
    throw new Error(tr("Session chauffeur introuvable."));
  }

  const cachedProfile = await findMyDriverProfileFromCache(user.id);
  const vehicleId = cachedProfile?.assignedVehicleId;
  if (!vehicleId) {
    throw new Error(tr("Aucun véhicule assigné : impossible d'enregistrer la déclaration."));
  }

  return { driverId: user.id, vehicleId };
}

export async function declareIncidentOfflineAware(body: Omit<CreateIncidentInput, "vehicleId" | "driverId" | "reportedBy">) {
  const { driverId, vehicleId } = await resolveDriverContext();
  return createIncidentOfflineAware({ ...body, vehicleId, driverId, reportedBy: driverId });
}

export async function declareFuelOfflineAware(body: {
  liters: number;
  amount: number;
  station?: string;
  odometer?: number;
  latitude?: number;
  longitude?: number;
  receipt?: { fileUrl: string; originalName?: string; mimeType?: string };
}) {
  const { driverId, vehicleId } = await resolveDriverContext();
  // Le serveur attribue le plein au chauffeur connecté ; le relevé, la position et le ticket
  // accompagnent la déclaration jusqu'au gestionnaire.
  return createFuelRechargeOfflineAware({
    quantity: body.liters,
    price: body.amount,
    vehicleId,
    driverId,
    stationName: body.station,
    odometerKm: body.odometer,
    latitude: body.latitude,
    longitude: body.longitude,
    receiptUrl: body.receipt?.fileUrl,
    receiptName: body.receipt?.originalName,
    receiptMime: body.receipt?.mimeType,
  });
}

export async function declareMaintenanceOfflineAware(body: {
  subject?: string;
  type: string;
  description: string;
  urgent?: boolean;
  latitude?: number;
  longitude?: number;
}) {
  const { driverId, vehicleId } = await resolveDriverContext();
  return createMaintenanceOfflineAware({
    subject: body.subject?.trim() || body.type,
    report: body.description,
    vehicleId,
    driverId,
    maintenanceType: body.type,
    urgent: body.urgent,
    latitude: body.latitude,
    longitude: body.longitude,
  });
}

export async function updateVehicleOperationalOfflineAware(
  vehicleId: string,
  updates: Record<string, unknown>
): Promise<void> {
  const existing = await getEntity<ApiVehicle>("vehicle", vehicleId);
  await executeOfflineMutation({
    method: "PATCH",
    path: `/api/v1/vehicles/${vehicleId}/operational`,
    body: updates,
    entityType: "vehicle",
    clientEntityId: vehicleId,
    entityExtras: existing ? { fleetId: existing.fleetId } : undefined,
    beforeOffline: async () => {
      if (existing) {
        await upsertEntity(
          "vehicle",
          vehicleId,
          {
            ...existing,
            operationalParameters: {
              ...(existing.operationalParameters ?? {}),
              ...updates,
            },
          },
          { fleetId: existing.fleetId }
        );
      }
    },
  });
}
