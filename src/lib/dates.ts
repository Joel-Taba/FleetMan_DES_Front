/** Date locale AAAA-MM-JJ (toISOString passerait en UTC et décalerait d'un jour en UTC+1). */
export function localDay(date: Date = new Date()): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Jour AAAA-MM-JJ décalé de `days` jours. */
export function shiftDay(day: string, days: number): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDay(d);
}
