import { tr } from "@/lib/i18n-messages";
export type VehicleCreateInput = {
  fleetId: string;
  vehicleTypeId?: string;
  licensePlate: string;
  brand: string;
  model: string;
  manufacturingYear?: number | null;
  fuelType?: string | null;
  transmissionType?: string | null;
  color?: string;
  vehicleSerialNumber?: string | null;
  tankCapacity?: number | null;
  totalSeatNumber?: number | null;
  averageFuelConsumption?: number | null;
  initialOdometer?: number | null;
};

export type VehicleValidationResult =
  | { ok: true }
  | { ok: false; message: string };

const PLATE_PATTERN = /^[A-Z0-9][A-Z0-9\s-]{2,14}[A-Z0-9]$/;
const MIN_YEAR = 1950;
const MAX_YEAR = new Date().getFullYear() + 1;

/**
 * Mêmes règles que le backend (VehicleService.validateSpecs) : type obligatoire (il fixe la
 * catégorie de permis), carburant et réservoir obligatoires pour un véhicule thermique (le
 * suivi carburant en dépend), valeurs positives et plausibles. `vehicleTypeCode` (ex. TRAILER)
 * n'est connu que si le type a été choisi dans la liste.
 */
export function validateVehicleCreate(input: VehicleCreateInput, vehicleTypeCode?: string | null): VehicleValidationResult {
  if (!input.fleetId?.trim()) {
    return { ok: false, message: tr("La flotte est obligatoire.") };
  }
  if (!input.vehicleTypeId) {
    return { ok: false, message: tr("Le type de véhicule est obligatoire : il détermine la catégorie de permis exigée.") };
  }

  const plate = input.licensePlate?.trim().toUpperCase() ?? "";
  if (!plate) {
    return { ok: false, message: tr("L'immatriculation est obligatoire.") };
  }
  if (!PLATE_PATTERN.test(plate)) {
    return {
      ok: false,
      message: tr("Format d'immatriculation invalide (ex. LT-892-CE)."),
    };
  }

  if (!input.brand?.trim()) {
    return { ok: false, message: tr("La marque est obligatoire.") };
  }
  if (!input.model?.trim()) {
    return { ok: false, message: tr("Le modèle est obligatoire.") };
  }

  const year = input.manufacturingYear;
  if (year != null && (year < MIN_YEAR || year > MAX_YEAR)) {
    return {
      ok: false,
      message: `${tr("L'année doit être comprise entre")} ${MIN_YEAR} ${tr("et")} ${MAX_YEAR}.`,
    };
  }
  return validateVehicleSpecs(input, vehicleTypeCode);
}

export function validateVehicleSpecs(
  input: Pick<VehicleCreateInput, "fuelType" | "tankCapacity" | "totalSeatNumber" | "averageFuelConsumption" | "initialOdometer">,
  vehicleTypeCode?: string | null
): VehicleValidationResult {
  const trailer = ["TRAILER", "LIGHT_TRAILER"].includes(vehicleTypeCode?.toUpperCase() ?? "");
  if (!trailer && !input.fuelType) {
    return { ok: false, message: tr("Le type de carburant est obligatoire.") };
  }
  if (!trailer && input.fuelType !== "ELECTRIC" && input.tankCapacity == null) {
    return { ok: false, message: tr("La capacité du réservoir est obligatoire : elle sert au suivi du carburant.") };
  }
  if (input.tankCapacity != null && (input.tankCapacity <= 0 || input.tankCapacity > 2000)) {
    return { ok: false, message: tr("La capacité du réservoir doit être comprise entre 1 et 2 000 L.") };
  }
  if (input.totalSeatNumber != null && (input.totalSeatNumber <= 0 || input.totalSeatNumber > 120)) {
    return { ok: false, message: tr("Le nombre de places doit être compris entre 1 et 120.") };
  }
  if (input.averageFuelConsumption != null && (input.averageFuelConsumption <= 0 || input.averageFuelConsumption > 100)) {
    return { ok: false, message: tr("La consommation de référence doit être comprise entre 0 et 100 L/100 km.") };
  }
  if (input.initialOdometer != null && input.initialOdometer < 0) {
    return { ok: false, message: tr("Le relevé kilométrique ne peut pas être négatif.") };
  }
  return { ok: true };
}
