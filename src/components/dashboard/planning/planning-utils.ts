import { ApiError } from "@/lib/api/client";

const pad = (n: number) => String(n).padStart(2, "0");

/** Date locale au format AAAA-MM-JJ (toISOString donnerait la date UTC). */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function hhmm(time: string | null | undefined): string {
  return (time ?? "").slice(0, 5);
}

/** Midi pour éviter les décalages d'heure d'été lors des additions de jours. */
function noon(date: string): Date {
  return new Date(`${date}T12:00:00`);
}

export function addDays(date: string, days: number): string {
  const d = noon(date);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

/** Bornes d'un poste : une fin inférieure ou égale au début désigne un poste de nuit (fin le lendemain). */
export function shiftBounds(date: string, start: string, end: string) {
  const overnight = end <= start;
  return {
    start: `${date}T${hhmm(start)}:00`,
    end: `${overnight ? addDays(date, 1) : date}T${hhmm(end)}:00`,
    overnight,
  };
}

export function durationHours(start: string, end: string): number {
  const [sh, sm] = hhmm(start).split(":").map(Number);
  const [eh, em] = hhmm(end).split(":").map(Number);
  let minutes = eh * 60 + em - (sh * 60 + sm);
  if (minutes <= 0) minutes += 24 * 60;
  return minutes / 60;
}

export function hoursBetween(startIso: string, endIso: string): number {
  return Math.max(0, (new Date(endIso).getTime() - new Date(startIso).getTime()) / 3600000);
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${String(rounded).replace(".", ",")} h`;
}

/** Jours de la semaine dans l'ordre français (getDay : 0 = dimanche). */
export const WEEKDAYS: { day: number; label: string }[] = [
  { day: 1, label: "Lun" },
  { day: 2, label: "Mar" },
  { day: 3, label: "Mer" },
  { day: 4, label: "Jeu" },
  { day: 5, label: "Ven" },
  { day: 6, label: "Sam" },
  { day: 0, label: "Dim" },
];

export const MAX_SERIES_DAYS = 62;

export function seriesDates(from: string, to: string, weekdays: number[]): string[] {
  if (!from || !to || to < from) return [];
  const dates: string[] = [];
  for (let d = from; d <= to && dates.length <= MAX_SERIES_DAYS; d = addDays(d, 1)) {
    if (weekdays.includes(noon(d).getDay())) dates.push(d);
  }
  return dates;
}

export function errorCode(err: unknown): string | undefined {
  return err instanceof ApiError ? err.code : undefined;
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Planning dans lequel un changement doit être motivé et notifié au chauffeur. */
export function isPublishedStatus(status: string | null | undefined): boolean {
  return status === "PUBLISHED";
}
