/**
 * Trajets répétés : trame d'un trajet (dupliquer, modèles) et dates d'une répétition.
 * Miroir des règles du backend (TripBlueprint, TripRecurrence) pour l'aperçu et le mode simulé.
 * Logique pure, sans dépendance au navigateur.
 */
import type { ApiTrip } from "@/lib/api/types/manager";

export const MAX_OCCURRENCES = 31;
export const MAX_SPAN_DAYS = 92;
export const DEFAULT_DURATION_MINUTES = 240;
export const MAX_TEMPLATE_NAME = 80;

export type BlueprintStop = {
  stopType: "DELIVERY" | "PICKUP";
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  instructions?: string | null;
  /** Minutes après le départ prévu ; null = pas d'heure prévue. */
  offsetMinutes?: number | null;
};

export type BlueprintLine = {
  itemType: "PASSENGER" | "CARGO" | "OTHER";
  description?: string | null;
  quantity: number;
  weight?: number | null;
  stopIndex?: number | null;
};

/** Trame : jamais de relevés ni d'exécution. `extensions` accueille d'autres modules (ex. équipage). */
export type TripBlueprint = {
  version: number;
  departureLocation?: string | null;
  departureLat?: number | null;
  departureLng?: number | null;
  missionObject?: string | null;
  /** "HH:mm:ss" */
  startTime?: string | null;
  durationMinutes: number;
  vehicleId?: string | null;
  driverId?: string | null;
  stops: BlueprintStop[];
  details: BlueprintLine[];
  extensions?: Record<string, unknown>;
};

export type ResourceCheck = {
  startDate: string;
  startTime: string;
  scheduledReturn: string;
  vehicleId?: string | null;
  vehicleAvailable: boolean;
  vehicleIssue?: string | null;
  driverId?: string | null;
  driverAvailable: boolean;
  driverIssue?: string | null;
};

export type TripTemplateView = {
  sourceTripId: string;
  sourceTripCode?: string | null;
  sourceStatus?: string | null;
  fleetId?: string | null;
  content: TripBlueprint;
  resourceCheck?: ResourceCheck | null;
};

export type TemplateView = {
  id: string;
  fleetId: string;
  fleetName?: string | null;
  name: string;
  content: TripBlueprint;
  sourceTripId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  canEdit: boolean;
  resourceCheck?: ResourceCheck | null;
};

export type RepeatRule = "DAILY" | "WEEKDAYS" | "DAYS_OF_WEEK";
export type DayCode = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";
export const DAY_CODES: DayCode[] = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

export type RepeatRequest = {
  dates?: string[];
  rule?: RepeatRule;
  daysOfWeek?: DayCode[];
  from?: string;
  until?: string;
  /** "HH:mm:ss" ; défaut : heure du trajet d'origine. */
  startTime?: string;
  keepResources?: boolean;
};

export type RepeatOccurrence = {
  date: string;
  startTime: string;
  outcome: "CREATED" | "REFUSED";
  tripId?: string | null;
  tripCode?: string | null;
  code?: string | null;
  reason?: string | null;
};

export type RepeatReport = {
  seriesId: string | null;
  requested: number;
  created: number;
  refused: number;
  occurrences: RepeatOccurrence[];
};

export type SeriesTrip = { id: string; tripCode?: string | null; status: string; startDate: string; startTime?: string | null };
export type SeriesView = { seriesId: string | null; sourceTripId?: string | null; trips: SeriesTrip[]; upcoming: number };
export type CancelOutcome = { tripId: string; tripCode?: string | null; startDate: string; outcome: "CANCELLED" | "FAILED"; code?: string | null; reason?: string | null };
export type CancelReport = { seriesId: string; cancelled: number; failed: number; trips: CancelOutcome[] };

// ── Dates locales ("YYYY-MM-DD", "YYYY-MM-DDTHH:mm[:ss]") sans fuseau ─────────

function toUtc(local: string): number {
  const [d, t = "00:00"] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = t.split(":").map(Number);
  return Date.UTC(y, m - 1, day, hh, mm, ss);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19);
}

export function addMinutesLocal(local: string, minutes: number): string {
  return fromUtc(toUtc(local) + minutes * 60_000);
}

