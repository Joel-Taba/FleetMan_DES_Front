import type { TripPositionPoint } from "@/lib/api/types/manager";

/** Au-delà, la position est jugée ancienne (marqueur grisé) : le chauffeur ne la partage plus. */
export const STALE_POSITION_MS = 5 * 60_000;

/** Âge d'une position, en millisecondes (Infinity si date illisible). */
export function positionAgeMs(at: string | null | undefined, now = Date.now()): number {
  if (!at) return Infinity;
  const time = Date.parse(at);
  return Number.isNaN(time) ? Infinity : Math.max(0, now - time);
}

/** « à l'instant », « il y a 4 min », « il y a 2 h », « il y a 3 j » (texte traduit). */
export function positionAgeLabel(at: string | null | undefined, t: (s: string) => string, now = Date.now()): string {
  const age = positionAgeMs(at, now);
  if (!Number.isFinite(age)) return "";
  const minutes = Math.floor(age / 60_000);
  if (minutes < 1) return t("à l'instant");
  if (minutes < 60) return t("il y a {n} min").replace("{n}", String(minutes));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("il y a {n} h").replace("{n}", String(hours));
  return t("il y a {n} j").replace("{n}", String(Math.floor(hours / 24)));
}

/** Vitesse lisible (km/h, arrondie), vide si inconnue. */
export function speedLabel(speed: number | null | undefined): string {
  return speed != null && Number.isFinite(speed) ? `${Math.round(speed)} km/h` : "";
}

/** Ligne de statut : « il y a 3 min · 42 km/h ». */
export function positionSummary(point: TripPositionPoint, t: (s: string) => string, now = Date.now()): string {
  return [positionAgeLabel(point.at, t, now), speedLabel(point.speed)].filter(Boolean).join(" · ");
}

export function isStalePosition(point: TripPositionPoint | null | undefined, now = Date.now()): boolean {
  return !point || positionAgeMs(point.at, now) > STALE_POSITION_MS;
}
