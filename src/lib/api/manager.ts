import { apiFetch, apiUploadFile } from "@/lib/api/mock-wrapper";
import { getAccessToken } from "@/lib/auth/session";
import type {
  AlertEventResponse,
  ApiDriver,
  DriverAbsence,
  ApiTrip,
  ApiVehicle,
  AssignmentResponse,
  MissionSubmission,
  IncidentCase,
  BudgetLedger,
  BudgetOverview,
  DocumentCatalogEntry,
  DocumentChecklistItem,
  MissingDocumentPiece,
  TripDetailInput,
  ComplianceReportDto,
  DriverDocumentResponse,
  ExpiringDocumentDto,
  FleetManagerResponse,
  FleetResponse,
  FuelRechargeResponse,
  IncidentResponse,
  KpiSnapshot,
  MaintenanceResponse,
  ManagerKpiResponse,
  PageResponse,
  ScheduleResponse,
  BudgetResponse,
  ExpenseResponse,
  ExpenseSummaryResponse,
  BudgetScope,
  ExpenseType,
  VehicleDocumentResponse,
  ManagerSubscriptionResponse,
} from "@/lib/api/types/manager";
import type { SubscriptionOrder } from "@/lib/api/admin";

async function fetchList<T>(path: string): Promise<T[]> {
  const data = await apiFetch<T[] | PageResponse<T>>(path);
  return Array.isArray(data) ? data : data.content;
}

async function fetchPage<T>(path: string): Promise<PageResponse<T>> {
  return apiFetch<PageResponse<T>>(path);
}

// ── Profil & KPIs manager ───────────────────────────────────────────────────

