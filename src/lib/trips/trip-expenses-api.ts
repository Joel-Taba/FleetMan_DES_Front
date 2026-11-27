/**
 * Frais rattachés au trajet : lecture (GET /api/v1/trips/{id}/expenses) et déclaration
 * (POST /api/v1/trips/{id}/expenses), avec mise en file hors ligne comme les autres dépenses.
 */
import { apiFetch } from "@/lib/api/mock-wrapper";
import type { ApiTrip, ExpenseResponse, ExpenseType } from "@/lib/api/types/manager";
import { getCurrentUser } from "@/lib/auth/session";
import { executeOfflineMutation } from "@/lib/offline/mutations/helpers";
import { getEntity, listEntities } from "@/lib/offline/repositories/entity-store";
import { buildTripExpensesView, type TripExpensesResponse } from "./trip-expenses";

export type TripExpenseBody = {
  expenseType: ExpenseType;
  amount: number;
  description?: string;
  expenseDate?: string;
  driverId?: string;
  receiptUrl?: string;
  receiptName?: string;
  receiptMime?: string;
};

/** Frais du trajet ; hors ligne, reconstruits depuis le cache (trajet + dépenses rattachées). */
export async function fetchTripExpenses(tripId: string): Promise<TripExpensesResponse> {
  try {
    return await apiFetch<TripExpensesResponse>(`/api/v1/trips/${tripId}/expenses`);
  } catch (error) {
    const trip = await getEntity<ApiTrip>("trip", tripId).catch(() => undefined);
    if (!trip) throw error;
    const expenses = await listEntities<ExpenseResponse>("expense").catch(() => [] as ExpenseResponse[]);
    return buildTripExpensesView(trip, expenses);
  }
}

/** Déclare un frais sur le trajet (gestionnaire ou chauffeur) ; mis en file si le réseau manque. */
export function createTripExpenseOfflineAware(
  trip: Pick<ApiTrip, "id" | "vehicleId" | "fleetId" | "driverId">,
  body: TripExpenseBody
): Promise<ExpenseResponse> {
  const user = getCurrentUser();
  return executeOfflineMutation<TripExpenseBody, ExpenseResponse>({
    method: "POST",
    path: `/api/v1/trips/${trip.id}/expenses`,
    body,
    entityType: "expense",
    optimistic: (clientEntityId) => ({
      id: clientEntityId,
      expenseType: body.expenseType,
      amount: body.amount,
      description: body.description ?? null,
      expenseDate: body.expenseDate ?? new Date().toISOString(),
      status: "PENDING",
      sourceType: "MANUAL",
      sourceId: null,
      rejectionReason: null,
      validatedAt: null,
      validatedBy: null,
      vehicleId: trip.vehicleId,
      vehicleRegistration: null,
      fleetId: trip.fleetId ?? "",
      managerId: user?.id ?? "",
      driverId: body.driverId ?? trip.driverId ?? null,
      driverFullName: null,
      createdAt: new Date().toISOString(),
      createdBy: user?.id ?? null,
      receiptUrl: body.receiptUrl ?? null,
      receiptName: body.receiptName ?? null,
      receiptMime: body.receiptMime ?? null,
      tripId: trip.id,
    }),
  });
}