export function minutesBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / 60_000);
}

function addDays(day: string, n: number): string {
  return fromUtc(toUtc(day) + n * 86_400_000).slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Jour de la semaine d'une date locale. */
export function dayCodeOf(day: string): DayCode {
  const js = new Date(toUtc(day)).getUTCDay(); // 0 = dimanche
  return DAY_CODES[(js + 6) % 7];
}

function normTime(time?: string | null): string {
  if (!time) return "08:00:00";
  return time.length === 5 ? `${time}:00` : time.slice(0, 8);
}

// ── Trame ────────────────────────────────────────────────────────────────

export function blueprintFromTrip(trip: ApiTrip): TripBlueprint {
  const startTime = normTime(trip.startTime);
  const start = `${trip.startDate}T${startTime}`;
  const duration = trip.scheduledReturnDatetime
    ? Math.max(1, minutesBetween(start, trip.scheduledReturnDatetime))
    : DEFAULT_DURATION_MINUTES;
  const indexOf = new Map<string, number>();
  const stops: BlueprintStop[] = (trip.stops ?? []).map((s, i) => {
    indexOf.set(s.id, i);
    let offset = s.plannedArrival ? Math.max(0, minutesBetween(start, s.plannedArrival)) : null;
    if (offset != null && offset > duration) offset = duration;
    return {
      stopType: s.stopType,
      location: s.location,
      latitude: s.latitude ?? null,
      longitude: s.longitude ?? null,
      contactName: s.contactName ?? null,
      contactPhone: s.contactPhone ?? null,
      instructions: s.instructions ?? null,
      offsetMinutes: offset,
    };
  });
  if (stops.length === 0 && trip.destinationLocation?.trim()) {
    stops.push({ stopType: "DELIVERY", location: trip.destinationLocation, latitude: trip.destinationLat ?? null, longitude: trip.destinationLng ?? null, offsetMinutes: null });
  }
  const details: BlueprintLine[] = (trip.details ?? []).map((d) => {
    let index = d.stopId != null ? indexOf.get(d.stopId) : undefined;
    if (index == null && stops.length) index = stops.length - 1;
    const type = d.itemType === "PASSENGER" || d.itemType === "CARGO" ? d.itemType : "OTHER";
    return { itemType: type, description: d.description ?? null, quantity: Number(d.quantity ?? 0), weight: d.weight ?? null, stopIndex: index ?? null };
  });
  return {
    version: 1,
    departureLocation: trip.departureLocation ?? null,
    departureLat: trip.departureLat ?? null,
    departureLng: trip.departureLng ?? null,
    missionObject: trip.missionObject ?? null,
    startTime,
    durationMinutes: duration,
    vehicleId: trip.vehicleId ?? null,
    driverId: trip.driverId ?? null,
    stops,
    details,
    extensions: {},
  };
}

/** Créneau d'une occurrence : départ et retour prévus ("YYYY-MM-DDTHH:mm:ss"). */
export function blueprintSlot(bp: TripBlueprint, date: string, time?: string | null) {
  const start = `${date}T${normTime(time ?? bp.startTime)}`;
  const end = addMinutesLocal(start, bp.durationMinutes > 0 ? bp.durationMinutes : DEFAULT_DURATION_MINUTES);
  return { start, end };
}

/** Heures prévues des arrêts au nouveau créneau (écarts conservés). */
export function plannedArrivals(bp: TripBlueprint, start: string): (string | null)[] {
  return bp.stops.map((s) => (s.offsetMinutes != null ? addMinutesLocal(start, s.offsetMinutes) : null));
}

/** Corps de création (POST /trips) d'un trajet semblable ; aucun relevé. */
export function blueprintToCreateBody(bp: TripBlueprint, date: string, time: string | null | undefined, fleetId: string | null | undefined) {
  const { start, end } = blueprintSlot(bp, date, time);
  const arrivals = plannedArrivals(bp, start);
  const last = bp.stops[bp.stops.length - 1];
  return {
    vehicleId: bp.vehicleId ?? "",
    driverId: bp.driverId ?? "",
    fleetId: fleetId ?? undefined,
    startDate: start.slice(0, 10),
    startTime: start.slice(11, 19),
    scheduledReturnDatetime: end,
    departureLocation: bp.departureLocation ?? undefined,
    departureLat: bp.departureLat ?? undefined,
    departureLng: bp.departureLng ?? undefined,
    missionObject: bp.missionObject ?? undefined,
    destinationLocation: last?.location,
    destinationLat: last?.latitude ?? undefined,
    destinationLng: last?.longitude ?? undefined,
    stops: bp.stops.map((s, i) => ({
      stopType: s.stopType,
      location: s.location,
      latitude: s.latitude ?? undefined,
      longitude: s.longitude ?? undefined,
      contactName: s.contactName ?? undefined,
      contactPhone: s.contactPhone ?? undefined,
      instructions: s.instructions ?? undefined,
      plannedArrival: arrivals[i] ?? undefined,
    })),
    details: bp.details.map((l) => ({
      itemType: l.itemType,
      description: l.description ?? undefined,
      quantity: l.quantity,
      weight: l.weight ?? undefined,
      departureQuantity: l.quantity,
      stopIndex: l.stopIndex ?? undefined,
    })),
  };
}

// ── Dates d'une répétition ────────────────────────────────────────────────

export class RepeatRuleError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

/** Même règle que le backend : liste OU règle ; ≤ 31 dates ; ≤ 92 jours de la première à la dernière. */
export function expandRepeatDates(req: Pick<RepeatRequest, "dates" | "rule" | "daysOfWeek" | "from" | "until">): string[] {
  const hasDates = !!req.dates && req.dates.length > 0;
  if (hasDates === !!req.rule) throw new RepeatRuleError("Indiquez soit une liste de dates, soit une règle de répétition.", "REC_805");
  let result: string[];
  if (hasDates) {
    result = Array.from(new Set(req.dates!.filter(Boolean))).sort();
  } else {
    if (!req.from || !req.until) throw new RepeatRuleError("Une règle de répétition exige une date de début et une date de fin.", "REC_805");
    if (req.until < req.from) throw new RepeatRuleError("La date de fin doit suivre la date de début.", "REC_805");
    if (daysBetween(req.from, req.until) > MAX_SPAN_DAYS) throw new RepeatRuleError(`Une répétition s'étend sur ${MAX_SPAN_DAYS} jours au plus.`, "REC_807");
    let days: DayCode[];
    if (req.rule === "DAILY") days = DAY_CODES;
    else if (req.rule === "WEEKDAYS") days = DAY_CODES.slice(0, 5);
    else {
      if (!req.daysOfWeek?.length) throw new RepeatRuleError("Choisissez au moins un jour de la semaine.", "REC_805");
      days = req.daysOfWeek;
    }
    result = [];
    for (let d = req.from; d <= req.until && result.length <= MAX_OCCURRENCES; d = addDays(d, 1)) {
      if (days.includes(dayCodeOf(d))) result.push(d);
    }
  }
  if (result.length === 0) throw new RepeatRuleError("Aucune date ne correspond à cette règle.", "REC_805");
  if (result.length > MAX_OCCURRENCES) throw new RepeatRuleError(`Une répétition compte au plus ${MAX_OCCURRENCES} dates.`, "REC_806");
  if (daysBetween(result[0], result[result.length - 1]) > MAX_SPAN_DAYS) {
    throw new RepeatRuleError(`Une répétition s'étend sur ${MAX_SPAN_DAYS} jours au plus.`, "REC_807");
  }
  return result;
}

/** Nom de modèle nettoyé (espaces réduits) ou null s'il est vide ou trop long. */
export function cleanTemplateName(raw: string | null | undefined): string | null {
  const name = (raw ?? "").trim().replace(/\s+/g, " ");
  return name && name.length <= MAX_TEMPLATE_NAME ? name : null;
}

/** Trajet de série « à venir » : encore planifié et pas encore commencé. */
export function isUpcomingSeriesTrip(t: SeriesTrip, nowLocal: string): boolean {
  if (t.status !== "SCHEDULED" || !t.startDate) return false;
  return `${t.startDate}T${normTime(t.startTime ?? "00:00:00")}` > nowLocal;
}
