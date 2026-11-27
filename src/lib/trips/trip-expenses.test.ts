import { test } from "node:test";
import assert from "node:assert/strict";
import type { ApiTrip, ExpenseResponse } from "@/lib/api/types/manager";
import {
  buildTripExpensesView,
  tripExpenseBlocker,
  tripExpenseDateError,
  tripExpenseTotals,
  tripWindow,
} from "./trip-expenses";

const NOW = new Date("2026-11-26T12:00:00");

function trip(status: string, end: { date: string; time: string } | null = null): ApiTrip {
  return {
    id: "t1",
    vehicleId: "v1",
    driverId: "d1",
    status,
    startDate: "2026-11-26",
    startTime: "06:00:00",
    endDate: end?.date ?? null,
    endTime: end?.time ?? null,
    tripCode: "TRJ-1",
  } as ApiTrip;
}

function expense(id: string, type: ExpenseResponse["expenseType"], amount: number, status: string, tripId: string | null = "t1") {
  return { id, expenseType: type, amount, status, expenseDate: "2026-11-26T08:00:00", tripId } as ExpenseResponse;
}

test("running, return-declared and recent completed trips accept expenses", () => {
  assert.equal(tripExpenseBlocker(tripWindow(trip("DEPARTED")), NOW), null);
  assert.equal(tripExpenseBlocker(tripWindow(trip("ARRIVED")), NOW), null);
  assert.equal(tripExpenseBlocker(tripWindow(trip("RETURN_DECLARED", { date: "2026-11-20", time: "10:00" })), NOW), null);
  assert.equal(tripExpenseBlocker(tripWindow(trip("COMPLETED", { date: "2026-11-25", time: "10:00:00" })), NOW), null);
});

test("scheduled, cancelled, missed and old completed trips refuse expenses", () => {
  assert.match(tripExpenseBlocker(tripWindow(trip("SCHEDULED")), NOW) ?? "", /pas encore démarré/);
  assert.match(tripExpenseBlocker(tripWindow(trip("CANCELLED")), NOW) ?? "", /annulé/);
  assert.match(tripExpenseBlocker(tripWindow(trip("MISSED")), NOW) ?? "", /manqué/);
  assert.match(tripExpenseBlocker(tripWindow(trip("COMPLETED", { date: "2026-11-24", time: "10:00" })), NOW) ?? "", /48 h/);
  assert.match(tripExpenseBlocker(tripWindow(trip("COMPLETED")), NOW) ?? "", /48 h/);
});

test("expense date lies between departure and end + 48 h, never in the future", () => {
  const running = tripWindow(trip("DEPARTED"));
  assert.equal(tripExpenseDateError(running, new Date("2026-11-26T06:00:00"), NOW), null);
  assert.notEqual(tripExpenseDateError(running, new Date("2026-11-26T05:59:00"), NOW), null);
  assert.notEqual(tripExpenseDateError(running, new Date("2026-11-26T13:00:00"), NOW), null);
});

test("totals split approved, pending and rejected, overall and by type", () => {
  const { totals, byType } = tripExpenseTotals([
    expense("a", "TOLL", 500, "APPROVED"),
    expense("b", "TOLL", 500, "PENDING"),
    expense("c", "MEAL", 3000, "REJECTED"),
    expense("d", "FUEL", 20000, "APPROVED"),
  ]);
  assert.deepEqual(totals, { approved: 20500, pending: 500, rejected: 3000, committed: 21000, count: 4 });
  assert.deepEqual(Object.keys(byType), ["FUEL", "TOLL", "MEAL"]);
  assert.equal(byType.TOLL.committed, 1000);
  assert.equal(byType.MEAL.rejected, 3000);
});

test("client view keeps only the trip's expenses", () => {
  const view = buildTripExpensesView(trip("DEPARTED"), [expense("a", "PARKING", 300, "PENDING"), expense("b", "TOLL", 1, "PENDING", "t2")], NOW);
  assert.equal(view.expenses.length, 1);
  assert.equal(view.canDeclare, true);
  assert.equal(view.declarableUntil, null);
  assert.equal(view.totals.pending, 300);
});
