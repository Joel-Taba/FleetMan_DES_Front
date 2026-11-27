import { tr } from "../i18n-messages";

// Clôture du trajet en deux temps (backend TripClosureController, codes CLO_6xx) :
// le chauffeur déclare son retour (statut RETURN_DECLARED), le gestionnaire valide tel quel,
// corrige puis valide (motif obligatoire) ou demande une correction au chauffeur.

export const RETURN_DECLARED = "RETURN_DECLARED";

export type ReturnSignal = { code: string; message: string };
export type DetailReturn = { detailId: string; returnQuantity: number };

export type CorrectedValues = {
  returnedAt: string;
  returnLocation: string | null;
  returnKmIndex: number;
  returnFuelIndex: number;
  computedDistanceKm: number | null;
  computedFuelConsumed: number | null;
  detailReturns: DetailReturn[];
};

export type DeclarationStatus = "PENDING" | "VALIDATED" | "CORRECTED" | "CORRECTION_REQUESTED";

export type ReturnDeclaration = {
  id: string;
  tripId: string;
  version: number;
  declaredBy: string;
  declaredAt: string;
  returnedAt: string;
  returnLocation: string | null;
  returnLat: number | null;
  returnLng: number | null;
  returnKmIndex: number;
  returnFuelIndex: number;
  dashboardPhotoUrl: string;
  notes: string | null;
  detailReturns: DetailReturn[];
  computedDistanceKm: number | null;
  computedFuelConsumed: number | null;
  gpsDistanceKm: number | null;
  signals: ReturnSignal[];
  status: DeclarationStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  correctedValues: CorrectedValues | null;
};

export type TripClosure = {
  tripId: string;
  tripCode: string | null;
  tripStatus: string;
  departureKmIndex: number | null;
  departureFuelIndex: number | null;
  departedAt: string | null;
  tankCapacity: number | null;
  averageFuelConsumption: number | null;
  refueledLiters: number | null;
  consumptionPer100: number | null;
  awaitingValidation: boolean;
  correctionRequested: boolean;
  current: ReturnDeclaration | null;
  history: ReturnDeclaration[];
};

export type ReturnCorrections = {
  returnedAt?: string;
  returnLocation?: string;
  returnKmIndex?: number;
  returnFuelIndex?: number;
  detailReturns?: DetailReturn[];
};

// ── Règles pures (alignées sur TripReturnRules côté backend) ──────────────────

/** Distance (km) = index retour − index départ ; null si un index manque. */
export function returnDistance(returnKm: number | null | undefined, departureKm: number | null | undefined): number | null {
  if (returnKm == null || departureKm == null) return null;
  return returnKm - departureKm;
}

/** Consommé (L) = départ + pleins pendant le trajet − retour ; null si négatif ou index manquant. */
export function returnFuelConsumed(
  departureFuel: number | null | undefined,
  refueled: number | null | undefined,
  returnFuel: number | null | undefined
): number | null {
  if (departureFuel == null || returnFuel == null) return null;
  const consumed = departureFuel + (refueled ?? 0) - returnFuel;
  return consumed < 0 ? null : consumed;
}

/** L/100 km, null sous 10 km (non significatif). */
export function ratePer100(distanceKm: number | null, consumed: number | null): number | null {
  if (distanceKm == null || consumed == null || distanceKm < 10) return null;
  return Math.round((consumed * 1000) / distanceKm) / 10;
}

export type CorrectionForm = {
  returnDate: string;
  returnTime: string;
  returnLocation: string;
  returnKmIndex: string;
  returnFuelIndex: string;
};

export function correctionFormOf(d: ReturnDeclaration): CorrectionForm {
  return {
    returnDate: d.returnedAt.slice(0, 10),
    returnTime: d.returnedAt.slice(11, 16),
    returnLocation: d.returnLocation ?? "",
    returnKmIndex: String(d.returnKmIndex),
    returnFuelIndex: String(d.returnFuelIndex),
  };
}

/**
 * Champs modifiés par rapport à la déclaration (seuls ceux-là sont envoyés) ; erreur lisible
 * si une valeur saisie est invalide, null si rien n'a changé.
 */
export function buildCorrections(
  form: CorrectionForm,
  d: ReturnDeclaration,
  departureKm: number | null,
  tankCapacity: number | null
): { corrections: ReturnCorrections | null; error?: string } {
  const out: ReturnCorrections = {};
  const km = Number(form.returnKmIndex.replace(",", "."));
  const fuel = Number(form.returnFuelIndex.replace(",", "."));
  if (!Number.isFinite(km) || km < 0) return { corrections: null, error: tr("Index kilométrique invalide.") };
  if (!Number.isFinite(fuel) || fuel < 0) return { corrections: null, error: tr("Index carburant invalide.") };
  if (departureKm != null && km < departureKm) {
    return { corrections: null, error: tr("L'index kilométrique de retour est inférieur à l'index de départ.") };
  }
  if (tankCapacity != null && tankCapacity > 0 && fuel > tankCapacity) {
    return { corrections: null, error: tr("L'index carburant dépasse la capacité du réservoir.") };
  }
  if (km !== Number(d.returnKmIndex)) out.returnKmIndex = km;
  if (fuel !== Number(d.returnFuelIndex)) out.returnFuelIndex = fuel;
  const at = `${form.returnDate}T${form.returnTime.length === 5 ? `${form.returnTime}:00` : form.returnTime}`;
  if (form.returnDate && form.returnTime && at.slice(0, 16) !== d.returnedAt.slice(0, 16)) out.returnedAt = at;
  const location = form.returnLocation.trim();
  if (location && location !== (d.returnLocation ?? "")) out.returnLocation = location;
  return { corrections: Object.keys(out).length ? out : null };
}

export function declarationStatusLabel(status: DeclarationStatus): string {
  const map: Record<DeclarationStatus, string> = {
    PENDING: "En attente de validation",
    VALIDATED: "Validé",
    CORRECTED: "Corrigé et validé",
    CORRECTION_REQUESTED: "Correction demandée",
  };
  return tr(map[status] ?? status);
}

/** Valeurs retenues : corrigées si le gestionnaire a corrigé, sinon déclarées. */
export function retainedValues(d: ReturnDeclaration) {
  const c = d.correctedValues;
  return {
    returnedAt: c?.returnedAt ?? d.returnedAt,
    returnLocation: c?.returnLocation ?? d.returnLocation,
    returnKmIndex: c?.returnKmIndex ?? d.returnKmIndex,
    returnFuelIndex: c?.returnFuelIndex ?? d.returnFuelIndex,
    computedDistanceKm: c?.computedDistanceKm ?? d.computedDistanceKm,
    computedFuelConsumed: c?.computedFuelConsumed ?? d.computedFuelConsumed,
  };
}

export function isReturnToValidate(trip: { status: string }) {
  return trip.status === RETURN_DECLARED;
}

const SIGNAL_LABELS: Record<string, string> = {
  DISTANCE_BELOW_GPS: "Distance déclarée nettement inférieure au tracé GPS",
  DISTANCE_ABOVE_GPS: "Distance déclarée nettement supérieure au tracé GPS",
  CONSUMPTION_HIGH: "Consommation au-dessus de la norme du véhicule",
  CONSUMPTION_LOW: "Consommation très en dessous de la norme du véhicule",
  CONSUMPTION_WITHOUT_DISTANCE: "Carburant consommé sans distance parcourue",
};

/** Libellé traduit d'un signal (le message détaillé du serveur reste en français). */
export function signalLabel(signal: ReturnSignal): string {
  const key = SIGNAL_LABELS[signal.code];
  return key ? tr(key) : signal.message;
}
