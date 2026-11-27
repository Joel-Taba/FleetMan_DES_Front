import {
  RETURN_DECLARED,
  returnDistance,
  returnFuelConsumed,
  ratePer100,
  type CorrectedValues,
  type ReturnCorrections,
  type ReturnDeclaration,
  type TripClosure,
} from "./closure";

// Fournisseur simulé de la clôture en deux temps : mêmes règles que le backend (TripClosureService),
// déclarations rangées à côté de la base simulée (clé localStorage propre).

type MockTrip = {
  id: string;
  tripCode?: string | null;
  status: string;
  driverId: string;
  vehicleId: string;
  startDate?: string | null;
  startTime?: string | null;
  endDate?: string | null;
  endTime?: string | null;
  returnLocation?: string | null;
  departureKmIndex?: number | null;
  departureFuelIndex?: number | null;
  returnKmIndex?: number | null;
  returnFuelIndex?: number | null;
  computedDistanceKm?: number | null;
  computedFuelConsumed?: number | null;
  distanceKm?: number | null;
};

const KEY = "fleetman-mock-trip-closures";
let memory: Record<string, ReturnDeclaration[]> = {};

function load(): Record<string, ReturnDeclaration[]> {
  try {
    if (typeof window === "undefined") return memory;
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, ReturnDeclaration[]>) : memory;
  } catch {
    return memory;
  }
}

function save(all: Record<string, ReturnDeclaration[]>) {
  memory = all;
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* stockage indisponible : mémoire seule */
  }
}

/** Trajet simulé passé RETURN_DECLARED sans déclaration : on en reconstitue une depuis ses relevés. */
function declarationsOf(trip: MockTrip): ReturnDeclaration[] {
  const all = load();
  const list = all[trip.id];
  if (list?.length) return list;
  if (trip.status !== RETURN_DECLARED) return [];
  const km = trip.returnKmIndex ?? trip.departureKmIndex ?? 0;
  const fuel = trip.returnFuelIndex ?? trip.departureFuelIndex ?? 0;
  const distance = returnDistance(km, trip.departureKmIndex);
  const d: ReturnDeclaration = {
    id: `decl-${trip.id}`,
    tripId: trip.id,
    version: 1,
    declaredBy: trip.driverId,
    declaredAt: new Date().toISOString().slice(0, 19),
    returnedAt: `${trip.endDate ?? new Date().toISOString().slice(0, 10)}T${(trip.endTime ?? "18:00:00").slice(0, 8)}`,
    returnLocation: trip.returnLocation ?? null,
    returnLat: null,
    returnLng: null,
    returnKmIndex: km,
    returnFuelIndex: fuel,
    dashboardPhotoUrl: "",
    notes: null,
    detailReturns: [],
    computedDistanceKm: distance,
    computedFuelConsumed: returnFuelConsumed(trip.departureFuelIndex, 0, fuel),
    gpsDistanceKm: null,
    signals: [],
    status: "PENDING",
    reviewedBy: null,
    reviewedAt: null,
    reviewReason: null,
    correctedValues: null,
  };
  all[trip.id] = [d];
  save(all);
  return all[trip.id];
}

export function mockTripClosure(trip: MockTrip): TripClosure {
  const history = declarationsOf(trip);
  const current = history[0] ?? null;
  const distance = current ? current.correctedValues?.computedDistanceKm ?? current.computedDistanceKm : null;
  const consumed = current ? current.correctedValues?.computedFuelConsumed ?? current.computedFuelConsumed : null;
  return {
    tripId: trip.id,
    tripCode: trip.tripCode ?? null,
    tripStatus: trip.status,
    departureKmIndex: trip.departureKmIndex ?? null,
    departureFuelIndex: trip.departureFuelIndex ?? null,
    departedAt: trip.startDate ? `${trip.startDate}T${(trip.startTime ?? "00:00:00").slice(0, 8)}` : null,
    tankCapacity: null,
    averageFuelConsumption: null,
    refueledLiters: 0,
    consumptionPer100: ratePer100(distance, consumed),
    awaitingValidation: current?.status === "PENDING",
    correctionRequested: current?.status === "CORRECTION_REQUESTED",
    current,
    history,
  };
}

function pending(trip: MockTrip): ReturnDeclaration {
  const d = trip.status === RETURN_DECLARED ? declarationsOf(trip).find((x) => x.status === "PENDING") : undefined;
  if (!d) throw new Error("Aucun retour déclaré en attente de validation pour ce trajet.");
  return d;
}

function store(trip: MockTrip, d: ReturnDeclaration) {
  const all = load();
  all[trip.id] = (all[trip.id] ?? []).map((x) => (x.id === d.id ? d : x));
  save(all);
}

export function mockValidateReturn(trip: MockTrip, body: { corrections?: ReturnCorrections; reason?: string }) {
  const d = pending(trip);
  const c = body.corrections;
  const reason = body.reason?.trim();
  if (c && !reason) throw new Error("Le motif est obligatoire.");
  const km = c?.returnKmIndex ?? d.returnKmIndex;
  const fuel = c?.returnFuelIndex ?? d.returnFuelIndex;
  if (trip.departureKmIndex != null && km < trip.departureKmIndex) {
    throw new Error("L'index kilométrique de retour est inférieur à l'index de départ.");
  }
  const distance = returnDistance(km, trip.departureKmIndex);
  const consumed = returnFuelConsumed(trip.departureFuelIndex, 0, fuel);
  const corrected: CorrectedValues | null = c
    ? {
        returnedAt: c.returnedAt ?? d.returnedAt,
        returnLocation: c.returnLocation ?? d.returnLocation,
        returnKmIndex: km,
        returnFuelIndex: fuel,
        computedDistanceKm: distance,
        computedFuelConsumed: consumed,
        detailReturns: c.detailReturns ?? d.detailReturns,
      }
    : null;
  store(trip, {
    ...d,
    status: c ? "CORRECTED" : "VALIDATED",
    reviewedAt: new Date().toISOString().slice(0, 19),
    reviewReason: reason ?? null,
    correctedValues: corrected,
  });
  const at = corrected?.returnedAt ?? d.returnedAt;
  trip.status = "COMPLETED";
  trip.endDate = at.slice(0, 10);
  trip.endTime = at.slice(11, 19);
  trip.returnLocation = corrected?.returnLocation ?? d.returnLocation;
  trip.returnKmIndex = km;
  trip.returnFuelIndex = fuel;
  trip.computedDistanceKm = distance;
  trip.distanceKm = distance;
  trip.computedFuelConsumed = consumed;
  return mockTripClosure(trip);
}

export function mockRequestReturnCorrection(trip: MockTrip, body: { reason?: string }) {
  const d = pending(trip);
  const reason = body.reason?.trim();
  if (!reason) throw new Error("Le motif est obligatoire.");
  store(trip, { ...d, status: "CORRECTION_REQUESTED", reviewedAt: new Date().toISOString().slice(0, 19), reviewReason: reason });
  return mockTripClosure(trip);
}

/** Routes simulées : /api/v1/trips/{id}/return-declaration[/validate|/request-correction]. */
export const CLOSURE_PATH = /^\/api\/v1\/trips\/([^/]+)\/return-declaration(?:\/(validate|request-correction))?$/;
