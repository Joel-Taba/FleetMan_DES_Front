/**
 * Fournisseur simulé de la check-list avant départ : mêmes règles que le backend, données
 * gardées à part dans le navigateur (clé fleetman-mock-trip-checklists) pour ne pas toucher au
 * schéma de la base simulée.
 */
import {
  checklistBlockReason,
  checklistItemLabel,
  checklistOpensAt,
  checklistVerdict,
  evaluateChecklist,
  type ChecklistAnswer,
  type ChecklistDecision,
  type TripChecklist,
  type TripChecklistView,
} from "./checklist";

type MockTrip = {
  id: string;
  vehicleId: string;
  status: string;
  startDate: string;
  startTime?: string | null;
};
type MockVehicle = { id: string; status?: string | null; statusReason?: string | null };
type Stored = { checklists: Record<string, TripChecklist>; waivers: Record<string, { waivedBy: string; waivedAt: string; reason: string }> };

const KEY = "fleetman-mock-trip-checklists";
let memory: Stored = { checklists: {}, waivers: {} };

function load(): Stored {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    if (raw) memory = JSON.parse(raw) as Stored;
  } catch {
    /* stockage indisponible : mémoire seule */
  }
  return memory;
}

function save(s: Stored) {
  memory = s;
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignoré */
  }
}

const nowIso = () => new Date().toISOString().slice(0, 19);

function view(trip: MockTrip, s: Stored): TripChecklistView {
  const c = s.checklists[trip.id] ?? null;
  const w = s.waivers[trip.id] ?? null;
  const v = checklistVerdict(trip.vehicleId, c, Boolean(w));
  const scheduled = trip.status === "SCHEDULED";
  const opensAt = checklistOpensAt(trip.startDate, trip.startTime);
  const block = scheduled ? checklistBlockReason(v.state) : null;
  return {
    tripId: trip.id,
    tripStatus: trip.status,
    tripVehicleId: trip.vehicleId,
    opensAt: opensAt.toISOString().slice(0, 19),
    canFill: scheduled && Date.now() >= opensAt.getTime(),
    state: v.state,
    departureAllowed: !scheduled || v.departureAllowed,
    blockReason: block,
    blockCode: block ? (v.state === "MAJOR_PENDING" ? "CHK_507" : v.state === "VEHICLE_IMMOBILIZED" ? "CHK_508" : "CHK_506") : null,
    waiver: w,
    checklist: c ? { ...c, valid: c.vehicleId === trip.vehicleId } : null,
  };
}

function requireReason(reason: unknown): string {
  const r = typeof reason === "string" ? reason.trim() : "";
  if (r.length < 3 || r.length > 500) throw new Error("Un motif est obligatoire (3 à 500 caractères).");
  return r;
}

function scheduledTrip(trip: MockTrip | undefined): MockTrip {
  if (!trip) throw new Error("Trajet introuvable.");
  if (trip.status !== "SCHEDULED") {
    throw new Error("La check-list ne se remplit, ne se décide et ne se contourne que sur un trajet planifié, avant son départ.");
  }
  return trip;
}

/** Garde du départ simulé (même message que le backend), null si le départ est permis. */
export function mockChecklistDepartureError(trip: MockTrip): string | null {
  const v = view(trip, load());
  return v.departureAllowed ? null : v.blockReason;
}

/** GET : /trips/{id}/checklist et /trips/checklist-states ; undefined si la route ne concerne pas la check-list. */
export function mockChecklistGet(trips: MockTrip[], pathname: string, params: URLSearchParams): unknown {
  if (pathname === "/api/v1/trips/checklist-states") {
    const ids = (params.get("tripIds") ?? "").split(",").filter(Boolean);
    const s = load();
    return trips
      .filter((t) => ids.includes(t.id) && t.status === "SCHEDULED")
      .map((t) => {
        const v = view(t, s);
        return { tripId: t.id, state: v.state, departureAllowed: v.departureAllowed };
      });
  }
  const m = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/checklist$/);
  if (!m) return undefined;
  const trip = trips.find((t) => t.id === m[1]);
  if (!trip) throw new Error("Trajet introuvable.");
  return view(trip, load());
}

