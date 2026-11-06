import { apiFetch, ApiError } from "@/lib/api/mock-wrapper";
import type { ApiDriver, ApiVehicle, PageResponse, VehicleDocumentResponse } from "@/lib/api/types/manager";

/** Raison pour laquelle le chauffeur exploite le véhicule. */
export type OperatedVehicleReason = "REGULAR" | "TRIP" | "SHIFT";

export type OperatedVehicle = {
  vehicleId: string;
  licensePlate: string;
  label: string | null;
  reasons: OperatedVehicleReason[];
};

/** Endpoint pas encore déployé côté back : on retombe sur le véhicule attitré. */
function isMissingEndpoint(err: unknown) {
  if (!(err instanceof ApiError)) return true;
  return err.status === 404 || err.status === 405 || err.status === 501;
}

async function regularVehicleOf(driver: ApiDriver | null): Promise<OperatedVehicle[]> {
  const vehicleId = driver?.assignedVehicleId;
  if (!vehicleId) return [];
  let vehicle: ApiVehicle | null = null;
  try {
    vehicle = await apiFetch<ApiVehicle>(`/api/v1/vehicles/${vehicleId}`);
  } catch {
    vehicle = null;
  }
  const label = vehicle ? [vehicle.brand, vehicle.model].filter(Boolean).join(" ") : driver?.assignedVehicleLabel ?? null;
  return [
    {
      vehicleId,
      licensePlate: vehicle?.licensePlate ?? driver?.assignedVehicleLabel ?? vehicleId.slice(0, 8),
      label: label || null,
      reasons: ["REGULAR"],
    },
  ];
}

/**
 * Véhicules que le chauffeur exploite (attitré, trajet en cours, poste du jour).
 * GET /api/v1/drivers/me/vehicles ; à défaut (404/405), le véhicule attitré du profil.
 */
export async function fetchMyOperatedVehicles(driver: ApiDriver | null): Promise<OperatedVehicle[]> {
  try {
    const list = await apiFetch<OperatedVehicle[] | null>("/api/v1/drivers/me/vehicles");
    if (!Array.isArray(list)) return regularVehicleOf(driver);
    return list.map((v) => ({ ...v, label: v.label ?? null, reasons: v.reasons ?? [] }));
  } catch (err) {
    if (isMissingEndpoint(err)) return regularVehicleOf(driver);
    throw err;
  }
}

/** Pièces en vigueur d'un véhicule exploité par le chauffeur. */
export async function fetchVehiclePapersInForce(vehicleId: string): Promise<VehicleDocumentResponse[]> {
  const page = await apiFetch<PageResponse<VehicleDocumentResponse> | VehicleDocumentResponse[]>(
    `/api/v1/vehicles/${vehicleId}/documents?page=0&size=100`
  );
  const docs = Array.isArray(page) ? page : page?.content ?? [];
  return docs.filter((d) => {
    if (d.current === false) return false;
    if (d.current === true) return true;
    // Anciennes réponses sans `current` : on écarte remplacées, archivées et dépôts non validés.
    return !["REPLACED", "ARCHIVED", "PENDING", "REJECTED"].includes(d.status);
  });
}
