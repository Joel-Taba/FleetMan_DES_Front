/** Fournisseur simulé : frais rattachés au trajet (mêmes règles que TripExpenseService). */
import type { ExpenseResponse } from "@/lib/api/types/manager";
import { getCurrentUser } from "@/lib/auth/session";
import { DEMO_MANAGER_ID, type MockDatabase } from "@/lib/mock-store";
import {
  buildTripExpensesView,
  TRIP_EXPENSE_TYPES,
  tripExpenseBlocker,
  tripExpenseDateError,
  tripWindow,
  type TripExpensesResponse,
} from "./trip-expenses";

const PATH = /^\/api\/v1\/trips\/([^/]+)\/expenses$/;

function tripOf(db: MockDatabase, pathname: string) {
  const m = pathname.match(PATH);
  if (!m) return undefined;
  const trip = db.trips.find((t) => t.id === m[1]);
  if (!trip) throw new Error("Trajet introuvable.");
  return trip;
}

export function mockTripExpensesGet(db: MockDatabase, pathname: string): TripExpensesResponse | undefined {
  const trip = tripOf(db, pathname);
  if (!trip) return undefined;
  const plate = db.vehicles.find((v) => v.id === trip.vehicleId)?.licensePlate ?? null;
  return buildTripExpensesView({ ...trip, vehiclePlate: plate }, db.expenses);
}

export function mockTripExpensesPost(
  db: MockDatabase,
  pathname: string,
  body: Record<string, unknown>
): ExpenseResponse | undefined {
  const trip = tripOf(db, pathname);
  if (!trip) return undefined;
  const type = String(body.expenseType ?? "") as ExpenseResponse["expenseType"];
  if (!TRIP_EXPENSE_TYPES.includes(type)) {
    throw new Error("Les frais de carburant, de maintenance et d'incident sont créés depuis leur opération.");
  }
  const w = tripWindow(trip);
  const blocker = tripExpenseBlocker(w);
  if (blocker) throw new Error(blocker);
  const date = body.expenseDate ? String(body.expenseDate) : new Date().toISOString();
  const dateError = tripExpenseDateError(w, new Date(date));
  if (dateError) throw new Error(dateError);
  const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
  const actor = getCurrentUser();
  const expense: ExpenseResponse = {
    id: `exp-${Date.now()}`,
    expenseType: type,
    amount: Number(body.amount ?? 0),
    description: body.description ? String(body.description) : null,
    expenseDate: date,
    status: "PENDING",
    sourceType: "MANUAL",
    sourceId: null,
    rejectionReason: null,
    validatedAt: null,
    validatedBy: null,
    vehicleId: trip.vehicleId,
    vehicleRegistration: vehicle?.licensePlate ?? null,
    fleetId: vehicle?.fleetId ?? trip.fleetId ?? "f1",
    managerId: DEMO_MANAGER_ID,
    driverId: body.driverId ? String(body.driverId) : trip.driverId,
    driverFullName: null,
    createdAt: new Date().toISOString(),
    createdBy: actor?.id ?? null,
    approvalLevel: actor?.roles?.some((r) => r === "FLEET_MANAGER" || r === "FLEET_ADMIN") ? "ADMIN" : "MANAGER",
    overBudget: false,
    receiptUrl: body.receiptUrl ? String(body.receiptUrl) : null,
    receiptName: body.receiptName ? String(body.receiptName) : null,
    receiptMime: body.receiptMime ? String(body.receiptMime) : null,
    tripId: trip.id,
  };
  db.expenses.unshift(expense);
  return expense;
}
