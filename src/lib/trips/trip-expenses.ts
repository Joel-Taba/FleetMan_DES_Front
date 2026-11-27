/**
 * Frais rattachés au trajet : règles et totaux, alignés sur le backend (TripExpenseRules).
 * Logique pure, partagée par la carte de la fiche trajet, le fournisseur simulé et le repli hors ligne.
 */
import type { ApiTrip, ExpenseResponse, ExpenseType } from "@/lib/api/types/manager";

/** Types saisissables sur un trajet : carburant, maintenance et incidents viennent de leur opération. */
export const TRIP_EXPENSE_TYPES: ExpenseType[] = ["TOLL", "PARKING", "MEAL", "LODGING", "FINE", "OTHER"];

export const TRIP_EXPENSE_GRACE_MS = 48 * 3600 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export type TripExpenseAmounts = {
  approved: number;
  pending: number;
  rejected: number;
  /** Approuvé + en attente (les rejetés sont à part). */
  committed: number;
  count: number;
};

export type TripExpensesResponse = {
  tripId: string;
  tripCode: string | null;
  tripStatus: string;
  vehicleId: string | null;
  vehiclePlate: string | null;
  driverId: string | null;
  departedAt: string | null;
  endedAt: string | null;
  canDeclare: boolean;
  declarableUntil: string | null;
  expenses: ExpenseResponse[];
  totals: TripExpenseAmounts;
  byType: Record<string, TripExpenseAmounts>;
  fuelConsumedLiters: number | null;
  refueledLiters: number | null;
};

export type TripWindow = {
  status: string;
  /** Départ réel (ou prévu à défaut), ISO local. */
  departedAt: string | null;
  /** Fin réelle (retour déclaré ou validé), ISO local ; null tant que le trajet roule. */
  endedAt: string | null;
};

const RUNNING = ["DEPARTED", "ARRIVED"];
const FINISHED = ["RETURN_DECLARED", "COMPLETED"];

function ms(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const v = new Date(iso).getTime();
  return Number.isNaN(v) ? null : v;
}

function joinDateTime(date: string | null | undefined, time: string | null | undefined): string | null {
  if (!date) return null;
  return `${date}T${(time ?? "00:00:00").slice(0, 8).padEnd(8, ":00")}`;
}

/** Fenêtre d'un trajet de l'API (départ réel, fin réelle si le trajet est fini). */
export function tripWindow(trip: Pick<ApiTrip, "status" | "startDate" | "startTime" | "endDate" | "endTime" | "departureRegisteredAt">): TripWindow {
  return {
    status: trip.status,
    departedAt: trip.departureRegisteredAt ?? joinDateTime(trip.startDate, trip.startTime),
    endedAt: FINISHED.includes(trip.status) ? joinDateTime(trip.endDate, trip.endTime) : null,
  };
}

export function declarableUntil(w: TripWindow): string | null {
  const end = ms(w.endedAt);
  return end == null ? null : new Date(end + TRIP_EXPENSE_GRACE_MS).toISOString();
}

/**
 * Message (en français, à traduire par t()) expliquant pourquoi le trajet n'accepte pas de frais ;
 * null s'il en accepte.
 */
export function tripExpenseBlocker(w: TripWindow, now: Date = new Date()): string | null {
  if (w.status === "CANCELLED") return "Ce trajet est annulé : aucun frais ne peut lui être rattaché.";
  if (w.status === "MISSED") return "Ce trajet est manqué : aucun frais ne peut lui être rattaché.";
  if (!RUNNING.includes(w.status) && !FINISHED.includes(w.status)) {
    return "Ce trajet n'a pas encore démarré : un frais ne peut être rattaché qu'à un trajet parti, arrivé ou terminé.";
  }
  if (w.status === "COMPLETED") {
    const end = ms(w.endedAt);
    if (end == null || now.getTime() > end + TRIP_EXPENSE_GRACE_MS) {
      return "Le délai de déclaration des frais de ce trajet est dépassé (48 h après la fin).";
    }
  }
  return null;
}

/** Message si la date du frais sort de la fenêtre du trajet (départ réel → fin réelle + 48 h), sinon null. */
export function tripExpenseDateError(w: TripWindow, date: Date, now: Date = new Date()): string | null {
  const from = ms(w.departedAt);
  const limit = now.getTime() + CLOCK_SKEW_MS;
  const end = ms(w.endedAt);
  const to = end != null ? Math.min(end + TRIP_EXPENSE_GRACE_MS, limit) : limit;
  if ((from != null && date.getTime() < from) || date.getTime() > to) {
    return "La date du frais doit être comprise entre le départ du trajet et 48 h après sa fin, sans dépasser maintenant.";
  }
  return null;
}

function emptyAmounts(): TripExpenseAmounts {
  return { approved: 0, pending: 0, rejected: 0, committed: 0, count: 0 };
}

function addTo(a: TripExpenseAmounts, e: ExpenseResponse): void {
  if (e.status === "APPROVED") a.approved += e.amount;
  else if (e.status === "REJECTED") a.rejected += e.amount;
  else a.pending += e.amount;
  a.committed = a.approved + a.pending;
  a.count += 1;
}

const TYPE_ORDER: ExpenseType[] = ["FUEL", "MAINTENANCE", "INCIDENT", "FINE", "TOLL", "PARKING", "MEAL", "LODGING", "OTHER"];

/** Totaux par statut, au global et par type (ordre des types du backend). */
export function tripExpenseTotals(expenses: ExpenseResponse[]): { totals: TripExpenseAmounts; byType: Record<string, TripExpenseAmounts> } {
  const totals = emptyAmounts();
  const byType: Record<string, TripExpenseAmounts> = {};
  const sorted = [...expenses].sort((a, b) => TYPE_ORDER.indexOf(a.expenseType) - TYPE_ORDER.indexOf(b.expenseType));
  for (const e of sorted) {
    addTo(totals, e);
    byType[e.expenseType] ??= emptyAmounts();
    addTo(byType[e.expenseType], e);
  }
  return { totals, byType };
}

/** Vue des frais d'un trajet construite côté client (fournisseur simulé, repli hors ligne). */
export function buildTripExpensesView(
  trip: ApiTrip & { vehiclePlate?: string | null },
  expenses: ExpenseResponse[],
  now: Date = new Date()
): TripExpensesResponse {
  const w = tripWindow(trip);
  const mine = expenses
    .filter((e) => e.tripId === trip.id)
    .sort((a, b) => (b.expenseDate ?? "").localeCompare(a.expenseDate ?? ""));
  const { totals, byType } = tripExpenseTotals(mine);
  return {
    tripId: trip.id,
    tripCode: trip.tripCode ?? null,
    tripStatus: trip.status,
    vehicleId: trip.vehicleId ?? null,
    vehiclePlate: trip.vehiclePlate ?? null,
    driverId: trip.driverId ?? null,
    departedAt: w.departedAt,
    endedAt: w.endedAt,
    canDeclare: tripExpenseBlocker(w, now) == null,
    declarableUntil: declarableUntil(w),
    expenses: mine,
    totals,
    byType,
    fuelConsumedLiters: trip.computedFuelConsumed ?? null,
    refueledLiters: null,
  };
}