/** PUT /trips/{id}/checklist (saisie du gestionnaire en démo). */
export function mockChecklistPut(trips: MockTrip[], pathname: string, body: Record<string, unknown>, actorId = "mock-manager"): unknown {
  const m = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/checklist$/);
  if (!m) return undefined;
  const trip = scheduledTrip(trips.find((t) => t.id === m[1]));
  if (Date.now() < checklistOpensAt(trip.startDate, trip.startTime).getTime()) {
    throw new Error("La check-list ne peut être remplie qu'à partir de 12 h avant le départ prévu.");
  }
  const items = (Array.isArray(body.items) ? body.items : []) as ChecklistAnswer[];
  const evaluation = evaluateChecklist(items);
  if ("error" in evaluation) throw new Error(`Check-list incomplète ou invalide : ${evaluation.error}`);
  const s = load();
  const previous = s.checklists[trip.id];
  s.checklists[trip.id] = {
    id: previous?.id ?? `chk-${Date.now()}`,
    vehicleId: trip.vehicleId,
    valid: true,
    filledBy: actorId,
    filledByRole: "MANAGER",
    filledAt: nowIso(),
    result: evaluation.result,
    decision: null,
    decidedBy: null,
    decidedAt: null,
    decisionReason: null,
    items: items.map((i) => ({
      itemCode: i.itemCode,
      label: checklistItemLabel(i.itemCode),
      status: i.status,
      severity: i.status === "DEFECT" ? i.severity ?? null : null,
      comment: i.comment?.trim() || null,
      photoUrl: i.photoUrl || null,
    })),
  };
  save(s);
  return view(trip, s);
}

/** POST /trips/{id}/checklist/decision et /waiver. */
export function mockChecklistPost(
  trips: MockTrip[],
  vehicles: MockVehicle[],
  pathname: string,
  body: Record<string, unknown>,
  actorId = "mock-manager"
): unknown {
  const decision = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/checklist\/decision$/);
  const waiver = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/checklist\/waiver$/);
  if (!decision && !waiver) return undefined;
  const trip = scheduledTrip(trips.find((t) => t.id === (decision ?? waiver)![1]));
  const reason = requireReason(body.reason);
  const s = load();
  const v = view(trip, s);
  if (decision) {
    const d = String(body.decision ?? "").toUpperCase() as ChecklistDecision;
    if (d !== "AUTHORIZED" && d !== "VEHICLE_IMMOBILIZED") {
      throw new Error("Décision inconnue : AUTHORIZED (départ autorisé) ou VEHICLE_IMMOBILIZED (véhicule immobilisé).");
    }
    if (v.state !== "MAJOR_PENDING") {
      throw new Error("Aucune décision attendue : la check-list valable de ce trajet ne signale pas de défaut grave en attente.");
    }
    if (d === "VEHICLE_IMMOBILIZED") {
      const vehicle = vehicles.find((x) => x.id === trip.vehicleId);
      if (vehicle) {
        if (vehicle.status === "ON_TRIP") throw new Error("Immobilisation impossible : le véhicule est en cours de trajet, attendez son retour.");
        vehicle.status = "IMMOBILIZED";
        vehicle.statusReason = `Check-list avant départ : ${reason}`;
      }
    }
    const c = s.checklists[trip.id];
    s.checklists[trip.id] = { ...c, decision: d, decidedBy: actorId, decidedAt: nowIso(), decisionReason: reason };
  } else {
    if (v.state !== "MISSING" && v.state !== "OUTDATED") {
      throw new Error("Contournement inutile : une check-list valable existe déjà pour ce trajet (un défaut grave se traite par une décision).");
    }
    s.waivers[trip.id] = { waivedBy: actorId, waivedAt: nowIso(), reason };
  }
  save(s);
  return view(trip, s);
}
