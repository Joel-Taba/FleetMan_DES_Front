import { apiFetch } from "@/lib/api/mock-wrapper";
import type { FuelRechargeResponse, MaintenanceResponse } from "@/lib/api/types/manager";

/** Plein avec ses détails terrain et l'état de validation de sa dépense. */
export type FuelRechargeDetail = FuelRechargeResponse & {
  stationLabel?: string | null;
  odometerKm?: number | null;
  receiptUrl?: string | null;
  receiptName?: string | null;
  receiptMime?: string | null;
  createdBy?: string | null;
  declaredByDriver?: boolean;
  location?: { longitude: number | null; latitude: number | null; locationName?: string | null } | null;
  expenseId?: string | null;
  expenseStatus?: "PENDING" | "APPROVED" | "REJECTED" | string | null;
  expenseRejectionReason?: string | null;
  expenseApprovalLevel?: "MANAGER" | "ADMIN" | string | null;
};

export type MaintenanceStatus = "REQUESTED" | "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

/** Maintenance avec son cycle de vie (demande du chauffeur → atelier → clôture). */
export type MaintenanceDetail = MaintenanceResponse & {
  status?: MaintenanceStatus | string | null;
  maintenanceType?: string | null;
  urgent?: boolean;
  garage?: string | null;
  plannedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  requestedBy?: string | null;
  location?: { longitude: number | null; latitude: number | null; locationName?: string | null } | null;
  expenseId?: string | null;
  expenseStatus?: string | null;
  expenseRejectionReason?: string | null;
};

export type MaintenanceAction = "PLAN" | "START" | "COMPLETE" | "CANCEL";

export const MAINTENANCE_STATUS_LABEL: Record<string, string> = {
  REQUESTED: "Demandée",
  PLANNED: "Planifiée",
  IN_PROGRESS: "À l'atelier",
  COMPLETED: "Terminée",
  CANCELLED: "Annulée",
};

export const EXPENSE_STATUS_LABEL: Record<string, string> = {
  PENDING: "En attente de validation",
  APPROVED: "Approuvé",
  REJECTED: "Rejeté",
};

/** Actions possibles pour le gestionnaire selon le statut courant. */
export function maintenanceActions(status: string | null | undefined): MaintenanceAction[] {
  switch (status ?? "COMPLETED") {
    case "REQUESTED":
      return ["PLAN", "START", "COMPLETE", "CANCEL"];
    case "PLANNED":
      return ["PLAN", "START", "COMPLETE", "CANCEL"];
    case "IN_PROGRESS":
      return ["COMPLETE", "CANCEL"];
    default:
      return [];
  }
}

export function transitionMaintenance(
  id: string,
  body: { action: MaintenanceAction; plannedAt?: string; garage?: string; cost?: number; report?: string; reason?: string }
) {
  return apiFetch<MaintenanceDetail>(`/api/v1/operations/maintenances/${id}/transition`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Pleins attribués au chauffeur connecté (plus récents d'abord). */
export function fetchMyFuelRecharges() {
  return apiFetch<FuelRechargeDetail[]>("/api/v1/operations/fuel-recharges/mine");
}

/** Demandes et maintenances qui concernent le chauffeur connecté. */
export function fetchMyMaintenances() {
  return apiFetch<MaintenanceDetail[]>("/api/v1/operations/maintenances/mine");
}

export function declareFuel(body: {
  quantity: number;
  price: number;
  vehicleId: string;
  stationName?: string;
  odometerKm?: number;
  latitude?: number;
  longitude?: number;
  receiptUrl?: string;
  receiptName?: string;
  receiptMime?: string;
}) {
  return apiFetch<FuelRechargeDetail>("/api/v1/operations/fuel-recharges", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function requestMaintenance(body: {
  subject: string;
  report?: string;
  vehicleId: string;
  maintenanceType?: string;
  urgent?: boolean;
  latitude?: number;
  longitude?: number;
}) {
  return apiFetch<MaintenanceDetail>("/api/v1/operations/maintenances", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
