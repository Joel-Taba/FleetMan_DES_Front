// Fournisseur simulé de l'équipage du trajet (mode NEXT_PUBLIC_USE_MOCK) : même contrat et mêmes règles
// que le backend, stockage séparé pour ne pas modifier le schéma de la base simulée.
import { crewJoinError, isValidExternalPhone, normalizeExternalName, removalRule, type CrewRole, type TripCrewMember } from "./crew";

const KEY = "fleetman-mock-trip-crew";

type MockDb = {
  drivers: Array<{ userId: string; fleetId: string; firstName?: string | null; lastName?: string | null; phone?: string | null; status: string }>;
  trips: Array<{ id: string; driverId: string; fleetId?: string | null; status: string }>;
};

function load(): TripCrewMember[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as TripCrewMember[]) : [];
  } catch {
    return [];
  }
}

function save(rows: TripCrewMember[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    /* stockage indisponible : rien à faire */
  }
}

const OPEN = ["SCHEDULED", "DEPARTED", "ARRIVED"];

/** Réponse simulée pour une route d'équipage, ou undefined si la route n'en est pas une. */
export function mockTripCrewRequest(method: string, pathname: string, params: URLSearchParams, body: Record<string, unknown>, db: MockDb): unknown {
  const rows = load();
  const name = (d: MockDb["drivers"][number]) => `${d.firstName ?? ""} ${d.lastName ?? ""}`.trim() || "Chauffeur";
  const busyDrivers = () => {
    const open = new Set(db.trips.filter((t) => OPEN.includes(t.status)).map((t) => t.id));
    return new Set(rows.filter((r) => !r.removedAt && r.driverId && open.has(r.tripId)).map((r) => r.driverId as string));
  };
  const candidates = (fleetId: string | null | undefined, exclude: Set<string>) => {
    const busy = busyDrivers();
    db.trips.filter((t) => OPEN.includes(t.status)).forEach((t) => busy.add(t.driverId));
    return db.drivers
      .filter((d) => d.status === "ACTIVE" && (!fleetId || d.fleetId === fleetId) && !exclude.has(d.userId) && !busy.has(d.userId))
      .map((d) => ({ driverId: d.userId, fullName: name(d), phone: d.phone ?? null, canCoDrive: true, coDriveBlocker: null }));
  };

  if (method === "GET" && pathname === "/api/v1/trips/crew/candidates") {
    return candidates(params.get("fleetId"), new Set(params.get("driverId") ? [params.get("driverId") as string] : []));
  }
  if (method === "GET" && pathname === "/api/v1/trips/crew/summary") {
    const ids = new Set(params.getAll("tripIds"));
    const by = new Map<string, TripCrewMember[]>();
    rows.filter((r) => !r.removedAt && ids.has(r.tripId)).forEach((r) => by.set(r.tripId, [...(by.get(r.tripId) ?? []), r]));
    return [...by.entries()].map(([tripId, members]) => ({ tripId, members }));
  }
  if (method === "GET" && pathname === "/api/v1/trips/my-crew") return [];

  const m = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/crew(?:\/(candidates|[^/]+\/remove))?$/);
  if (!m) return undefined;
  const tripId = m[1];
  const trip = db.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error("Trajet introuvable.");
  const current = rows.filter((r) => r.tripId === tripId);

  if (method === "GET" && m[2] === "candidates") {
    const exclude = new Set([trip.driverId, ...current.filter((r) => !r.removedAt && r.driverId).map((r) => r.driverId as string)]);
    return candidates(trip.fleetId, exclude);
  }
  if (method === "GET" && !m[2]) {
    return params.get("history") === "true" ? current : current.filter((r) => !r.removedAt);
  }
  if (method === "POST" && !m[2]) {
    if (trip.status !== "SCHEDULED") throw new Error("L'équipage ne peut être complété que sur un trajet planifié, pas encore parti.");
    const role = String(body.role ?? "").toUpperCase() as CrewRole;
    if (role !== "CO_DRIVER" && role !== "ASSISTANT") throw new Error("Rôle d'équipier inconnu.");
    const driverId = body.driverId ? String(body.driverId) : null;
    const refusal = crewJoinError(current, role, driverId, trip.driverId);
    if (refusal) throw new Error(refusal);
    let fullName: string;
    let phone: string | null;
    if (driverId) {
      const d = db.drivers.find((x) => x.userId === driverId);
      if (!d) throw new Error("Chauffeur introuvable.");
      if (d.fleetId !== trip.fleetId) throw new Error("Cet équipier n'appartient pas à la flotte du trajet.");
      fullName = name(d);
      phone = d.phone ?? null;
    } else {
      const n = normalizeExternalName(String(body.fullName ?? ""));
      if (!n || !isValidExternalPhone(String(body.phone ?? ""))) {
        throw new Error("Pour une personne externe, le nom et un numéro de téléphone valide sont obligatoires.");
      }
      fullName = n;
      phone = String(body.phone).trim();
    }
    const created: TripCrewMember = {
      id: `crew-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tripId, role, driverId, fullName, phone, createdAt: new Date().toISOString(), removedAt: null,
    };
    save([...rows, created]);
    return created;
  }
  if (method === "POST" && m[2]?.endsWith("/remove")) {
    const memberId = m[2].split("/")[0];
    const rule = removalRule(trip.status);
    const reason = body.reason ? String(body.reason).trim() : "";
    if (rule === "closed") throw new Error("L'équipage d'un trajet terminé, annulé ou manqué ne peut plus être modifié.");
    if (rule === "reason" && !reason) throw new Error("Le motif est obligatoire pour retirer un équipier d'un trajet en cours.");
    const target = rows.find((r) => r.id === memberId && r.tripId === tripId && !r.removedAt);
    if (!target) throw new Error("Équipier introuvable sur ce trajet.");
    save(rows.map((r) => (r === target ? { ...r, removedAt: new Date().toISOString(), removalReason: reason || null } : r)));
    return null;
  }
  return undefined;
}
