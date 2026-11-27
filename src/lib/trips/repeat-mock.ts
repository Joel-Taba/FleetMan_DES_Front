/**
 * Fournisseur simulé : trajets répétés (trame, répétition, séries, modèles), aligné sur le backend.
 * Appelé en tête de chaque méthode de MockApiProvider ; renvoie NOT_HANDLED pour les autres routes.
 */
import type { ApiTrip } from "@/lib/api/types/manager";
import {
  blueprintFromTrip,
  blueprintSlot,
  blueprintToCreateBody,
  cleanTemplateName,
  expandRepeatDates,
  isUpcomingSeriesTrip,
  type RepeatOccurrence,
  type RepeatRequest,
  type ResourceCheck,
  type TemplateView,
  type TripBlueprint,
} from "./repeat";

export const NOT_HANDLED = Symbol("not-handled");

type MockTrip = ApiTrip & { seriesId?: string | null };
type MockDbLike = {
  trips: MockTrip[];
  vehicles: Array<{ id: string; status?: string; fleetId?: string | null }>;
  drivers: Array<{ userId: string; status?: string }>;
  fleets?: Array<{ id: string; name?: string }>;
  tripTemplates?: TemplateView[];
};

export type RepeatMockContext = {
  db: MockDbLike;
  persist: () => void;
  /** Création d'un trajet par le fournisseur simulé (mêmes contrôles de créneau). */
  createTrip: (body: Record<string, unknown>) => Promise<unknown>;
};

const nowLocal = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

function findTrip(db: MockDbLike, id: string): MockTrip {
  const t = db.trips.find((x) => x.id === id);
  if (!t) throw new Error("Trajet introuvable.");
  return t;
}

function check(db: MockDbLike, bp: TripBlueprint, date: string | null, time: string | null): ResourceCheck | null {
  if (!date) return null;
  const { start, end } = blueprintSlot(bp, date, time);
  const vehicle = db.vehicles.find((v) => v.id === bp.vehicleId);
  const driver = db.drivers.find((d) => d.userId === bp.driverId);
  const overlaps = (pred: (t: MockTrip) => boolean) =>
    db.trips.some((t) => pred(t) && ["SCHEDULED", "DEPARTED", "ARRIVED"].includes(t.status) &&
      `${t.startDate}T${t.startTime}` < end && (t.scheduledReturnDatetime ?? "9999") > start);
  const vehicleOk = !!vehicle && (vehicle.status === "AVAILABLE" || vehicle.status === "ON_TRIP") && !overlaps((t) => t.vehicleId === bp.vehicleId);
  const driverOk = !!driver && driver.status === "ACTIVE" && !overlaps((t) => t.driverId === bp.driverId);
  return {
    startDate: start.slice(0, 10),
    startTime: start.slice(11),
    scheduledReturn: end,
    vehicleId: bp.vehicleId,
    vehicleAvailable: vehicleOk,
    vehicleIssue: vehicleOk ? null : "Le véhicule proposé n'est pas libre sur ce créneau (déjà engagé, en maintenance, immobilisé, non conforme ou hors de la flotte) : choisissez-en un autre.",
    driverId: bp.driverId,
    driverAvailable: driverOk,
    driverIssue: driverOk ? null : "Le chauffeur proposé n'est pas libre sur ce créneau (déjà engagé, absent, permis ou dossier non conforme, ou hors de la flotte) : choisissez-en un autre.",
  };
}

function blueprintOf(trip: MockTrip): TripBlueprint {
  const bp = blueprintFromTrip(trip);
  if (!bp.stops.length) throw new Error("Ce trajet n'a ni arrêt ni destination : il ne peut pas servir de trame.");
  return bp;
}