export function fetchManagerProfile() {
  const token = getAccessToken() ?? "";
  return apiFetch<FleetManagerResponse>("/api/v1/fleet-managers/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/** Abonnement de l'entreprise (porté par son administrateur), lisible par admin et gestionnaires. */
export function fetchManagerSubscription() {
  return apiFetch<ManagerSubscriptionResponse>("/api/v1/organization/subscription");
}

/** Souscription / changement de plan / renouvellement (plan gratuit : activé immédiatement). */
export function checkoutSubscription(planId: string, billingCycle: "MONTHLY" | "ANNUAL") {
  return apiFetch<SubscriptionOrder>("/api/v1/organization/subscription/checkout", {
    method: "POST",
    body: JSON.stringify({ planId, billingCycle }),
  });
}

export function fetchMySubscriptionOrders() {
  return fetchList<SubscriptionOrder>("/api/v1/organization/subscription/orders");
}

/** [SIMULATEUR] Confirme le paiement tant que le service de paiement n'est pas branché. */
export function simulateSubscriptionPayment(orderId: string) {
  return apiFetch<SubscriptionOrder>(`/api/v1/organization/subscription/orders/${orderId}/simulate-payment`, {
    method: "POST",
  });
}

export function cancelSubscriptionOrder(orderId: string) {
  return apiFetch<SubscriptionOrder>(`/api/v1/organization/subscription/orders/${orderId}/cancel`, {
    method: "POST",
  });
}

export function fetchManagerKpis() {
  return apiFetch<ManagerKpiResponse>("/api/v1/fleet-managers/kpis");
}

// ── Flottes ─────────────────────────────────────────────────────────────────

export function fetchFleets() {
  return fetchList<FleetResponse>("/api/v1/fleets");
}

export function fetchFleet(id: string) {
  return apiFetch<FleetResponse>(`/api/v1/fleets/${id}`);
}

export function createFleet(name: string) {
  return apiFetch<FleetResponse>("/api/v1/fleets", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function updateFleet(id: string, name: string) {
  return apiFetch<FleetResponse>(`/api/v1/fleets/${id}`, {
    method: "PUT",
    body: JSON.stringify({ name }),
  });
}

export function deleteFleet(id: string) {
  return apiFetch<void>(`/api/v1/fleets/${id}`, { method: "DELETE" });
}

// ── Véhicules ───────────────────────────────────────────────────────────────

export function fetchVehicles(fleetId?: string) {
  const qs = fleetId ? `?fleetId=${fleetId}` : "";
  return fetchList<ApiVehicle>(`/api/v1/vehicles${qs}`);
}

export type VehicleTypeOption = { id: string; label: string; code: string };

export function fetchVehicleTypes() {
  return fetchList<VehicleTypeOption>("/api/v1/vehicles/lookup/vehicle-types");
}

export function fetchVehicle(id: string) {
  return apiFetch<ApiVehicle>(`/api/v1/vehicles/${id}`);
}

export type VehicleCreateInput = {
  fleetId: string;
  vehicleTypeId: string;
  licensePlate: string;
  brand: string;
  model: string;
  manufacturingYear?: number | null;
  fuelType?: string | null;
  transmissionType?: string | null;
  color?: string;
  vehicleSerialNumber?: string | null;
  tankCapacity?: number | null;
  totalSeatNumber?: number | null;
  averageFuelConsumption?: number | null;
  initialOdometer?: number | null;
};

export function createVehicle(body: VehicleCreateInput) {
  return apiFetch<ApiVehicle>("/api/v1/vehicles", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateVehicle(id: string, body: Partial<ApiVehicle> & { statusReason?: string | null }) {
  return apiFetch<ApiVehicle>(`/api/v1/vehicles/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function updateVehicleGallery(
  id: string,
  body: { photoUrl?: string | null; galleryUrls?: string[] }
) {
  return apiFetch<ApiVehicle>(`/api/v1/vehicles/${id}/gallery`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function deleteVehicle(id: string) {
  return apiFetch<void>(`/api/v1/vehicles/${id}`, { method: "DELETE" });
}

export type VehicleRetireInput = {
  retiredAt: string;
  retirementType: string;
  reason?: string | null;
  salePrice?: number | null;
};

/** Sortie définitive du parc (vente, réforme, vol…) : l'historique est conservé. */
export function retireVehicle(id: string, body: VehicleRetireInput) {
  return apiFetch<ApiVehicle>(`/api/v1/vehicles/${id}/retire`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── Conducteurs ─────────────────────────────────────────────────────────────

export function fetchDrivers(params?: { fleetId?: string; isAssigned?: boolean }) {
  const search = new URLSearchParams();
  if (params?.fleetId) search.set("fleetId", params.fleetId);
  if (params?.isAssigned !== undefined) search.set("isAssigned", String(params.isAssigned));
  const qs = search.toString();
  return fetchList<ApiDriver>(`/api/v1/drivers${qs ? `?${qs}` : ""}`);
}

export function fetchDriver(userId: string) {
  return apiFetch<ApiDriver>(`/api/v1/drivers/${userId}`);
}

export function createDriver(body: {
  fleetId: string;
  firstName: string;
  lastName: string;
  licenceNumber: string;
  email?: string;
  phone: string;
  hireDate?: string;
}) {
  return apiFetch<ApiDriver>("/api/v1/drivers", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// Véhicule attitré, contrat et absences datées

export function assignRegularVehicle(driverId: string, vehicleId: string) {
  return apiFetch<void>(`/api/v1/drivers/${driverId}/assign-vehicle`, {
    method: "POST",
    body: JSON.stringify({ vehicleId }),
  });
}

export function unassignRegularVehicle(driverId: string) {
  return apiFetch<void>(`/api/v1/drivers/${driverId}/unassign-vehicle`, { method: "POST" });
}

export function recordDriverDeparture(driverId: string, body: { leftAt: string; reason?: string | null }) {
  return apiFetch<ApiDriver>(`/api/v1/drivers/${driverId}/leave`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function reinstateDriver(driverId: string) {
  return apiFetch<ApiDriver>(`/api/v1/drivers/${driverId}/reinstate`, { method: "POST" });
}

export function fetchDriverAbsences(driverId: string) {
  return fetchList<DriverAbsence>(`/api/v1/drivers/${driverId}/absences`);
}

export function declareDriverAbsence(
  driverId: string,
  body: { type: string; startDate: string; endDate?: string | null; reason?: string | null }
) {
  return apiFetch<DriverAbsence>(`/api/v1/drivers/${driverId}/absences`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function endDriverAbsence(driverId: string, absenceId: string, endDate: string) {
  return apiFetch<DriverAbsence>(`/api/v1/drivers/${driverId}/absences/${absenceId}/end`, {
    method: "POST",
    body: JSON.stringify({ endDate }),
  });
}

export function cancelDriverAbsence(driverId: string, absenceId: string) {
  return apiFetch<DriverAbsence>(`/api/v1/drivers/${driverId}/absences/${absenceId}/cancel`, {
    method: "POST",
  });
}

export function fetchDriverDocuments(driverId: string, page = 0, size = 50) {
  return fetchPage<DriverDocumentResponse>(
    `/api/v1/drivers/${driverId}/documents?page=${page}&size=${size}`
  );
}

export function fetchVehicleDocuments(vehicleId: string, page = 0, size = 50) {
  return fetchPage<VehicleDocumentResponse>(
    `/api/v1/vehicles/${vehicleId}/documents?page=${page}&size=${size}`
  );
}

export type UploadFileResponse = {
  fileUrl: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

export type VehicleDocumentInput = {
  vehicleId: string;
  docType: string;
  docNumber?: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  fileUrl: string;
  fileOriginalName?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  notes?: string;
};

export type DriverDocumentInput = {
  driverId: string;
  docType: string;
  docNumber?: string;
  licenseCategories?: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string | null;
  fileUrl: string;
  fileOriginalName?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  notes?: string;
};

export async function uploadDocumentFile(file: File, category = "document") {
  return apiUploadFile(file, category);
}

export function createVehicleDocument(vehicleId: string, body: VehicleDocumentInput) {
  return apiFetch<VehicleDocumentResponse>(`/api/v1/vehicles/${vehicleId}/documents`, {
    method: "POST",
    body: JSON.stringify({ ...body, vehicleId }),
  });
}

export function createDriverDocument(driverId: string, body: DriverDocumentInput) {
  return apiFetch<DriverDocumentResponse>(`/api/v1/drivers/${driverId}/documents`, {
    method: "POST",
    body: JSON.stringify({ ...body, driverId }),
  });
}

export function updateDriver(
  userId: string,
  body: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    licenceNumber?: string;
    status?: string;
    photoUrl?: string | null;
    fleetId?: string;
  }
) {
  return apiFetch<ApiDriver>(`/api/v1/drivers/${userId}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

// ── Trajets ─────────────────────────────────────────────────────────────────

export function fetchTrips(params?: { status?: string; vehicleId?: string; openOnly?: boolean }) {
  if (params?.openOnly) {
    return fetchList<ApiTrip>("/api/v1/trips/open");
  }
  const search = new URLSearchParams();
  if (params?.status) search.set("status", params.status);
  if (params?.vehicleId) search.set("vehicleId", params.vehicleId);
  const qs = search.toString();
  return fetchList<ApiTrip>(`/api/v1/trips${qs ? `?${qs}` : ""}`);
}

export function fetchOpenTrips() {
  return fetchList<ApiTrip>("/api/v1/trips/open");
}

export function fetchTrip(id: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${id}`);
}

export function deleteTrip(id: string) {
  return apiFetch<void>(`/api/v1/trips/${id}`, { method: "DELETE" });
}

export type CreateTripBody = {
  vehicleId: string;
  driverId: string;
  fleetId: string;
  startDate: string;
  startTime: string;
  /** Retour prévu (ISO local, ex. 2026-11-02T18:00:00) : fin du créneau réservé. */
  scheduledReturnDatetime?: string;
  departureLocation?: string;
  departureLat?: number;
  departureLng?: number;
  departureKmIndex?: number;
  departureFuelIndex?: number;
  missionObject?: string;
  /** Destination de la mission (obligatoire). */
  destinationLocation: string;
  destinationLat?: number;
  destinationLng?: number;
  details?: TripDetailInput[];
};

export function createTrip(body: CreateTripBody) {
  return apiFetch<ApiTrip>("/api/v1/trips", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateTrip(id: string, body: Partial<CreateTripBody>) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function updateTripDriver(id: string, newDriverId: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${id}/driver`, {
    method: "PATCH",
    body: JSON.stringify({ newDriverId }),
  });
}

export function updateTripVehicle(id: string, newVehicleId: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${id}/vehicle`, {
    method: "PATCH",
    body: JSON.stringify({ newVehicleId }),
  });
}

export function cancelTrip(id: string, reason?: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${id}/cancel`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

export function startTrip(id: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${id}/start`, { method: "POST" });
}

export function fetchTripByCode(code: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/code/${encodeURIComponent(code)}`);
}

export function registerTripReturn(body: {
  tripCode: string;
  returnDate: string;
  returnTime: string;
  returnLocation?: string;
  returnLat?: number;
  returnLng?: number;
  returnKmIndex?: number;
  returnFuelIndex?: number;
  detailUpdates?: Array<{ detailId: string; returnQuantity: number }>;
}) {
  return apiFetch<ApiTrip>("/api/v1/trips/return", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── Plannings & affectations ─────────────────────────────────────────────────

export function fetchSchedules(page = 0, size = 50) {
  return fetchPage<ScheduleResponse>(`/api/v1/schedules?page=${page}&size=${size}`);
}

export function fetchSchedule(id: string) {
  return apiFetch<ScheduleResponse>(`/api/v1/schedules/${id}`);
}

export function createSchedule(body: {
  fleetId: string;
  title: string;
  periodType: string;
  startDate: string;
  endDate: string;
  notes?: string;
}) {
  return apiFetch<ScheduleResponse>("/api/v1/schedules", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function publishSchedule(id: string) {
  return apiFetch<ScheduleResponse>(`/api/v1/schedules/${id}/publish`, { method: "PATCH" });
}

export function archiveSchedule(id: string) {
  return apiFetch<ScheduleResponse>(`/api/v1/schedules/${id}/archive`, { method: "PATCH" });
}

export function fetchAssignments(page = 0, size = 100) {
  return fetchPage<AssignmentResponse>(`/api/v1/assignments?page=${page}&size=${size}`);
}

export function fetchAssignmentConflicts(page = 0, size = 50) {
  return fetchPage<AssignmentResponse>(`/api/v1/assignments/conflicts?page=${page}&size=${size}`);
}

export function createAssignment(body: {
  scheduleId?: string;
  fleetId: string;
  vehicleId: string;
  driverId: string;
  startDatetime: string;
  endDatetime: string;
  notes?: string;
}) {
  return apiFetch<AssignmentResponse>("/api/v1/assignments", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateAssignment(
  id: string,
  body: { vehicleId?: string; driverId?: string }
) {
  return apiFetch<AssignmentResponse>(`/api/v1/assignments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// ── Opérations ──────────────────────────────────────────────────────────────

export function fetchIncidents() {
  return fetchList<IncidentResponse>("/api/v1/operations/incidents");
}

export function createIncident(body: {
  type: string;
  description?: string;
  severity?: string;
  estimatedCost?: number;
  vehicleId: string;
  driverId?: string;
  longitude?: number;
  latitude?: number;
  reportedBy?: string;
}) {
  return apiFetch<IncidentResponse>("/api/v1/operations/incidents", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchMaintenances() {
  return fetchList<MaintenanceResponse>("/api/v1/operations/maintenances");
}

export function createMaintenance(body: {
  subject: string;
  cost?: number;
  report?: string;
  vehicleId: string;
  driverId?: string;
  longitude?: number;
  latitude?: number;
  locationName?: string;
}) {
  return apiFetch<MaintenanceResponse>("/api/v1/operations/maintenances", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchFuelRecharges() {
  return fetchList<FuelRechargeResponse>("/api/v1/operations/fuel-recharges");
}

export function createFuelRecharge(body: {
  quantity: number;
  price: number;
  vehicleId: string;
  driverId?: string;
  stationName?: string;
  longitude?: number;
  latitude?: number;
}) {
  return apiFetch<FuelRechargeResponse>("/api/v1/operations/fuel-recharges", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── Documents ───────────────────────────────────────────────────────────────

export function fetchComplianceReport() {
  return apiFetch<ComplianceReportDto>("/api/v1/documents/compliance-report");
}

export function fetchExpiringDocuments(withinDays = 30, page = 0, size = 50) {
  return fetchPage<ExpiringDocumentDto>(
    `/api/v1/documents/expiring?withinDays=${withinDays}&page=${page}&size=${size}`
  );
}

export function fetchExpiredDocuments(page = 0, size = 50) {
  return fetchPage<ExpiringDocumentDto>(
    `/api/v1/documents/expired?page=${page}&size=${size}`
  );
}

// ── Notifications / Alertes ──────────────────────────────────────────────────

export function fetchAlertEvents() {
  return fetchList<AlertEventResponse>("/api/v1/alerts/events");
}

export function fetchUnreadAlertEvents() {
  return fetchList<AlertEventResponse>("/api/v1/alerts/events/unread");
}

export function countUnreadAlerts(): Promise<{ count: number }> {
  return apiFetch<{ count: number }>("/api/v1/alerts/events/count-unread");
}

export function markAlertAsRead(id: string) {
  return apiFetch<AlertEventResponse>(`/api/v1/alerts/events/${id}/read`, {
    method: "PATCH",
  });
}

export function markAllAlertsAsRead(): Promise<{ markedCount: number }> {
  return apiFetch<{ markedCount: number }>("/api/v1/alerts/events/read-all", {
    method: "PATCH",
  });
}

// ── KPIs flotte ─────────────────────────────────────────────────────────────

export function fetchFleetKpi(fleetId: string, period = "MONTHLY") {
  return apiFetch<KpiSnapshot>(`/api/v1/kpis/fleet/${fleetId}?period=${period}`);
}

export function fetchFleetKpiHistory(
  fleetId: string,
  period = "MONTHLY",
  from: string,
  to: string
) {
  return apiFetch<KpiSnapshot[]>(
    `/api/v1/kpis/fleet/${fleetId}/history?period=${period}&from=${from}&to=${to}`
  );
}

export function fetchVehicleKpi(vehicleId: string, period = "MONTHLY") {
  return apiFetch<KpiSnapshot>(`/api/v1/kpis/vehicle/${vehicleId}?period=${period}`);
}

export function fetchVehicleKpiHistory(
  vehicleId: string,
  period = "MONTHLY",
  from: string,
  to: string
) {
  return apiFetch<KpiSnapshot[]>(
    `/api/v1/kpis/vehicle/${vehicleId}/history?period=${period}&from=${from}&to=${to}`
  );
}

export async function downloadKpiCsv(
  path: string,
  filename: string
): Promise<void> {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8080";
  const res = await fetch(`${base}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Export CSV échoué (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Géofencing ──────────────────────────────────────────────────────────────

export function fetchGeofenceZones() {
  return fetchList<GeofenceZone>("/api/v1/geofence/my-zones");
}

// ── Types inline supplémentaires ─────────────────────────────────────────────

export type GeofenceZone = {
  id: string;
  name: string;
  label?: string;
  type: string;
  zoneType?: string;
  active: boolean;
  fleetId: string;
  createdAt: string;
  latitude?: number;
  longitude?: number;
  radius?: number;
};

// ── Budgets & dépenses ───────────────────────────────────────────────────────

export function fetchBudgets() {
  return fetchList<BudgetResponse>("/api/v1/budget/budgets");
}

export function createBudget(body: {
  scope: BudgetScope;
  entityId: string;
  amount: number;
  budgetMonth: string;
  notes?: string;
}) {
  return apiFetch<BudgetResponse>("/api/v1/budget/budgets", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function deleteBudget(id: string) {
  return apiFetch<void>(`/api/v1/budget/budgets/${id}`, { method: "DELETE" });
}

export function recalculateBudget(id: string) {
  return apiFetch<BudgetResponse>(`/api/v1/budget/budgets/${id}/recalculate`, {
    method: "POST",
  });
}

export function fetchExpenses() {
  return fetchList<ExpenseResponse>("/api/v1/budget/expenses");
}

export function fetchExpenseSummary() {
  return apiFetch<ExpenseSummaryResponse>("/api/v1/budget/expenses/summary");
}

/** Types saisissables à la main : carburant, maintenance et incidents viennent de leur opération. */
export const MANUAL_EXPENSE_TYPES: ExpenseType[] = ["TOLL", "FINE", "OTHER"];

export function createExpense(body: {
  vehicleId: string;
  expenseType: ExpenseType;
  amount: number;
  description?: string;
  expenseDate?: string;
  receiptUrl?: string;
  receiptName?: string;
  receiptMime?: string;
}) {
  return apiFetch<ExpenseResponse>("/api/v1/budget/expenses", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function approveExpense(id: string) {
  return apiFetch<ExpenseResponse>(`/api/v1/budget/expenses/${id}/approve`, {
    method: "PATCH",
  });
}

/** Ajoute ou remplace le justificatif d'une dépense manuelle en attente. */
export function attachExpenseReceipt(id: string, body: { fileUrl: string; fileName?: string; mimeType?: string }) {
  return apiFetch<ExpenseResponse>(`/api/v1/budget/expenses/${id}/receipt`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

/** Administrateur : dépenses de l'entreprise (adminOnly = en attente de sa validation). */
export function fetchCompanyExpenses(adminOnly = false) {
  return fetchList<ExpenseResponse>(`/api/v1/budget/expenses/company?adminOnly=${adminOnly}`);
}

/** Administrateur : enveloppes de flottes et budgets de véhicules de l'entreprise pour un mois. */
export function fetchCompanyBudgets(month?: string) {
  return fetchList<BudgetResponse>(`/api/v1/budget/budgets/company${month ? `?month=${month}` : ""}`);
}

export function fetchExpensePolicy() {
  return apiFetch<{ approvalThreshold: number }>("/api/v1/organization/expense-policy");
}

export function updateExpensePolicy(approvalThreshold: number) {
  return apiFetch<{ approvalThreshold: number }>("/api/v1/organization/expense-policy", {
    method: "PUT",
    body: JSON.stringify({ approvalThreshold }),
  });
}

export function rejectExpense(id: string, rejectionReason: string) {
  return apiFetch<ExpenseResponse>(`/api/v1/budget/expenses/${id}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ rejectionReason }),
  });
}

// ── Arrivée à destination et compléments de chargement ──────────────────────

export type ArrivalBody = {
  /** Heure locale sur place (ISO sans fuseau), conservée si l'envoi est différé. */
  arrivedAt?: string;
  arrivalLocation?: string;
  arrivalLat?: number;
  arrivalLng?: number;
  notes?: string;
  delivered?: { detailId: string; deliveredQuantity: number }[];
};

/** DEPARTED → ARRIVED : livraison à destination (chauffeur ou gestionnaire). */
export function registerTripArrival(tripId: string, body: ArrivalBody) {
  return apiFetch<ApiTrip>(`/api/v1/trips/${tripId}/arrive`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchTripSubmissions(tripId: string) {
  return apiFetch<MissionSubmission[]>(`/api/v1/trips/${tripId}/submissions`);
}

export type SubmissionBody = {
  changeType: "ADD" | "REMOVE";
  detailId?: string;
  itemType: string;
  description?: string;
  quantity?: number;
  notes?: string;
};

/** Chauffeur : chargement ajouté (ADD) ou retiré / refusé (REMOVE) en route. */
export function submitTripComplement(tripId: string, body: SubmissionBody) {
  return apiFetch<string>(`/api/v1/trips/${tripId}/submissions`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function approveTripSubmission(submissionId: string) {
  return apiFetch<ApiTrip>(`/api/v1/trips/submissions/${submissionId}/approve`, { method: "PATCH" });
}

export function rejectTripSubmission(submissionId: string, reason?: string) {
  return apiFetch<void>(`/api/v1/trips/submissions/${submissionId}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

/** Seuls NO_SHOW et CANCELLED sont manuels : le poste démarre au premier départ et finit à son heure de fin. */
export function updateAssignmentStatus(id: string, status: "NO_SHOW" | "CANCELLED") {
  return apiFetch<AssignmentResponse>(`/api/v1/assignments/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

// ── Dossiers documentaires : contrôle, versions, politique ─────────────────

export type DocumentTargetKind = "vehicle" | "driver" | "manager";

function documentsPath(kind: DocumentTargetKind, targetId: string) {
  return `/api/v1/${kind}s/${targetId}/documents`;
}

export function fetchTargetDocuments(kind: DocumentTargetKind, targetId: string) {
  return fetchPage<DriverDocumentResponse>(`${documentsPath(kind, targetId)}?page=0&size=100`);
}

export function fetchDocumentChecklist(kind: DocumentTargetKind, targetId: string) {
  return apiFetch<DocumentChecklistItem[]>(`${documentsPath(kind, targetId)}/checklist`);
}

export function fetchDocumentHistory(kind: DocumentTargetKind, targetId: string) {
  return apiFetch<DriverDocumentResponse[]>(`${documentsPath(kind, targetId)}/history`);
}

/** Correction d'une pièce encore en attente de contrôle. */
export function updateDocument(
  id: string,
  body: {
    docNumber?: string;
    issuer?: string;
    issueDate?: string;
    expiryDate?: string;
    licenseCategories?: string;
    notes?: string;
  }
) {
  return apiFetch<DriverDocumentResponse>(`/api/v1/documents/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function approveDocument(id: string) {
  return apiFetch<DriverDocumentResponse>(`/api/v1/documents/${id}/approve`, { method: "POST" });
}

export function rejectDocument(id: string, reason: string) {
  return apiFetch<DriverDocumentResponse>(`/api/v1/documents/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

/** Retrait du dossier : archivage, jamais d'effacement. */
export function archiveDocument(id: string, reason?: string) {
  const query = reason ? `?reason=${encodeURIComponent(reason)}` : "";
  return apiFetch<void>(`/api/v1/documents/${id}${query}`, { method: "DELETE" });
}

export function fetchPendingDocuments() {
  return apiFetch<DriverDocumentResponse[]>("/api/v1/documents/pending");
}

export function fetchMissingDocuments() {
  return apiFetch<MissingDocumentPiece[]>("/api/v1/documents/missing");
}

export function fetchDocumentCatalog() {
  return apiFetch<DocumentCatalogEntry[]>("/api/v1/documents/catalog");
}

export function setDocumentPolicy(targetType: string, docType: string, mandatory: boolean) {
  return apiFetch<void>(`/api/v1/documents/policies/${targetType}/${docType}`, {
    method: "PUT",
    body: JSON.stringify({ mandatory }),
  });
}

// ── Suivi des budgets ───────────────────────────────────────────────────────

export function fetchBudgetTracking(month: string, fleetId?: string) {
  const query = `month=${month}${fleetId ? `&fleetId=${fleetId}` : ""}`;
  return apiFetch<BudgetOverview>(`/api/v1/budget/budgets/tracking?${query}`);
}

export function fetchBudgetLedger(budgetId: string) {
  return apiFetch<BudgetLedger>(`/api/v1/budget/budgets/${budgetId}/ledger`);
}

// ── Dossier d'incident ──────────────────────────────────────────────────────

const INCIDENTS = "/api/v1/operations/incidents";

export function fetchMyIncidents() {
  return apiFetch<IncidentResponse[]>(`${INCIDENTS}/mine`);
}

export function fetchIncidentCase(id: string) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/case`);
}

export type IncidentTransitionBody = {
  status: string;
  handlerId?: string;
  note?: string;
  report?: string;
  rootCause?: string;
  correctiveAction?: string;
  responsibility?: string;
};

export function transitionIncident(id: string, body: IncidentTransitionBody) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/transition`, { method: "POST", body: JSON.stringify(body) });
}

export function updateIncidentCase(id: string, body: Record<string, unknown>) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/case`, { method: "PATCH", body: JSON.stringify(body) });
}

export function addIncidentAttachment(
  id: string,
  body: { kind: string; fileUrl: string; fileName?: string; mimeType?: string; sizeBytes?: number }
) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/attachments`, { method: "POST", body: JSON.stringify(body) });
}

export function addIncidentCost(
  id: string,
  body: { nature: string; amount: number; description?: string; receiptUrl: string; receiptName?: string; receiptMime?: string }
) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/costs`, { method: "POST", body: JSON.stringify(body) });
}

export function setIncidentImmobilization(id: string, immobilized: boolean, reason: string) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/immobilization`, {
    method: "PATCH",
    body: JSON.stringify({ immobilized, reason }),
  });
}

export function createIncidentRepairOrder(id: string, subject?: string) {
  return apiFetch<IncidentCase>(`${INCIDENTS}/${id}/repair-order`, { method: "POST", body: JSON.stringify({ subject }) });
}