export async function handleRepeatMock(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  pathname: string,
  params: URLSearchParams,
  body: Record<string, unknown> | undefined,
  ctx: RepeatMockContext
): Promise<unknown> {
  const { db } = ctx;
  const templates = (db.tripTemplates ??= []);
  let m: RegExpMatchArray | null;

  if (method === "GET" && (m = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/template$/))) {
    const trip = findTrip(db, m[1]);
    const bp = blueprintOf(trip);
    return { sourceTripId: trip.id, sourceTripCode: trip.tripCode, sourceStatus: trip.status, fleetId: trip.fleetId, content: bp, resourceCheck: check(db, bp, params.get("startDate"), params.get("startTime")) };
  }

  if (method === "POST" && (m = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/repeat$/))) {
    const source = findTrip(db, m[1]);
    const bp = blueprintOf(source);
    const req = (body ?? {}) as RepeatRequest;
    if (req.keepResources === false) throw new Error("Un trajet exige un véhicule et un chauffeur : la répétition garde ceux du trajet d'origine.");
    const dates = expandRepeatDates(req);
    const seriesId = `series-${Date.now()}`;
    const now = nowLocal();
    const occurrences: RepeatOccurrence[] = [];
    for (const date of dates) {
      const { start } = blueprintSlot(bp, date, req.startTime);
      const base = { date: start.slice(0, 10), startTime: start.slice(11) };
      if (start <= now) {
        occurrences.push({ ...base, outcome: "REFUSED", code: "REC_811", reason: "Date et heure déjà passées." });
        continue;
      }
      try {
        // Le simulateur exige des relevés à la planification : 0 (le serveur réel n'en copie aucun).
        const created = (await ctx.createTrip({ ...blueprintToCreateBody(bp, date, req.startTime, source.fleetId), departureKmIndex: 0, departureFuelIndex: 0 })) as MockTrip;
        const stored = db.trips.find((t) => t.id === created.id);
        if (stored) stored.seriesId = seriesId;
        occurrences.push({ ...base, outcome: "CREATED", tripId: created.id, tripCode: created.tripCode ?? null });
      } catch (e) {
        occurrences.push({ ...base, outcome: "REFUSED", reason: e instanceof Error ? e.message : "Trajet non créé." });
      }
    }
    ctx.persist();
    const created = occurrences.filter((o) => o.outcome === "CREATED").length;
    return { seriesId: created ? seriesId : null, requested: occurrences.length, created, refused: occurrences.length - created, occurrences };
  }

  if (method === "GET" && (m = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/series$/))) {
    const trip = findTrip(db, m[1]);
    if (!trip.seriesId) return { seriesId: null, trips: [], upcoming: 0 };
    const list = db.trips
      .filter((t) => t.seriesId === trip.seriesId)
      .map((t) => ({ id: t.id, tripCode: t.tripCode, status: t.status, startDate: t.startDate, startTime: t.startTime }))
      .sort((a, b) => `${a.startDate}${a.startTime}`.localeCompare(`${b.startDate}${b.startTime}`));
    const now = nowLocal();
    return { seriesId: trip.seriesId, trips: list, upcoming: list.filter((t) => isUpcomingSeriesTrip(t, now)).length };
  }

  if (method === "POST" && (m = pathname.match(/^\/api\/v1\/trips\/series\/([^/]+)\/cancel-upcoming$/))) {
    const reason = String(body?.reason ?? "").trim();
    if (!reason) throw new Error("Le motif de l'annulation est obligatoire.");
    const now = nowLocal();
    const targets = db.trips.filter((t) => t.seriesId === m![1] && isUpcomingSeriesTrip(t, now));
    targets.forEach((t) => {
      t.status = "CANCELLED";
      t.cancelReason = reason;
    });
    ctx.persist();
    return { seriesId: m[1], cancelled: targets.length, failed: 0, trips: targets.map((t) => ({ tripId: t.id, tripCode: t.tripCode, startDate: t.startDate, outcome: "CANCELLED" })) };
  }

  if (pathname === "/api/v1/trip-templates") {
    if (method === "GET") {
      const fleetId = params.get("fleetId");
      return templates.filter((t) => !fleetId || t.fleetId === fleetId).sort((a, b) => a.name.localeCompare(b.name));
    }
    if (method === "POST") {
      const name = cleanTemplateName(String(body?.name ?? ""));
      if (!name) throw new Error("Le nom du modèle est obligatoire (80 caractères au plus).");
      const trip = findTrip(db, String(body?.sourceTripId ?? ""));
      if (templates.some((t) => t.fleetId === trip.fleetId && t.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("Un modèle porte déjà ce nom dans cette flotte.");
      }
      const now = new Date().toISOString();
      const tpl: TemplateView = {
        id: `tpl-${Date.now()}`,
        fleetId: trip.fleetId ?? "",
        fleetName: db.fleets?.find((f) => f.id === trip.fleetId)?.name ?? null,
        name,
        content: blueprintOf(trip),
        sourceTripId: trip.id,
        createdAt: now,
        updatedAt: now,
        canEdit: true,
      };
      templates.push(tpl);
      ctx.persist();
      return tpl;
    }
  }

  if ((m = pathname.match(/^\/api\/v1\/trip-templates\/([^/]+)$/))) {
    const tpl = templates.find((t) => t.id === m![1]);
    if (!tpl) throw new Error("Modèle de trajet introuvable.");
    if (method === "GET") return { ...tpl, resourceCheck: check(db, tpl.content, params.get("startDate"), params.get("startTime")) };
    if (method === "PATCH") {
      const name = cleanTemplateName(String(body?.name ?? ""));
      if (!name) throw new Error("Le nom du modèle est obligatoire (80 caractères au plus).");
      if (templates.some((t) => t.id !== tpl.id && t.fleetId === tpl.fleetId && t.name.toLowerCase() === name.toLowerCase())) {
        throw new Error("Un modèle porte déjà ce nom dans cette flotte.");
      }
      tpl.name = name;
      tpl.updatedAt = new Date().toISOString();
      ctx.persist();
      return tpl;
    }
    if (method === "DELETE") {
      db.tripTemplates = templates.filter((t) => t.id !== tpl.id);
      ctx.persist();
      return undefined;
    }
  }

  return NOT_HANDLED;
}
