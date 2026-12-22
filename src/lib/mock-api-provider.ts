import { handleRepeatMock, NOT_HANDLED } from "@/lib/trips/repeat-mock";
import type {
  IncidentResponse,
  ApiDriver,
  ApiTrip,
  BudgetResponse,
  DriverAbsence,
  DriverDocumentResponse,
  ExpenseResponse,
  PageResponse,
  VehicleDocumentResponse,
} from "@/lib/api/types/manager";
import { CLOSURE_PATH, mockRequestReturnCorrection, mockTripClosure, mockValidateReturn } from "@/lib/trips/closure-mock";
import { computeDocStatus } from "@/lib/documents";
import { mockTripExpensesGet, mockTripExpensesPost } from "@/lib/trips/trip-expenses-mock";
import { getCurrentUser } from "@/lib/auth/session";
import { assertFiniteNumber } from "@/lib/numeric-input";
import {
  ACTIVE_ASSIGNMENT_STATUSES,
  IN_PROGRESS_TRIP_STATUSES,
  conflictMessage,
  findAssignmentConflict,
  findTripConflict,
  slotFromLocal,
  tripSlot,
} from "@/lib/scheduling/slots";
import {
  assertMockPlanLimit,
  buildActiveSubscriptions,
  buildComplianceReport,
  buildExpenseSummary,
  buildFleetKpi,
  buildFleetKpiHistory,
  buildVehicleKpiHistory,
  buildManagerKpis,
  buildManagerProfile,
  buildManagerSubscription,
  buildPublicStats,
  DEMO_MANAGER_ID,
  enabledFeaturesForPlan,
  getMockDatabase,
  linkDriverToVehicleForTrip,
  planWithFeatures,
  saveMockDatabase,
  unlinkDriverFromVehicleForTrip,
  type MockDatabase,
  type PendingSubscriptionRecord,
  type SubscriptionOrderRecord,
  type SubscriptionPlanRecord,
} from "@/lib/mock-store";
import { computeFuelConsumed, refueledDuringTrip } from "@/lib/trips/fuel";
import { mockChecklistDepartureError, mockChecklistGet, mockChecklistPost, mockChecklistPut } from "@/lib/trips/checklist-mock";
import { defaultLicenseCategoryFor, driverLicenseError } from "@/lib/drivers/license";
import { vehicleComplianceError } from "@/lib/vehicles/compliance";
import { overlappingAbsence } from "@/lib/drivers/status";
import { codeLabel } from "@/lib/labels";
import { mockTripCrewRequest } from "@/lib/trips/crew-mock";

function delay(ms = 150) {
  return new Promise((r) => setTimeout(r, ms));
}

function parsePath(path: string) {
  const [rawPathname, queryString = ""] = path.split("?");
  // L'abonnement est porté par l'entreprise (/organization/subscription) ; en démo, l'entreprise
  // de démonstration réutilise l'abonnement simulé historique.
  const pathname = rawPathname.replace(/^\/api\/v1\/organization\/subscription/, "/api/v1/fleet-managers/me/subscription");
  return { pathname, params: new URLSearchParams(queryString) };
}

function pageOf<T>(items: T[], page: number, size: number): PageResponse<T> {
  const start = page * size;
  const content = items.slice(start, start + size);
  const totalElements = items.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / size));
  return {
    content,
    page,
    size,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: content.length === 0,
  };
}

type MockDb = ReturnType<typeof getMockDatabase>;

/**
 * Mêmes règles que le backend (ResourceAvailabilityService) : véhicule hors maintenance,
 * conducteur actif, créneau libre de tout trajet ou affectation incompatible. Le mode
 * démo n'en appliquait aucune : un même véhicule pouvait être engagé plusieurs fois.
 */
function assertMockTripSlot(
  db: MockDb,
  params: { vehicleId: string; driverId: string; start: number; end: number; excludeTripId?: string }
) {
  if (!(params.end > params.start)) throw new Error("Le retour prévu doit être postérieur au départ prévu.");
  assertMockCrewQualified(db, params);
  assertMockDriverLicensed(db, params);
  const message = conflictMessage(
    findTripConflict(db.trips, db.assignments, {
      vehicleId: params.vehicleId,
      driverId: params.driverId,
      slot: { start: params.start, end: params.end },
      excludeTripId: params.excludeTripId,
    }),
    "trajet"
  );
  if (message) throw new Error(message);
}

/** Permis valide sur le créneau et couvrant la catégorie du type de véhicule (règle backend). */
function assertMockDriverLicensed(
  db: MockDb,
  params: { vehicleId: string; driverId: string; start: number; end: number }
) {
  const vehicle = db.vehicles.find((v) => v.id === params.vehicleId) as { vehicleTypeId?: string | null } | undefined;
  const typeCode = (db.references?.["vehicle-types"] ?? []).find((t) => t.id === vehicle?.vehicleTypeId)?.code;
  const validOn = localDate(params.end < 8e15 ? params.end : params.start);
  const message = driverLicenseError(
    (db.driverDocuments ?? []).filter((d) => d.driverId === params.driverId),
    defaultLicenseCategoryFor(typeCode),
    validOn
  );
  if (message) throw new Error(message);
}

/** Statut du jour (règle backend) : absence en cours → ON_LEAVE / SUSPENDED, parti → LEFT. */
function withEffectiveStatus(db: MockDb, driver: ApiDriver): ApiDriver {
  const today = localDate(Date.now());
  const absences = (db.driverAbsences ?? []).filter((a) => a.driverId === driver.userId && !a.cancelledAt);
  const contract = driver.contractStatus ?? (driver.status === "LEFT" ? "LEFT" : "ACTIVE");
  const current = overlappingAbsence(absences, today);
  const next = absences
    .filter((a) => a.startDate > today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null;
  const status = contract === "LEFT" ? "LEFT" : current ? (current.type === "SUSPENSION" ? "SUSPENDED" : "ON_LEAVE") : "ACTIVE";
  return { ...driver, contractStatus: contract, status, currentAbsence: current, nextAbsence: next };
}

/** Équipage qualifié (règle backend assertCrewQualified) : véhicule engageable et en règle, chauffeur présent. */
function assertMockCrewQualified(
  db: MockDb,
  params: { vehicleId: string; driverId: string; start: number; end: number }
) {
  const vehicle = db.vehicles.find((v) => v.id === params.vehicleId);
  if (vehicle && vehicle.status !== "AVAILABLE" && vehicle.status !== "ON_TRIP") {
    throw new Error(`Véhicule indisponible : ${codeLabel(vehicle.status, "vehicleStatus").toLowerCase()}.`);
  }
  const driver = db.drivers.find((d) => d.userId === params.driverId);
  if ((driver?.contractStatus ?? driver?.status) === "LEFT") {
    throw new Error("Ce chauffeur a quitté l'entreprise : réintégrez-le avant de l'engager.");
  }
  const from = localDate(params.start);
  const to = localDate(params.end < 8e15 ? params.end : params.start);
  const absence = overlappingAbsence(
    (db.driverAbsences ?? []).filter((a) => a.driverId === params.driverId),
    from,
    to
  );
  if (absence) {
    throw new Error(`Ce chauffeur est absent sur ce créneau (${codeLabel(absence.type)} du ${absence.startDate}${absence.endDate ? ` au ${absence.endDate}` : ""}).`);
  }
  const compliance = vehicleComplianceError(
    db.vehicleDocuments.filter((d) => d.vehicleId === params.vehicleId),
    to
  );
  if (compliance) throw new Error(compliance);
}

function mockDriverHasCommitments(db: MockDb, driverId: string, from: string, to: string | null): boolean {
  const start = new Date(`${from}T00:00:00`).getTime();
  const end = to ? new Date(`${to}T23:59:59`).getTime() : Number.MAX_SAFE_INTEGER;
  const open = (status: string) => !["COMPLETED", "CANCELLED", "NO_SHOW"].includes(status);
  const tripHit = db.trips.some((t) => {
    if (t.driverId !== driverId || !open(t.status) || !t.startDate) return false;
    const s0 = new Date(`${t.startDate}T${(t.startTime || "00:00:00").slice(0, 8)}`).getTime();
    const e0 = t.scheduledReturnDatetime ? new Date(t.scheduledReturnDatetime).getTime() : Number.MAX_SAFE_INTEGER;
    return s0 < end && e0 > start;
  });
  const assignmentHit = db.assignments.some(
    (a) => a.driverId === driverId && open(a.status) &&
      new Date(a.startDatetime).getTime() < end && new Date(a.endDatetime).getTime() > start
  );
  return tripHit || assignmentHit;
}

function localDate(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Incident grave (HIGH/CRITICAL) ouvert → véhicule immobilisé, trajet en cours interrompu ;
 * résolution → véhicule libéré si aucun autre incident grave ne le retient (règle backend
 * IncidentImpactService).
 */
function applyMockIncidentImpact(db: MockDb, incident: Record<string, unknown>) {
  const serious = incident.severity === "HIGH" || incident.severity === "CRITICAL";
  const open = !["RESOLVED", "CLOSED"].includes(String(incident.status));
  const vehicle = db.vehicles.find((v) => v.id === incident.vehicleId);
  const inProgress = db.trips.filter(
    (t) => t.vehicleId === incident.vehicleId && IN_PROGRESS_TRIP_STATUSES.has(t.status)
  ) as Array<ApiTrip & { interruptedAt?: string | null; resumedAt?: string | null; interrupted?: boolean }>;
  const now = new Date().toISOString();
  if (serious && open && !incident.vehicleImmobilized && vehicle) {
    const heldByOther = db.incidents.some(
      (i) => i.id !== incident.id && (i as Record<string, unknown>).vehicleImmobilized && i.vehicleId === vehicle.id
    );
    if (vehicle.status !== "MAINTENANCE" || heldByOther) {
      vehicle.status = "MAINTENANCE";
      incident.vehicleImmobilized = true;
      inProgress.filter((t) => !t.interrupted).forEach((t) => {
        t.interruptedAt = now;
        t.resumedAt = null;
        t.interrupted = true;
      });
    }
  } else if ((!serious || !open) && incident.vehicleImmobilized) {
    incident.vehicleImmobilized = false;
    const stillHeld = db.incidents.some(
      (i) => i.id !== incident.id && (i as Record<string, unknown>).vehicleImmobilized && i.vehicleId === incident.vehicleId
    );
    if (!stillHeld && vehicle?.status === "MAINTENANCE") {
      vehicle.status = inProgress.length > 0 ? "ON_TRIP" : "AVAILABLE";
      inProgress.filter((t) => t.interrupted).forEach((t) => {
        t.resumedAt = now;
        t.interrupted = false;
      });
    }
  }
}

/** Souscription en mode démo : mêmes règles que SubscriptionCheckoutService (paiement simulé). */
function mockCheckout(db: MockDb, planId: string, cycle: "MONTHLY" | "ANNUAL", persist: () => void) {
  const plan = db.subscriptionPlans.find((p) => p.id === planId);
  if (!plan) throw new Error("Plan tarifaire introuvable.");
  if (!plan.isActive) throw new Error(`Le plan « ${plan.name} » n'est plus proposé.`);
  const free = !plan.monthlyPrice;
  const amount = free ? 0 : cycle === "MONTHLY" ? plan.monthlyPrice : plan.annualPrice;
  if (amount == null) throw new Error(`Le plan « ${plan.name} » n'est pas proposé en facturation annuelle.`);
  const sub = buildManagerSubscription(db, DEMO_MANAGER_ID);
  const over: string[] = [];
  if (plan.maxFleets > 0 && sub.currentFleets > plan.maxFleets) over.push(`${sub.currentFleets} flottes pour ${plan.maxFleets} autorisées`);
  if (plan.maxVehicles > 0 && sub.currentVehicles > plan.maxVehicles) over.push(`${sub.currentVehicles} véhicules pour ${plan.maxVehicles} autorisés`);
  if (plan.maxDrivers > 0 && sub.currentDrivers > plan.maxDrivers) over.push(`${sub.currentDrivers} chauffeurs pour ${plan.maxDrivers} autorisés`);
  if (over.length) throw new Error(`Le plan « ${plan.name} » ne couvre pas votre usage actuel (${over.join(", ")}).`);
  db.subscriptionOrders = (db.subscriptionOrders ?? []).map((o) =>
    o.managerId === DEMO_MANAGER_ID && o.status === "PENDING" ? { ...o, status: "CANCELLED" as const } : o
  );
  const now = new Date().toISOString();
  const order: SubscriptionOrderRecord = {
    id: `order-${Date.now()}`,
    managerId: DEMO_MANAGER_ID,
    planId: plan.id,
    planName: plan.name,
    billingCycle: free ? null : cycle,
    amount,
    currency: plan.currency,
    status: "PENDING",
    paymentProvider: free ? "NONE" : "SIMULATOR",
    paymentReference: free ? null : `SIM-${Date.now().toString(36).toUpperCase()}`,
    periodStart: null,
    periodEnd: null,
    createdAt: now,
    paidAt: null,
    paymentInstructions: free ? null : "Paiement simulé (service de paiement non encore branché) : confirmez-le depuis votre écran d'abonnement.",
    simulation: !free,
  };
  db.subscriptionOrders.unshift(order);
  if (free) applyMockPaidPeriod(db, order);
  persist();
  return order;
}

/** Même plan encore actif : période ajoutée à la fin en cours ; sinon elle démarre aujourd'hui. */
function applyMockPaidPeriod(db: MockDb, order: SubscriptionOrderRecord) {
  const today = new Date().toISOString().slice(0, 10);
  const current = db.managerSubscriptions[order.managerId];
  const plan = db.subscriptionPlans.find((p) => p.id === order.planId);
  const free = !plan?.monthlyPrice;
  const addPeriod = (from: string) => {
    const d = new Date(`${from}T00:00:00`);
    if (order.billingCycle === "ANNUAL") d.setFullYear(d.getFullYear() + 1);
    else d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  };
  const extend = !free && current?.planId === order.planId && current.subscriptionStatus === "ACTIVE"
    && !!current.subscriptionEnd && current.subscriptionEnd >= today;
  const start = extend ? current!.subscriptionEnd! : today;
  const end = free ? null : addPeriod(start);
  db.managerSubscriptions[order.managerId] = {
    planId: order.planId,
    subscriptionStatus: "ACTIVE",
    subscriptionStart: extend ? current!.subscriptionStart : today,
    subscriptionEnd: end,
    billingCycle: free ? null : order.billingCycle,
  };
  order.status = "PAID";
  order.paidAt = new Date().toISOString();
  order.periodStart = start;
  order.periodEnd = end;
}

function idFromPath(pathname: string, prefix: string): string | null {
  const re = new RegExp(`^${prefix.replace(/\//g, "\\/")}/([^/?]+)$`);
  const m = pathname.match(re);
  return m?.[1] ?? null;
}

function referenceKind(pathname: string): string | null {
  const m = pathname.match(/^\/api\/v1\/admin\/resources\/([^/]+)/);
  return m?.[1] ?? null;
}

function daysUntil(expiryDate?: string | null): number {
  if (!expiryDate) return 999;
  return Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

// Mode démo : mêmes pièces que le backend, les documents du jeu d'essai sont réputés approuvés.
/** Règles et modèles de postes par défaut du backend (démo hors ligne). */
const MOCK_WORK_RULES = { maxShiftHours: 12, minRestHours: 11, maxWeeklyHours: 60, maxConsecutiveDays: 6 };
const MOCK_SHIFT_TEMPLATES = [
  { id: "tpl-morning", name: "Matin", startTime: "06:00:00", endTime: "14:00:00", sortOrder: 1 },
  { id: "tpl-day", name: "Journée", startTime: "08:00:00", endTime: "17:00:00", sortOrder: 2 },
  { id: "tpl-afternoon", name: "Après-midi", startTime: "14:00:00", endTime: "22:00:00", sortOrder: 3 },
  { id: "tpl-night", name: "Nuit", startTime: "22:00:00", endTime: "06:00:00", sortOrder: 4 },
];

const MOCK_CATALOG: Array<[string, string, boolean]> = [
  ["VEHICLE", "INSURANCE", true], ["VEHICLE", "TECHNICAL_CONTROL", true], ["VEHICLE", "REGISTRATION", true],
  ["VEHICLE", "TAX_STICKER", false], ["VEHICLE", "TRANSPORT_PERMIT", false],
  ["DRIVER", "DRIVING_LICENSE", true], ["DRIVER", "MEDICAL_CERT", false], ["DRIVER", "PROFESSIONAL_CARD", false],
  ["DRIVER", "WORK_CONTRACT", false], ["DRIVER", "ID_CARD", false],
  ["MANAGER", "ID_CARD", false], ["MANAGER", "WORK_CONTRACT", false],
];

function mockDocumentCatalog() {
  return MOCK_CATALOG.map(([targetType, docType, legal]) => ({
    targetType, docType, legal, mandatory: legal, expiryRequired: docType !== "REGISTRATION",
  }));
}

function mockTargetDocs(db: MockDb, kind: string, id: string): Array<{ docType: string; expiryDate?: string | null; id: string; status?: string }> {
  if (kind === "vehicles") return db.vehicleDocuments.filter((d) => d.vehicleId === id);
  if (kind === "drivers") return (db.driverDocuments ?? []).filter((d) => d.driverId === id);
  return [];
}

function mockChecklist(db: MockDb, kind: string, id: string) {
  const target = kind === "vehicles" ? "VEHICLE" : kind === "drivers" ? "DRIVER" : "MANAGER";
  const docs = mockTargetDocs(db, kind, id);
  return MOCK_CATALOG.filter(([t]) => t === target).map(([, docType, legal]) => {
    const doc = docs.find((d) => d.docType === docType);
    const status = doc ? computeDocStatus(doc.expiryDate) : null;
    return {
      docType, legal, mandatory: legal,
      state: !doc ? "MISSING" : status === "EXPIRED" ? "EXPIRED" : status === "EXPIRING_SOON" ? "EXPIRING" : "OK",
      expiryDate: doc?.expiryDate ?? null, documentId: doc?.id ?? null, renewalPending: false,
    };
  });
}

/** Mode démo : dossier minimal d'un incident du jeu d'essai. */
function mockIncidentCase(incident: IncidentResponse) {
  return {
    incident,
    details: { insuranceStatus: "NONE", responsibility: "UNDETERMINED", injuries: false, thirdPartyInvolved: false },
    tripCode: null, handlerName: null, reportedByName: incident.reportedBy ?? null, vehicleStatus: null,
    vehicleImmobilized: false, vehicleDrivable: true, attachments: [], timeline: [], costs: [],
    approvedCosts: 0, pendingCosts: 0, netCost: 0, closureGaps: [], handlers: [],
  };
}

// Démo hors ligne : synthèses minimales pour les écrans entreprise, calculées sur le jeu de données local.
function mockCompanyOverview(db: MockDb) {
  const fleets = db.fleets.map((f) => {
    const vehicles = db.vehicles.filter((v) => v.fleetId === f.id && v.status !== "RETIRED");
    const drivers = db.drivers.filter((d) => d.fleetId === f.id && d.status !== "LEFT");
    const count = (status: string) => vehicles.filter((v) => v.status === status).length;
    return {
      id: f.id,
      name: f.name,
      siteName: null,
      managerId: null,
      managerName: null,
      managerStatus: "ACTIVE",
      vehicles: vehicles.length,
      available: count("AVAILABLE"),
      onTrip: count("ON_TRIP"),
      inMaintenance: count("MAINTENANCE"),
      immobilized: count("IMMOBILIZED"),
      drivers: drivers.length,
      driversAvailable: drivers.filter((d) => d.status === "ACTIVE").length,
      activeTrips: db.trips.filter((t) => t.fleetId === f.id && (t.status === "DEPARTED" || t.status === "ARRIVED")).length,
      openIncidents: 0,
      budget: null,
      consumed: 0,
      pendingExpenses: 0,
    };
  });
  const drivers = fleets.reduce((sum, f) => sum + f.drivers, 0);
  const available = fleets.reduce((sum, f) => sum + f.driversAvailable, 0);
  return {
    fleets,
    staff: { managers: 1, managersActive: 1, managersSuspended: 0, drivers, driversAvailable: available, driversAbsent: 0, driversSuspended: 0 },
    operations: {
      plannedToday: 0,
      activeTrips: fleets.reduce((sum, f) => sum + f.activeTrips, 0),
      overdueTrips: 0,
      completedThisMonth: 0,
      distanceThisMonth: 0,
      openIncidents: 0,
      criticalIncidents: 0,
      pendingLoadChanges: 0,
    },
    expensesToApprove: { count: 0, amount: 0 },
    costsThisMonth: [],
    costTrend: [],
    documents: {
      totalDocuments: 0,
      validDocuments: 0,
      expiringSoonDocuments: 0,
      expiredDocuments: 0,
      missingDocuments: 0,
      pendingDocuments: 0,
      rejectedDocuments: 0,
      compliantTargets: 0,
      totalTargets: 0,
      complianceRate: 100,
    },
    recent: [],
  };
}

function mockOrganizationProfile(db: MockDb) {
  return {
    adminId: "demo",
    organizationName: "FleetMan Démo",
    logoUrl: null,
    firstName: null,
    lastName: null,
    email: null,
    phone: null,
    managerCount: 1,
    fleetCount: db.fleets.length,
    vehicleCount: db.vehicles.length,
    driverCount: db.drivers.length,
    legalName: null,
    legalForm: null,
    registrationNumber: null,
    taxId: null,
    sector: null,
    address: null,
    city: null,
    country: "CM",
    companyPhone: null,
    companyEmail: null,
    website: null,
    createdAt: null,
    siteCount: 0,
    completeness: 100,
    missingFields: [],
  };
}

function mockOrganizationStructure(db: MockDb) {
  return {
    sites: [],
    fleets: db.fleets.map((f) => ({
      id: f.id,
      name: f.name,
      siteId: null,
      managerId: null,
      managerName: null,
      managerStatus: "ACTIVE",
      vehicleCount: db.vehicles.filter((v) => v.fleetId === f.id).length,
      driverCount: db.drivers.filter((d) => d.fleetId === f.id).length,
    })),
    managers: [],
  };
}

function mockBillingOverview() {
  return {
    companies: 0,
    payingCompanies: 0,
    freeCompanies: 0,
    pendingRequests: 0,
    monthlyRecurringRevenue: 0,
    annualRecurringRevenue: 0,
    collectedThisMonth: 0,
    collectedTotal: 0,
    pendingOrders: 0,
    pendingOrdersAmount: 0,
    states: [],
    plans: [],
    revenue: [],
    expiringSoon: [],
    paymentSimulation: true,
  };
}

export class MockApiProvider {
  private static db(): MockDatabase {
    return getMockDatabase();
  }

  private static persist(db: MockDatabase) {
    saveMockDatabase(db);
  }

  static async upload(
    file: File,
    category = "document"
  ): Promise<{ fileUrl: string; originalName: string; mimeType: string; sizeBytes: number }> {
    await delay();
    const allowed = [".pdf", ".jpg", ".jpeg", ".png", ".webp"];
    const ext = file.name.includes(".")
      ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
      : "";
    if (!allowed.includes(ext)) {
      throw new Error("Format non autorisé. Utilisez PDF, JPEG, PNG ou WebP.");
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error("Fichier trop volumineux (max 10 Mo).");
    }
    return {
      fileUrl: URL.createObjectURL(file),
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
    };
  }

  /** Routes des trajets répétés, servies par lib/trips/repeat-mock. */
  private static repeatRoute(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body: Record<string, unknown> | undefined, db: MockDatabase) {
    const { pathname, params } = parsePath(path);
    return handleRepeatMock(method, pathname, params, body, {
      db: db as unknown as Parameters<typeof handleRepeatMock>[4]["db"],
      persist: () => this.persist(db),
      createTrip: (tripBody) => this.post("/api/v1/trips", tripBody),
    });
  }

  static async get(path: string): Promise<unknown> {
    await delay();
    const db = this.db();
    const repeated = await this.repeatRoute("GET", path, undefined, db); // trajets répétés (lib/trips/repeat-mock)
    if (repeated !== NOT_HANDLED) return repeated;
    const { pathname, params } = parsePath(path);
    const crew = mockTripCrewRequest("GET", pathname, params, {}, db);
    if (crew !== undefined) return crew;

    // Check-list avant départ (agent F).
    const checklistResult = mockChecklistGet(db.trips, pathname, params);
    if (checklistResult !== undefined) return checklistResult;
    const tripExpenses = mockTripExpensesGet(db, pathname);
    if (tripExpenses) return tripExpenses;

    // Auth / health
    if (pathname === "/api/v1/health/public-stats") return buildPublicStats(db);
    if (pathname.startsWith("/api/v1/admin/super/dashboard-stats")) {
      const stats = buildPublicStats(db);
      return {
        activeAdmins: stats.activeAdmins,
        activeManagers: stats.activeManagers,
        totalFleets: stats.totalFleets,
        managedVehicles: stats.managedVehicles,
        totalDrivers: stats.totalDrivers,
        period: "7d",
        signupTrend: [
          { label: "Lun", count: 3 },
          { label: "Mar", count: 5 },
          { label: "Mer", count: 2 },
          { label: "Jeu", count: 8 },
          { label: "Ven", count: 4 },
        ],
        userDistribution: [
          { name: "Admin", value: stats.activeAdmins, color: "#2696e4" },
          { name: "Manager", value: stats.activeManagers, color: "#10B981" },
          { name: "Driver", value: stats.totalDrivers, color: "#F59E0B" },
        ],
      };
    }
    if (pathname === "/api/v1/admin/super/admins") {
      return db.users.filter((u) => u.roles.includes("FLEET_ADMIN"));
    }
    if (pathname === "/api/v1/public/stats") {
      const done = (db.trips ?? []).filter((tr) => tr.status === "COMPLETED");
      return {
        vehicles: (db.vehicles ?? []).length,
        drivers: (db.drivers ?? []).length,
        completedTrips: done.length,
        kilometers: Math.round(done.reduce((sum, tr) => sum + Number(tr.computedDistanceKm ?? 0), 0)),
      };
    }
    if (pathname === "/api/v1/public/subscription-plans") {
      return db.subscriptionPlans
        .filter((p) => p.isActive)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.monthlyPrice - b.monthlyPrice)
        .map((p) => planWithFeatures(db, p));
    }
    if (pathname === "/api/v1/fleet-managers/me/subscription/orders") {
      return (db.subscriptionOrders ?? []).filter((o) => o.managerId === DEMO_MANAGER_ID);
    }

    // Manager profile & KPIs
    if (pathname === "/api/v1/fleet-managers/kpis") return buildManagerKpis(db);
    if (pathname === "/api/v1/fleet-managers/me") return buildManagerProfile(db);
    if (pathname === "/api/v1/fleet-managers/me/subscription") {
      return buildManagerSubscription(db, DEMO_MANAGER_ID);
    }

    // Fleets
    if (pathname === "/api/v1/fleets") return db.fleets;
    const fleetId = idFromPath(pathname, "/api/v1/fleets");
    if (fleetId) {
      const fleet = db.fleets.find((f) => f.id === fleetId);
      if (!fleet) throw new Error("Flotte introuvable");
      return fleet;
    }

    if (pathname === "/api/v1/vehicles/lookup/vehicle-types") {
      return (db.references["vehicle-types"] ?? []).map((t) => ({ id: t.id, label: t.label, code: t.code }));
    }
    const absencesOf = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/absences$/);
    if (absencesOf) {
      return (db.driverAbsences ?? [])
        .filter((a) => a.driverId === absencesOf[1])
        .sort((a, b) => b.startDate.localeCompare(a.startDate));
    }

    // Vehicles
    if (pathname === "/api/v1/vehicles") {
      const fleetFilter = params.get("fleetId");
      return fleetFilter
        ? db.vehicles.filter((v) => v.fleetId === fleetFilter)
        : db.vehicles;
    }
    const vehicleId = idFromPath(pathname, "/api/v1/vehicles");
    if (vehicleId) {
      const v = db.vehicles.find((x) => x.id === vehicleId);
      if (!v) throw new Error("Véhicule introuvable");
      return v;
    }

    const driverId = idFromPath(pathname, "/api/v1/drivers");
    if (driverId && !pathname.includes("/documents") && !pathname.includes("/assign-vehicle")) {
      const d = db.drivers.find((x) => x.userId === driverId);
      if (!d) throw new Error("Conducteur introuvable");
      return withEffectiveStatus(db, d);
    }

    const vehicleDocs = pathname.match(/^\/api\/v1\/vehicles\/([^/]+)\/documents$/);
    if (vehicleDocs) {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      const list = db.vehicleDocuments.filter((d) => d.vehicleId === vehicleDocs[1]);
      return pageOf(list, page, size);
    }

    const driverDocs = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/documents$/);
    if (driverDocs) {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      const list = db.driverDocuments.filter((d) => d.driverId === driverDocs[1]);
      return pageOf(list, page, size);
    }

    // Drivers
    if (pathname === "/api/v1/drivers") {
      let list = db.drivers;
      const fleetFilter = params.get("fleetId");
      const assigned = params.get("isAssigned");
      if (fleetFilter) list = list.filter((d) => d.fleetId === fleetFilter);
      if (assigned === "true") list = list.filter((d) => !!d.assignedVehicleId);
      if (assigned === "false") list = list.filter((d) => !d.assignedVehicleId);
      return list.map((d) => withEffectiveStatus(db, d));
    }

    // Trips
    const closureGet = pathname.match(CLOSURE_PATH);
    if (closureGet && !closureGet[2]) {
      const t = db.trips.find((x) => x.id === closureGet[1]);
      if (!t) throw new Error("Trajet introuvable");
      return mockTripClosure(t);
    }
    if (/^\/api\/v1\/trips\/[^/]+\/submissions$/.test(pathname)) {
      return [];
    }
    if (pathname === "/api/v1/trips/my-active") {
      const userId = params.get("driverId");
      const active = db.trips.find(
        (trip) =>
          (trip.status === "DEPARTED" || trip.status === "ARRIVED") &&
          (!userId || trip.driverId === userId)
      );
      if (!active) throw new Error("Aucun trajet actif");
      return active;
    }
    if (pathname === "/api/v1/trips/my-history") {
      const history = db.trips
        .filter((trip) => trip.status === "COMPLETED" || trip.status === "CANCELLED")
        .sort((a, b) =>
          `${b.startDate}${b.startTime}`.localeCompare(`${a.startDate}${a.startTime}`)
        );
      return history;
    }
    if (pathname === "/api/v1/trips/open") {
      return db.trips.filter((t) => t.status === "DEPARTED" || t.status === "ARRIVED" || t.status === "RETURN_DECLARED");
    }
    if (pathname === "/api/v1/trips") {
      let list = db.trips;
      const status = params.get("status");
      const vehicleId = params.get("vehicleId");
      if (status) list = list.filter((t) => t.status === status);
      if (vehicleId) list = list.filter((t) => t.vehicleId === vehicleId);
      return list;
    }
    const tripId = idFromPath(pathname, "/api/v1/trips");
    if (tripId) {
      const t = db.trips.find((x) => x.id === tripId);
      if (!t) throw new Error("Trajet introuvable");
      return t;
    }
    const tripByCode = pathname.match(/^\/api\/v1\/trips\/code\/([^/]+)$/);
    if (tripByCode) {
      const code = decodeURIComponent(tripByCode[1]).toUpperCase();
      const t = db.trips.find((x) => x.tripCode?.toUpperCase() === code);
      if (!t) throw new Error("Trajet introuvable");
      return t;
    }

    // Budgets
    if (pathname === "/api/v1/budget/budgets") return db.budgets;
    if (pathname === "/api/v1/budget/budgets/company") return db.budgets;
    if (pathname === "/api/v1/organization/expense-policy") {
      return { approvalThreshold: (db as MockDb & { expenseThreshold?: number }).expenseThreshold ?? 100000 };
    }
    if (pathname === "/api/v1/trips/availability") {
      return {
        vehicles: db.vehicles
          .filter((v) => v.status === "AVAILABLE" || v.status === "ON_TRIP")
          .map((v) => ({ id: v.id, licensePlate: v.licensePlate, brand: v.brand ?? null, model: v.model ?? null, fleetId: v.fleetId, fleetName: null, status: v.status, vehicleType: null, requiredLicenseCategory: null, reservedForDriverId: null })),
        drivers: db.drivers
          .filter((d) => d.status === "ACTIVE")
          .map((d) => ({ id: d.userId, firstName: d.firstName ?? null, lastName: d.lastName ?? null, phone: d.phone ?? null, fleetId: d.fleetId, fleetName: null, reservedForVehicleId: null })),
        unavailableVehicles: 0,
        unavailableDrivers: 0,
      };
    }
    if (pathname === "/api/v1/organization/overview") return mockCompanyOverview(db);
    if (pathname === "/api/v1/organization/profile") return mockOrganizationProfile(db);
    if (pathname === "/api/v1/organization/structure") return mockOrganizationStructure(db);
    if (pathname === "/api/v1/organization/sites") return [];
    if (pathname === "/api/v1/organization/vehicles") return db.vehicles;
    if (pathname === "/api/v1/organization/drivers") return db.drivers;
    if (pathname === "/api/v1/organization/trips") return db.trips;
    if (pathname === "/api/v1/organization/incidents") return db.incidents;
    if (pathname === "/api/v1/admin/super/billing/overview") return mockBillingOverview();
    if (pathname === "/api/v1/admin/super/billing/companies" || pathname === "/api/v1/admin/super/billing/orders") return [];
    if (pathname === "/api/v1/budget/expenses/company") {
      const adminOnly = params.get("adminOnly") === "true";
      return db.expenses.filter((e) => !adminOnly || (e.status === "PENDING" && e.approvalLevel === "ADMIN"));
    }
    const budgetId = idFromPath(pathname, "/api/v1/budget/budgets");
    if (budgetId && !pathname.endsWith("/recalculate")) {
      const b = db.budgets.find((x) => x.id === budgetId);
      if (!b) throw new Error("Budget introuvable");
      return b;
    }

    // Expenses
    if (pathname === "/api/v1/budget/expenses") return db.expenses;
    if (pathname === "/api/v1/budget/expenses/summary") return buildExpenseSummary(db);
    const expenseId = idFromPath(pathname, "/api/v1/budget/expenses");
    if (expenseId && !pathname.endsWith("/approve") && !pathname.endsWith("/reject")) {
      const e = db.expenses.find((x) => x.id === expenseId);
      if (!e) throw new Error("Dépense introuvable");
      return e;
    }

    // Schedules
    if (pathname === "/api/v1/schedules") {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      return pageOf(db.schedules, page, size);
    }
    const scheduleId = idFromPath(pathname, "/api/v1/schedules");
    if (scheduleId && !pathname.includes("/publish") && !pathname.includes("/archive")) {
      const s = db.schedules.find((x) => x.id === scheduleId);
      if (!s) throw new Error("Planning introuvable");
      return s;
    }

    // Assignments
    if (pathname === "/api/v1/assignments/work-check") {
      return { violations: [], limits: MOCK_WORK_RULES };
    }
    if (pathname === "/api/v1/organization/work-rules") return MOCK_WORK_RULES;
    if (pathname === "/api/v1/planning/shift-templates") return MOCK_SHIFT_TEMPLATES;
    const scheduleAssignments = pathname.match(/^\/api\/v1\/assignments\/schedule\/([^/]+)$/);
    if (scheduleAssignments) {
      const list = db.assignments.filter((a) => a.scheduleId === scheduleAssignments[1]);
      return pageOf(list, Number(params.get("page") ?? 0), Number(params.get("size") ?? 200));
    }
    if (pathname === "/api/v1/assignments/conflicts") {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      // Chevauchement réel (même véhicule ou même conducteur) entre affectations actives.
      const conflicts = db.assignments.filter(
        (a) =>
          ACTIVE_ASSIGNMENT_STATUSES.has(a.status) &&
          findAssignmentConflict(db.assignments, [], {
            vehicleId: a.vehicleId,
            driverId: a.driverId,
            slot: { start: new Date(a.startDatetime).getTime(), end: new Date(a.endDatetime).getTime() },
            excludeAssignmentId: a.id,
          }) !== null
      );
      return pageOf(conflicts, page, size);
    }
    if (pathname === "/api/v1/assignments") {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 100);
      return pageOf(db.assignments, page, size);
    }
    const driverAssignmentsToday = pathname.match(
      /^\/api\/v1\/assignments\/driver\/([^/]+)\/today$/
    );
    if (driverAssignmentsToday) {
      const driverId = driverAssignmentsToday[1];
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      const today = new Date().toISOString().slice(0, 10);
      const list = db.assignments.filter(
        (assignment) =>
          assignment.driverId === driverId && assignment.startDatetime.startsWith(today)
      );
      return pageOf(list, page, size);
    }
    const driverAssignments = pathname.match(/^\/api\/v1\/assignments\/driver\/([^/]+)$/);
    if (driverAssignments) {
      const driverId = driverAssignments[1];
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      const list = db.assignments
        .filter((assignment) => assignment.driverId === driverId)
        .sort((a, b) => a.startDatetime.localeCompare(b.startDatetime));
      return pageOf(list, page, size);
    }

    // Operations
    if (pathname === "/api/v1/operations/incidents/mine") return db.incidents;
    const incidentCase = pathname.match(/^\/api\/v1\/operations\/incidents\/([^/]+)\/case$/);
    if (incidentCase) {
      const incident = db.incidents.find((i) => i.id === incidentCase[1]);
      if (!incident) throw new Error("Incident introuvable.");
      return mockIncidentCase(incident);
    }
    if (pathname === "/api/v1/operations/incidents") return db.incidents;
    if (pathname === "/api/v1/operations/maintenances") return db.maintenances;
    if (pathname === "/api/v1/operations/fuel-recharges") return db.fuelRecharges;

    // Documents
    if (pathname === "/api/v1/documents/pending" || pathname === "/api/v1/documents/missing") return [];
    if (pathname === "/api/v1/documents/catalog") return mockDocumentCatalog();
    const docChecklist = pathname.match(/^\/api\/v1\/(vehicles|drivers|managers)\/([^/]+)\/documents\/checklist$/);
    if (docChecklist) return mockChecklist(db, docChecklist[1], docChecklist[2]);
    const docHistory = pathname.match(/^\/api\/v1\/(vehicles|drivers|managers)\/([^/]+)\/documents\/history$/);
    if (docHistory) return mockTargetDocs(db, docHistory[1], docHistory[2]);
    const managerDocs = pathname.match(/^\/api\/v1\/managers\/([^/]+)\/documents$/);
    if (managerDocs) return pageOf([], 0, 100);
    if (pathname === "/api/v1/documents/compliance-report") return buildComplianceReport(db);
    if (pathname === "/api/v1/documents/expiring") {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      return pageOf(db.expiringDocuments, page, size);
    }
    if (pathname === "/api/v1/documents/expired") {
      const page = Number(params.get("page") ?? 0);
      const size = Number(params.get("size") ?? 50);
      return pageOf(db.expiredDocuments, page, size);
    }

    // Alerts
    if (pathname === "/api/v1/alerts/events/count-unread") {
      return { count: db.alerts.filter((a) => a.unread).length };
    }
    if (pathname === "/api/v1/alerts/events/unread") {
      return db.alerts.filter((a) => a.unread);
    }
    if (pathname === "/api/v1/alerts/events") return db.alerts;

    // KPIs
    const kpiHistory = pathname.match(/^\/api\/v1\/kpis\/fleet\/([^/]+)\/history$/);
    if (kpiHistory) {
      const fid = kpiHistory[1];
      const period = params.get("period") ?? "MONTHLY";
      const from = params.get("from") ?? new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
      const to = params.get("to") ?? new Date().toISOString().slice(0, 10);
      return buildFleetKpiHistory(fid, period, from, to);
    }

    const vehicleKpiHistory = pathname.match(/^\/api\/v1\/kpis\/vehicle\/([^/]+)\/history$/);
    if (vehicleKpiHistory) {
      const vid = vehicleKpiHistory[1];
      const vehicle = db.vehicles.find((v) => v.id === vid);
      const fleetId = vehicle?.fleetId ?? db.fleets[0]?.id ?? "f1";
      const period = params.get("period") ?? "MONTHLY";
      const from = params.get("from") ?? new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
      const to = params.get("to") ?? new Date().toISOString().slice(0, 10);
      return buildVehicleKpiHistory(vid, fleetId, period, from, to);
    }

    const vehicleKpi = pathname.match(/^\/api\/v1\/kpis\/vehicle\/([^/?]+)$/);
    if (vehicleKpi) {
      const vid = vehicleKpi[1];
      const vehicle = db.vehicles.find((v) => v.id === vid);
      const fleetId = vehicle?.fleetId ?? db.fleets[0]?.id ?? "f1";
      const period = params.get("period") ?? "MONTHLY";
      const history = buildVehicleKpiHistory(
        vid,
        fleetId,
        period,
        new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
        new Date().toISOString().slice(0, 10)
      );
      return history[history.length - 1] ?? buildFleetKpi(fleetId, period);
    }

    const kpiFleet = pathname.match(/^\/api\/v1\/kpis\/fleet\/([^/?]+)$/);
    if (kpiFleet) {
      const period = params.get("period") ?? "MONTHLY";
      return buildFleetKpi(kpiFleet[1], period);
    }

    // Geofencing
    if (pathname === "/api/v1/geofence/my-zones") return db.geofenceZones;
    if (pathname === "/api/v1/geofence/zones") {
      const fleet = params.get("fleetId");
      return fleet ? db.geofenceZones.filter((z) => z.fleetId === fleet) : db.geofenceZones;
    }
    if (pathname === "/api/v1/geofence/status") return { enabled: false, alertMode: "poll" };
    if (pathname === "/api/v1/geofence/alerts") return [];

    // Admin — managers
    if (pathname === "/api/v1/admin/management/managers") return db.fleetManagers;
    const mgrId = idFromPath(pathname, "/api/v1/admin/management/managers");
    if (mgrId && !pathname.endsWith("/toggle")) {
      const m = db.fleetManagers.find((x) => x.id === mgrId);
      if (!m) throw new Error("Gestionnaire introuvable");
      return m;
    }

    // Admin — references
    const refKind = referenceKind(pathname);
    if (refKind && refKind !== "vehicle-types") {
      const refId = idFromPath(pathname, `/api/v1/admin/resources/${refKind}`);
      if (refId) {
        const item = (db.references[refKind] ?? []).find((x) => x.id === refId);
        if (!item) throw new Error("Référentiel introuvable");
        return item;
      }
      return db.references[refKind] ?? [];
    }
    if (pathname === "/api/v1/admin/resources/vehicle-types") return db.references["vehicle-types"] ?? [];
    const vtId = idFromPath(pathname, "/api/v1/admin/resources/vehicle-types");
    if (vtId) {
      const item = (db.references["vehicle-types"] ?? []).find((x) => x.id === vtId);
      if (!item) throw new Error("Type véhicule introuvable");
      return item;
    }

    // Super admin — plans & subscriptions
    if (pathname === "/api/v1/admin/super/plans") return db.subscriptionPlans.map((p) => planWithFeatures(db, p));
    if (pathname === "/api/v1/admin/super/subscriptions/orders") return db.subscriptionOrders ?? [];
    if (pathname === "/api/v1/admin/super/subscriptions/pending") return db.pendingSubscriptions;
    if (pathname === "/api/v1/admin/super/subscriptions/history") {
      return [...db.subscriptionHistory].sort(
        (a, b) => new Date(b.processedAt).getTime() - new Date(a.processedAt).getTime()
      );
    }
    if (pathname === "/api/v1/admin/super/subscriptions/active") {
      return buildActiveSubscriptions(db);
    }
    if (pathname === "/api/v1/admin/super/settings/subscription-grace-days") {
      return { graceDays: db.subscriptionGraceDays ?? 7 };
    }
    const subDocsGet = pathname.match(/^\/api\/v1\/admin\/super\/subscriptions\/([^/]+)\/documents$/);
    if (subDocsGet) {
      return db.subscriptionDocuments[subDocsGet[1]] ?? [];
    }
    const planFeaturesGet = pathname.match(/^\/api\/v1\/admin\/super\/plans\/([^/]+)\/features$/);
    if (planFeaturesGet) {
      const planId = planFeaturesGet[1];
      return db.planFeatures[planId] ?? enabledFeaturesForPlan(planId);
    }

    console.warn("[MOCK] GET non géré:", path);
    return [];
  }

  /** Cycle de vie véhicule / chauffeur (règles backend 055) ; undefined si la route n'est pas concernée. */
  private static postLifecycle(db: MockDb, pathname: string, body: Record<string, unknown>): unknown {
    const today = localDate(Date.now());
    const retire = pathname.match(/^\/api\/v1\/vehicles\/([^/]+)\/retire$/);
    if (retire) {
      const vehicle = db.vehicles.find((v) => v.id === retire[1]);
      if (!vehicle) throw new Error("Véhicule introuvable");
      if (vehicle.status === "RETIRED") throw new Error("Ce véhicule a déjà été retiré du parc.");
      if (vehicle.status === "ON_TRIP") throw new Error("Ce véhicule est en trajet : enregistrez d'abord son retour.");
      const type = String(body.retirementType ?? "");
      const retiredAt = String(body.retiredAt ?? today);
      if (retiredAt > today) throw new Error("Retrait du parc invalide : la date de sortie ne peut pas être dans le futur");
      if (type === "OTHER" && !body.reason) throw new Error("Retrait du parc invalide : précisez le motif de la sortie");
      db.drivers.forEach((d) => {
        if (d.assignedVehicleId === vehicle.id) d.assignedVehicleId = null;
      });
      vehicle.currentDriverId = null;
      vehicle.status = "RETIRED";
      vehicle.lifecycle = {
        statusReason: null,
        statusChangedAt: new Date().toISOString(),
        retiredAt,
        retirementType: type,
        retirementReason: body.reason ? String(body.reason) : null,
        salePrice: type === "SOLD" && body.salePrice != null ? Number(body.salePrice) : null,
      };
      return vehicle;
    }
    const assign = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/(assign-vehicle|unassign-vehicle)$/);
    if (assign) {
      const driver = db.drivers.find((d) => d.userId === assign[1]);
      if (!driver) throw new Error("Chauffeur introuvable.");
      const previous = db.vehicles.find((v) => v.id === driver.assignedVehicleId);
      if (assign[2] === "unassign-vehicle") {
        if (previous) previous.currentDriverId = null;
        driver.assignedVehicleId = null;
        return null;
      }
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      if (!vehicle) throw new Error("Véhicule introuvable");
      if (vehicle.fleetId !== driver.fleetId) throw new Error("Ce chauffeur n'appartient pas à cette flotte.");
      if (vehicle.status === "RETIRED" || vehicle.status === "IMMOBILIZED") {
        throw new Error(`Ce véhicule n'est pas utilisable actuellement (${codeLabel(vehicle.status).toLowerCase()}).`);
      }
      const typeCode = (db.references?.["vehicle-types"] ?? []).find((t) => t.id === vehicle.vehicleTypeId)?.code;
      const licence = driverLicenseError(
        (db.driverDocuments ?? []).filter((d) => d.driverId === driver.userId),
        defaultLicenseCategoryFor(typeCode),
        today
      );
      if (licence) throw new Error(licence);
      const compliance = vehicleComplianceError(db.vehicleDocuments.filter((d) => d.vehicleId === vehicle.id), today);
      if (compliance) throw new Error(compliance);
      if (previous) previous.currentDriverId = null;
      db.drivers.forEach((d) => {
        if (d.assignedVehicleId === vehicle.id) d.assignedVehicleId = null;
      });
      driver.assignedVehicleId = vehicle.id;
      vehicle.currentDriverId = driver.userId;
      return null;
    }
    const contract = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/(leave|reinstate)$/);
    if (contract) {
      const driver = db.drivers.find((d) => d.userId === contract[1]);
      if (!driver) throw new Error("Chauffeur introuvable.");
      if (contract[2] === "leave") {
        if (mockDriverHasCommitments(db, driver.userId, today, null)) {
          throw new Error("Ce chauffeur a des trajets ou des affectations non terminés : terminez-les, annulez-les ou réaffectez-les d'abord.");
        }
        const vehicle = db.vehicles.find((v) => v.id === driver.assignedVehicleId);
        if (vehicle) vehicle.currentDriverId = null;
        driver.assignedVehicleId = null;
        driver.status = "LEFT";
        driver.contractStatus = "LEFT";
        driver.leftAt = String(body.leftAt ?? today);
        driver.leftReason = body.reason ? String(body.reason) : null;
      } else {
        assertMockPlanLimit(db, DEMO_MANAGER_ID, "driver");
        driver.status = "ACTIVE";
        driver.contractStatus = "ACTIVE";
        driver.leftAt = null;
        driver.leftReason = null;
        driver.hireDate = today;
      }
      return withEffectiveStatus(db, driver);
    }
    const absences = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/absences(?:\/([^/]+)\/(end|cancel))?$/);
    if (absences) {
      db.driverAbsences = db.driverAbsences ?? [];
      const driverId = absences[1];
      if (absences[2]) {
        const absence = db.driverAbsences.find((a) => a.id === absences[2] && a.driverId === driverId && !a.cancelledAt);
        if (!absence) throw new Error("Absence invalide : absence introuvable ou déjà annulée");
        if (absences[3] === "cancel") {
          absence.cancelledAt = new Date().toISOString();
        } else {
          const endDate = String(body.endDate ?? "");
          if (endDate < absence.startDate) throw new Error("Absence invalide : la date de fin précède la date de début");
          if (absence.endDate && endDate > absence.endDate) {
            throw new Error("Absence invalide : pour prolonger l'absence, déclarez une nouvelle période à la suite");
          }
          absence.endDate = endDate;
        }
        return absence;
      }
      const type = String(body.type ?? "");
      const startDate = String(body.startDate ?? "");
      const endDate = body.endDate ? String(body.endDate) : null;
      if (!startDate) throw new Error("Absence invalide : la date de début est obligatoire");
      if (!endDate && type !== "SUSPENSION") throw new Error("Absence invalide : la date de fin est obligatoire (seule une suspension peut rester ouverte)");
      if (endDate && endDate < startDate) throw new Error("Absence invalide : la date de fin précède la date de début");
      if (type === "SUSPENSION" && !body.reason) throw new Error("Absence invalide : indiquez le motif de la suspension");
      if (overlappingAbsence(db.driverAbsences.filter((a) => a.driverId === driverId), startDate, endDate ?? "9999-12-31")) {
        throw new Error("Une autre absence est déjà enregistrée sur ces dates.");
      }
      if (mockDriverHasCommitments(db, driverId, startDate, endDate)) {
        throw new Error("Ce chauffeur a des trajets ou des affectations prévus pendant cette absence : réaffectez-les ou annulez-les d'abord.");
      }
      const absence: DriverAbsence = {
        id: `abs-${Date.now()}`,
        driverId,
        type,
        startDate,
        endDate,
        reason: body.reason ? String(body.reason) : null,
        createdAt: new Date().toISOString(),
        cancelledAt: null,
      };
      db.driverAbsences.push(absence);
      return absence;
    }
    return undefined;
  }

  static async post(path: string, body: Record<string, unknown>): Promise<unknown> {
    await delay();
    const db = this.db();
    const repeated = await this.repeatRoute("POST", path, body, db); // trajets répétés (lib/trips/repeat-mock)
    if (repeated !== NOT_HANDLED) return repeated;
    const { pathname, params: postParams } = parsePath(path);
    const crew = mockTripCrewRequest("POST", pathname, postParams, body ?? {}, db);
    if (crew !== undefined) return crew;
    // Démo : occupation non simulée, tous les chauffeurs et véhicules apparaissent libres.
    if (pathname === "/api/v1/assignments/occupancy") return [];

    // Check-list avant départ (agent F) : décision, contournement.
    const checklistPost = mockChecklistPost(db.trips, db.vehicles, pathname, body);
    if (checklistPost !== undefined) {
      this.persist(db);
      return checklistPost;
    }
    const tripExpense = mockTripExpensesPost(db, pathname, body);
    if (tripExpense) {
      this.persist(db);
      return tripExpense;
    }

    const lifecycleResult = this.postLifecycle(db, pathname, body);
    if (lifecycleResult !== undefined) {
      this.persist(db);
      return lifecycleResult;
    }

    if (pathname === "/api/v1/public/register-manager") {
      const email = String(body.email ?? "");
      const firstName = String(body.firstName ?? "");
      const lastName = String(body.lastName ?? "");
      const companyName = String(body.companyName ?? "");
      const username = String(body.username ?? `${firstName.toLowerCase()}.${lastName.toLowerCase()}`);
      const documents = Array.isArray(body.documents) ? body.documents : [];
      if (documents.length > 10) throw new Error("Maximum 10 documents autorisés.");
      const hasCni = documents.some((d: { docType?: string }) => d.docType === "ID_CARD");
      const hasCasier = documents.some((d: { docType?: string }) => d.docType === "CRIMINAL_RECORD");
      if (!hasCni || !hasCasier) {
        throw new Error("La CNI et l'extrait de casier judiciaire sont obligatoires.");
      }
      const id = `sub-pending-${Date.now()}`;
      const now = new Date().toISOString();
      db.pendingSubscriptions.unshift({
        id,
        username,
        email,
        firstName,
        lastName,
        companyName,
        createdAt: now,
        requestedPlanId: body.requestedPlanId ? String(body.requestedPlanId) : null,
      });
      db.subscriptionDocuments[id] = documents.map((d: Record<string, unknown>, i: number) => ({
        id: `sd-${Date.now()}-${i}`,
        userId: id,
        docType: String(d.docType ?? "OTHER"),
        docNumber: String(d.docNumber ?? `DOC-${i + 1}`),
        fileUrl: String(d.fileUrl ?? ""),
        fileMimeType: d.fileMimeType ? String(d.fileMimeType) : null,
        fileOriginalName: d.fileOriginalName ? String(d.fileOriginalName) : null,
        expiryDate: d.expiryDate ? String(d.expiryDate) : null,
        issuer: d.issuer ? String(d.issuer) : null,
        issueDate: d.issueDate ? String(d.issueDate) : null,
        notes: d.notes ? String(d.notes) : null,
        createdAt: now,
      }));
      this.persist(db);
      return { id, status: "PENDING", message: "Demande enregistrée. Vous serez notifié après validation." };
    }

    if (pathname === "/api/v1/fleets") {
      const managerId =
        db.users.find((u) => u.roles.includes("FLEET_MANAGER"))?.id ?? DEMO_MANAGER_ID;
      assertMockPlanLimit(db, managerId, "fleet");
      const fleet = {
        id: `f-${Date.now()}`,
        name: String(body.name ?? "Nouvelle flotte"),
        phoneNumber: (body.phoneNumber as string | null | undefined) ?? null,
        monthlyBudget: (body.monthlyBudget as number | null | undefined) ?? null,
        creationDate: new Date().toISOString().slice(0, 10),
        managerUserId: db.users.find((u) => u.roles.includes("FLEET_MANAGER"))?.id ?? "",
        vehicleCount: 0,
      };
      db.fleets.push(fleet);
      this.persist(db);
      return fleet;
    }

    if (pathname === "/api/v1/vehicles") {
      assertMockPlanLimit(db, DEMO_MANAGER_ID, "vehicle");
      if (!body.vehicleTypeId) throw new Error("Le type de véhicule est obligatoire : il détermine la catégorie de permis exigée.");
      const plateKey = (p: string) => p.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (db.vehicles.some((v) => plateKey(v.licensePlate) === plateKey(String(body.licensePlate ?? "")))) {
        throw new Error("Ce numéro d'immatriculation est déjà utilisé.");
      }
      const fleetId = String(body.fleetId ?? "f1");
      const id = `v-${Date.now()}`;
      const vehicle = {
        id,
        fleetId,
        managerId: DEMO_MANAGER_ID,
        currentDriverId: null,
        vehicleTypeId: body.vehicleTypeId ? String(body.vehicleTypeId) : null,
        licensePlate: String(body.licensePlate ?? "").trim().toUpperCase(),
        vehicleSerialNumber: body.vehicleSerialNumber ? String(body.vehicleSerialNumber) : null,
        brand: String(body.brand ?? ""),
        model: String(body.model ?? ""),
        manufacturingYear: body.manufacturingYear != null ? Number(body.manufacturingYear) : null,
        transmissionType: body.transmissionType ? String(body.transmissionType) : null,
        fuelType: body.fuelType ? String(body.fuelType) : null,
        tankCapacity: body.tankCapacity != null ? Number(body.tankCapacity) : null,
        totalSeatNumber: body.totalSeatNumber != null ? Number(body.totalSeatNumber) : null,
        averageFuelConsumption: body.averageFuelConsumption != null ? Number(body.averageFuelConsumption) : null,
        color: body.color ? String(body.color) : null,
        status: "AVAILABLE",
        photoUrl: null,
        financialParameters: body.financialParameters ?? null,
      };
      db.vehicles.push(vehicle as (typeof db.vehicles)[number]);
      const fleet = db.fleets.find((f) => f.id === fleetId);
      if (fleet) fleet.vehicleCount = (fleet.vehicleCount ?? 0) + 1;
      this.persist(db);
      return vehicle;
    }

    if (pathname === "/api/v1/budget/budgets") {
      const amount = Number(body.amount ?? 0);
      const budget: BudgetResponse = {
        id: `bud-${Date.now()}`,
        scope: String(body.scope ?? "FLEET") as BudgetResponse["scope"],
        entityId: String(body.entityId),
        managerId: DEMO_MANAGER_ID,
        budgetMonth: String(body.budgetMonth ?? `${new Date().toISOString().slice(0, 7)}-01`),
        amount,
        consumed: 0,
        remaining: amount,
        consumptionRate: 0,
        alertLevel: "NORMAL",
        exceeded: false,
        alert80Sent: false,
        alert100Sent: false,
        notes: body.notes ? String(body.notes) : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.budgets.push(budget);
      this.persist(db);
      return budget;
    }

    if (pathname === "/api/v1/budget/expenses") {
      // Règles backend (ExpenseService) : types automatiques refusés, niveau de validation calculé.
      if (["FUEL", "MAINTENANCE", "INCIDENT"].includes(String(body.expenseType))) {
        throw new Error("Carburant, maintenance et incidents sont comptés depuis leur opération : enregistrez le plein, la maintenance ou l'incident (une saisie manuelle les compterait deux fois).");
      }
      const actor = getCurrentUser();
      const threshold = (db as MockDb & { expenseThreshold?: number }).expenseThreshold ?? 100000;
      const enteredByStaff = !!actor?.roles?.some((r) => r === "FLEET_MANAGER" || r === "FLEET_ADMIN");
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      const expense: ExpenseResponse = {
        id: `exp-${Date.now()}`,
        expenseType: String(body.expenseType ?? "OTHER") as ExpenseResponse["expenseType"],
        amount: Number(body.amount ?? 0),
        description: body.description ? String(body.description) : null,
        expenseDate: body.expenseDate ? String(body.expenseDate) : new Date().toISOString(),
        status: "PENDING",
        sourceType: "MANUAL",
        sourceId: null,
        rejectionReason: null,
        validatedAt: null,
        validatedBy: null,
        vehicleId: String(body.vehicleId),
        vehicleRegistration: vehicle?.licensePlate ?? null,
        fleetId: vehicle?.fleetId ?? "f1",
        managerId: DEMO_MANAGER_ID,
        driverId: vehicle?.currentDriverId ?? null,
        driverFullName: null,
        createdAt: new Date().toISOString(),
        createdBy: actor?.id ?? null,
        approvalLevel: enteredByStaff || Number(body.amount ?? 0) > threshold ? "ADMIN" : "MANAGER",
        overBudget: false,
        receiptUrl: body.receiptUrl ? String(body.receiptUrl) : null,
        receiptName: body.receiptName ? String(body.receiptName) : null,
        receiptMime: body.receiptMime ? String(body.receiptMime) : null,
      };
      db.expenses.unshift(expense);
      this.persist(db);
      return expense;
    }

    const closurePost = pathname.match(CLOSURE_PATH);
    if (closurePost && closurePost[2]) {
      const t = db.trips.find((x) => x.id === closurePost[1]);
      if (!t) throw new Error("Trajet introuvable");
      const view = closurePost[2] === "validate" ? mockValidateReturn(t, body as Parameters<typeof mockValidateReturn>[1]) : mockRequestReturnCorrection(t, body as { reason?: string });
      this.persist(db);
      return view;
    }

    if (pathname === "/api/v1/trips/return") {
      const code = String(body.tripCode ?? "").toUpperCase();
      const trip = db.trips.find((t) => t.tripCode?.toUpperCase() === code);
      if (!trip) throw new Error("Trajet introuvable");
      if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
        throw new Error("Trajet déjà clôturé");
      }
      // Retour déclaré par le chauffeur : le gestionnaire peut aussi enregistrer le retour lui-même.
      if (!IN_PROGRESS_TRIP_STATUSES.has(trip.status) && trip.status !== "RETURN_DECLARED") {
        throw new Error("Le départ de ce trajet n'a pas été enregistré : lancez-le avant d'enregistrer son retour.");
      }
      const returnKm = body.returnKmIndex != null
        ? assertFiniteNumber(body.returnKmIndex, "Index kilométrique retour", { min: 0 })
        : null;
      const returnFuel = body.returnFuelIndex != null
        ? assertFiniteNumber(body.returnFuelIndex, "Index carburant retour", { min: 0 })
        : null;
      // Même règle que le backend : pleins faits en route inclus, retour impossible refusé
      // (contrôlé avant toute modification du trajet).
      const fuel = computeFuelConsumed(
        trip.departureFuelIndex,
        refueledDuringTrip(db.fuelRecharges, trip),
        returnFuel
      );
      if (fuel.error) throw new Error(fuel.error);
      trip.status = "COMPLETED";
      trip.endDate = String(body.returnDate ?? new Date().toISOString().slice(0, 10));
      trip.endTime = String(body.returnTime ?? "18:00:00");
      trip.returnLocation = body.returnLocation ? String(body.returnLocation) : trip.departureLocation ?? null;
      trip.returnLat = body.returnLat != null ? Number(body.returnLat) : trip.departureLat ?? null;
      trip.returnLng = body.returnLng != null ? Number(body.returnLng) : trip.departureLng ?? null;
      trip.returnKmIndex = returnKm;
      trip.returnFuelIndex = returnFuel;
      if (returnKm != null && trip.departureKmIndex != null) {
        const dist = returnKm - trip.departureKmIndex;
        trip.computedDistanceKm = dist > 0 ? dist : 0;
        trip.distanceKm = trip.computedDistanceKm;
      }
      if (fuel.consumed != null) trip.computedFuelConsumed = fuel.consumed;
      const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
      if (vehicle) vehicle.status = "AVAILABLE";
      unlinkDriverFromVehicleForTrip(db, trip.driverId, trip.vehicleId);
      const assignment = db.assignments.find(
        (a) => a.id === trip.assignmentId
      );
      if (assignment) {
        assignment.status = "COMPLETED";
        assignment.endDatetime = new Date().toISOString();
        if (trip.computedDistanceKm != null) assignment.actualKm = trip.computedDistanceKm;
      }
      this.persist(db);
      return trip;
    }

    if (pathname === "/api/v1/trips") {
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      const departureKm = assertFiniteNumber(body.departureKmIndex, "Index kilométrage", { required: true, min: 0 });
      const departureFuel = assertFiniteNumber(body.departureFuelIndex, "Index carburant", { required: true, min: 0 });
      if ((!body.destinationLocation || !String(body.destinationLocation).trim()) && !(Array.isArray(body.stops) && body.stops.length)) {
        throw new Error("La tournée doit compter au moins un arrêt.");
      }
      const startDate = String(body.startDate ?? new Date().toISOString().slice(0, 10));
      const startTime = String(body.startTime ?? "08:00:00");
      const scheduledReturn = body.scheduledReturnDatetime ? String(body.scheduledReturnDatetime) : null;
      assertMockTripSlot(db, {
        vehicleId: String(body.vehicleId),
        driverId: String(body.driverId),
        start: slotFromLocal(startDate, startTime),
        end: scheduledReturn ? new Date(scheduledReturn).getTime() : 8.64e15,
      });
      const seq = db.trips.length + 1;
      const tripCode = `TRJ-2026-${String(seq).padStart(4, "0")}`;
      const tripId = `t-${Date.now()}`;
      const stopInputs = Array.isArray(body.stops) && body.stops.length > 0
        ? (body.stops as Array<Record<string, unknown>>)
        : [{ stopType: "DELIVERY", location: body.destinationLocation, latitude: body.destinationLat, longitude: body.destinationLng }];
      const stops = stopInputs.map((st, i) => ({
        id: `${tripId}-stop-${i}`,
        tripId,
        sequence: i + 1,
        stopType: (st.stopType === "PICKUP" ? "PICKUP" : "DELIVERY") as "PICKUP" | "DELIVERY",
        location: String(st.location ?? ""),
        latitude: st.latitude != null ? Number(st.latitude) : null,
        longitude: st.longitude != null ? Number(st.longitude) : null,
        contactName: st.contactName ? String(st.contactName) : null,
        contactPhone: st.contactPhone ? String(st.contactPhone) : null,
        instructions: st.instructions ? String(st.instructions) : null,
        plannedArrival: st.plannedArrival ? String(st.plannedArrival) : null,
        status: "PENDING" as const,
      }));
      const details = Array.isArray(body.details)
        ? (body.details as Array<Record<string, unknown>>).map((d, i) => ({
            id: `td-new-${Date.now()}-${i}`,
            itemType: String(d.itemType ?? "OTHER"),
            description: d.description ? String(d.description) : "",
            quantity: Number(d.quantity ?? 0),
            departureQuantity: Number(d.departureQuantity ?? d.quantity ?? 0),
            stopId: stops[d.stopIndex != null ? Number(d.stopIndex) : stops.length - 1]?.id ?? null,
          }))
        : [];
      const trip: ApiTrip = {
        id: tripId,
        vehicleId: String(body.vehicleId),
        driverId: String(body.driverId),
        fleetId: String(body.fleetId ?? vehicle?.fleetId ?? "f1"),
        status: "SCHEDULED",
        startDate,
        startTime,
        scheduledReturnDatetime: scheduledReturn,
        endDate: null,
        endTime: null,
        distanceKm: null,
        durationMinutes: null,
        tripCode,
        departureKmIndex: departureKm,
        departureFuelIndex: departureFuel,
        departureLocation: body.departureLocation ? String(body.departureLocation) : null,
        departureLat: body.departureLat != null ? Number(body.departureLat) : null,
        departureLng: body.departureLng != null ? Number(body.departureLng) : null,
        missionObject: body.missionObject ? String(body.missionObject) : null,
        destinationLocation: body.destinationLocation ? String(body.destinationLocation) : null,
        destinationLat: body.destinationLat != null ? Number(body.destinationLat) : null,
        destinationLng: body.destinationLng != null ? Number(body.destinationLng) : null,
        departureRegisteredAt: null,
        details,
        stops,
      };
      db.trips.unshift(trip);
      this.persist(db);
      return trip;
    }

    const incidentStep = pathname.match(/^\/api\/v1\/operations\/incidents\/([^/]+)\/transition$/);
    if (incidentStep) {
      const incident = db.incidents.find((i) => i.id === incidentStep[1]);
      if (!incident) throw new Error("Incident introuvable.");
      incident.status = String(body.status);
      incident.isOpen = ["REPORTED", "ACKNOWLEDGED", "UNDER_INVESTIGATION"].includes(incident.status);
      this.persist(db);
      return mockIncidentCase(incident);
    }

    const docReview = pathname.match(/^\/api\/v1\/documents\/([^/]+)\/(approve|reject)$/);
    if (docReview) {
      const doc = [...db.vehicleDocuments, ...(db.driverDocuments ?? [])].find((d) => d.id === docReview[1]);
      if (!doc) throw new Error("Document introuvable.");
      doc.reviewStatus = docReview[2] === "approve" ? "APPROVED" : "REJECTED";
      doc.current = docReview[2] === "approve";
      doc.status = docReview[2] === "approve" ? computeDocStatus(doc.expiryDate) : "REJECTED";
      this.persist(db);
      return doc;
    }

    const arriveTrip = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/arrive$/);
    if (arriveTrip) {
      const trip = db.trips.find((t) => t.id === arriveTrip[1]);
      if (!trip) throw new Error("Trajet introuvable.");
      if (trip.status !== "DEPARTED") throw new Error("Seul un trajet parti peut être déclaré arrivé.");
      trip.status = "ARRIVED";
      trip.arrivedAt = new Date().toISOString().slice(0, 19);
      trip.arrivalLocation = body.arrivalLocation ? String(body.arrivalLocation) : trip.destinationLocation ?? null;
      trip.arrivalNotes = body.notes ? String(body.notes) : null;
      const delivered = Array.isArray(body.delivered) ? (body.delivered as Array<Record<string, unknown>>) : [];
      for (const d of delivered) {
        const line = trip.details?.find((x) => x.id === d.detailId);
        if (line) line.deliveredQuantity = Number(d.deliveredQuantity ?? 0);
      }
      this.persist(db);
      return trip;
    }

    const startTrip = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/start$/);
    if (startTrip) {
      const trip = db.trips.find((t) => t.id === startTrip[1]);
      if (!trip) throw new Error("Trajet introuvable.");
      if (trip.status !== "SCHEDULED") throw new Error("Seuls les trajets créés peuvent être lancés.");
      const checklistBlock = mockChecklistDepartureError(trip);
      if (checklistBlock) throw new Error(checklistBlock);
      const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
      const inProgress = db.trips.filter((t) => t.id !== trip.id && IN_PROGRESS_TRIP_STATUSES.has(t.status));
      if (inProgress.some((t) => t.vehicleId === trip.vehicleId)) {
        throw new Error("Ce véhicule est déjà utilisé pour une autre course.");
      }
      if (inProgress.some((t) => t.driverId === trip.driverId)) {
        throw new Error("Ce conducteur est déjà affecté à un trajet en cours.");
      }
      const plannedEnd = tripSlot(trip).end;
      assertMockTripSlot(db, {
        vehicleId: trip.vehicleId,
        driverId: trip.driverId,
        start: Date.now(),
        end: Math.max(plannedEnd, Date.now() + 60000),
        excludeTripId: trip.id,
      });
      const now = new Date();
      trip.status = "DEPARTED";
      trip.startDate = now.toISOString().slice(0, 10);
      trip.startTime = now.toTimeString().slice(0, 8);
      trip.departureRegisteredAt = now.toISOString();
      if (vehicle) vehicle.status = "ON_TRIP";
      linkDriverToVehicleForTrip(db, trip.driverId, trip.vehicleId);
      // Le premier départ ouvre le poste du binôme qui couvre l'heure de départ.
      const shift = db.assignments.find(
        (a) => a.vehicleId === trip.vehicleId && a.driverId === trip.driverId
          && (a.status === "PENDING" || a.status === "IN_PROGRESS")
          && new Date(a.startDatetime).getTime() <= now.getTime() && new Date(a.endDatetime).getTime() > now.getTime()
      );
      if (shift) {
        shift.status = "IN_PROGRESS";
        trip.assignmentId = shift.id;
      }
      this.persist(db);
      return trip;
    }

    const vehicleDocPost = pathname.match(/^\/api\/v1\/vehicles\/([^/]+)\/documents$/);
    if (vehicleDocPost) {
      const vehicleId = vehicleDocPost[1];
      const vehicle = db.vehicles.find((v) => v.id === vehicleId);
      if (!vehicle) throw new Error("Véhicule introuvable");
      const expiry = body.expiryDate ? String(body.expiryDate) : null;
      const status = computeDocStatus(expiry);
      const doc: VehicleDocumentResponse = {
        id: `vd-${Date.now()}`,
        vehicleId,
        docType: String(body.docType ?? "OTHER"),
        docNumber: String(body.docNumber ?? `DOC-${Date.now()}`),
        issuer: body.issuer ? String(body.issuer) : null,
        issueDate: body.issueDate ? String(body.issueDate) : null,
        expiryDate: expiry,
        fileUrl: String(body.fileUrl ?? ""),
        fileMimeType: body.fileMimeType ? String(body.fileMimeType) : null,
        fileOriginalName: body.fileOriginalName ? String(body.fileOriginalName) : null,
        fileSizeBytes: body.fileSizeBytes != null ? Number(body.fileSizeBytes) : null,
        status,
        daysUntilExpiry: daysUntil(expiry),
        notes: body.notes ? String(body.notes) : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.vehicleDocuments.push(doc);
      this.persist(db);
      return doc;
    }

    const driverDocPost = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/documents$/);
    if (driverDocPost) {
      const driverId = driverDocPost[1];
      const driver = db.drivers.find((d) => d.userId === driverId);
      if (!driver) throw new Error("Conducteur introuvable");
      const expiry = body.expiryDate ? String(body.expiryDate) : null;
      const status = computeDocStatus(expiry);
      const doc: DriverDocumentResponse = {
        id: `dd-${Date.now()}`,
        driverId,
        docType: String(body.docType ?? "OTHER"),
        docNumber: String(body.docNumber ?? `DOC-${Date.now()}`),
        issuer: body.issuer ? String(body.issuer) : null,
        issueDate: body.issueDate ? String(body.issueDate) : null,
        expiryDate: expiry,
        fileUrl: String(body.fileUrl ?? ""),
        fileMimeType: body.fileMimeType ? String(body.fileMimeType) : null,
        fileOriginalName: body.fileOriginalName ? String(body.fileOriginalName) : null,
        fileSizeBytes: body.fileSizeBytes != null ? Number(body.fileSizeBytes) : null,
        status,
        daysUntilExpiry: daysUntil(expiry),
        notes: body.notes ? String(body.notes) : null,
        licenseCategories: body.licenseCategories ? String(body.licenseCategories) : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.driverDocuments.push(doc);
      this.persist(db);
      return doc;
    }

    const recalcBudget = pathname.match(/^\/api\/v1\/budget\/budgets\/([^/]+)\/recalculate$/);
    if (recalcBudget) {
      const budget = db.budgets.find((b) => b.id === recalcBudget[1]);
      if (budget) {
        const related = db.expenses.filter(
          (e) =>
            e.status === "APPROVED" &&
            ((budget.scope === "FLEET" && e.fleetId === budget.entityId) ||
              (budget.scope === "VEHICLE" && e.vehicleId === budget.entityId))
        );
        budget.consumed = related.reduce((s, e) => s + e.amount, 0);
        budget.remaining = budget.amount - budget.consumed;
        budget.consumptionRate =
          budget.amount > 0 ? Math.round((budget.consumed / budget.amount) * 1000) / 10 : 0;
        budget.exceeded = budget.consumed > budget.amount;
        budget.alertLevel = budget.exceeded
          ? "EXCEEDED"
          : budget.consumptionRate >= 80
            ? "WARNING"
            : "NORMAL";
        budget.updatedAt = new Date().toISOString();
      }
      this.persist(db);
      return budget;
    }

    if (pathname === "/api/v1/operations/incidents") {
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      const incident = {
        id: `i-${Date.now()}`,
        type: String(body.type ?? "OTHER"),
        description: String(body.description ?? ""),
        severity: String(body.severity ?? "LOW"),
        status: "REPORTED",
        incidentDateTime: new Date().toISOString(),
        resolvedAt: null,
        cost: typeof body.cost === "number" ? body.cost : null,
        isCritical: body.severity === "CRITICAL",
        isOpen: true,
        vehicleId: String(body.vehicleId),
        vehicleRegistration: vehicle?.licensePlate ?? null,
        driverId: body.driverId ? String(body.driverId) : null,
        driverFullName: body.reportedBy ? String(body.reportedBy) : null,
        vehicleImmobilized: false,
      };
      applyMockIncidentImpact(db, incident);
      db.incidents.unshift(incident);
      this.persist(db);
      return incident;
    }

    if (pathname === "/api/v1/operations/maintenances") {
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      const m = {
        id: `m-${Date.now()}`,
        subject: String(body.subject ?? "Maintenance"),
        cost: typeof body.cost === "number" ? body.cost : null,
        dateTime: new Date().toISOString(),
        report: body.report ? String(body.report) : null,
        vehicleId: String(body.vehicleId),
        vehicleRegistration: vehicle?.licensePlate ?? null,
        driverId: body.driverId ? String(body.driverId) : null,
        driverFullName: null,
      };
      db.maintenances.unshift(m);
      this.persist(db);
      return m;
    }

    if (pathname === "/api/v1/operations/fuel-recharges") {
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      const qty = Number(body.quantity ?? 0);
      const price = Number(body.price ?? 0);
      const fr = {
        id: `fr-${Date.now()}`,
        quantity: qty,
        price,
        unitCost: qty > 0 ? Math.round(price / qty) : null,
        rechargeDateTime: new Date().toISOString(),
        stationName: body.stationName ? String(body.stationName) : null,
        vehicleId: String(body.vehicleId),
        vehicleRegistration: vehicle?.licensePlate ?? null,
        driverId: body.driverId ? String(body.driverId) : null,
        driverFullName: null,
      };
      db.fuelRecharges.unshift(fr);
      this.persist(db);
      return fr;
    }

    if (pathname === "/api/v1/schedules") {
      const schedule = {
        id: `s-${Date.now()}`,
        fleetId: String(body.fleetId ?? db.fleets[0]?.id ?? "f1"),
        managerId: DEMO_MANAGER_ID,
        title: String(body.title ?? "Nouveau planning"),
        periodType: String(body.periodType ?? "WEEKLY"),
        startDate: String(body.startDate ?? new Date().toISOString().slice(0, 10)),
        endDate: String(body.endDate ?? new Date().toISOString().slice(0, 10)),
        status: "DRAFT",
        notes: body.notes ? String(body.notes) : null,
        createdAt: new Date().toISOString(),
      };
      db.schedules.unshift(schedule);
      this.persist(db);
      return schedule;
    }

    if (pathname === "/api/v1/drivers") {
      assertMockPlanLimit(db, DEMO_MANAGER_ID, "driver");
      if (!body.phone) throw new Error("Le téléphone du chauffeur est obligatoire : c'est le moyen de le joindre pendant une mission.");
      const firstName = String(body.firstName ?? "Nouveau");
      const lastName = String(body.lastName ?? "Conducteur");
      const userId = `d-${Date.now()}`;
      const newDriver = {
        userId,
        fleetId: String(body.fleetId ?? db.fleets[0]?.id ?? "f1"),
        managerId: DEMO_MANAGER_ID,
        firstName,
        lastName,
        email: body.email ? String(body.email) : `${firstName.toLowerCase()}.${lastName.toLowerCase()}@fleetman.cm`,
        phone: String(body.phone),
        username: `${firstName.toLowerCase()}.${lastName.toLowerCase()}`,
        licenceNumber: String(body.licenceNumber ?? `LIC-${Date.now().toString().slice(-6)}`),
        status: "ACTIVE",
        contractStatus: "ACTIVE",
        hireDate: body.hireDate ? String(body.hireDate) : localDate(Date.now()),
        assignedVehicleId: null,
        photoUrl: null,
      };
      db.drivers.push(newDriver);
      this.persist(db);
      return newDriver;
    }

    if (pathname === "/api/v1/assignments") {
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      const startIso = String(body.startDatetime ?? new Date().toISOString());
      const endIso = String(body.endDatetime ?? new Date(Date.now() + 8 * 3600000).toISOString());
      const start = new Date(startIso).getTime();
      const end = new Date(endIso).getTime();
      if (!(end > start)) throw new Error("La date de fin doit être postérieure à la date de début.");
      void vehicle;
      assertMockCrewQualified(db, { vehicleId: String(body.vehicleId), driverId: String(body.driverId), start, end });
      const overlap = conflictMessage(
        findAssignmentConflict(db.assignments, db.trips, {
          vehicleId: String(body.vehicleId),
          driverId: String(body.driverId),
          slot: { start, end },
        }),
        "affectation"
      );
      if (overlap) throw new Error(overlap);
      assertMockDriverLicensed(db, {
        vehicleId: String(body.vehicleId), driverId: String(body.driverId), start, end,
      });
      const assignment = {
        id: `a-${Date.now()}`,
        scheduleId: String(body.scheduleId ?? db.schedules[0]?.id ?? "s1"),
        fleetId: String(body.fleetId ?? vehicle?.fleetId ?? "f1"),
        vehicleId: String(body.vehicleId),
        driverId: String(body.driverId),
        startDatetime: startIso,
        endDatetime: endIso,
        status: "PENDING",
        actualKm: null,
        notes: body.notes ? String(body.notes) : null,
        createdAt: new Date().toISOString(),
      };
      db.assignments.unshift(assignment);
      this.persist(db);
      return assignment;
    }

    const mgrStatus = pathname.match(/^\/api\/v1\/admin\/management\/managers\/([^/]+)\/(suspend|reactivate)$/);
    if (mgrStatus) {
      const mgr = db.fleetManagers.find((m) => m.id === mgrStatus[1]) as
        | (typeof db.fleetManagers)[number] & { accountStatus?: string; suspensionReason?: string | null }
        | undefined;
      if (!mgr) throw new Error("Fleet Manager introuvable.");
      if (mgr.accountStatus === "CLOSED") throw new Error("Ce compte gestionnaire est clôturé : il est conservé pour l'historique.");
      if (mgrStatus[2] === "suspend") {
        if (!body.reason) throw new Error("Indiquez le motif de la suspension.");
        mgr.accountStatus = "SUSPENDED";
        mgr.suspensionReason = String(body.reason);
        mgr.isActive = false;
      } else {
        mgr.accountStatus = "ACTIVE";
        mgr.suspensionReason = null;
        mgr.isActive = true;
      }
      mgr.active = mgr.isActive;
      this.persist(db);
      return undefined;
    }

    if (pathname === "/api/v1/fleet-managers/me/subscription/checkout") {
      return mockCheckout(db, String(body.planId ?? ""), body.billingCycle === "ANNUAL" ? "ANNUAL" : "MONTHLY", () => this.persist(db));
    }
    const orderAction = pathname.match(/^\/api\/v1\/fleet-managers\/me\/subscription\/orders\/([^/]+)\/(simulate-payment|cancel)$/);
    if (orderAction) {
      const order = (db.subscriptionOrders ?? []).find((o) => o.id === orderAction[1] && o.managerId === DEMO_MANAGER_ID);
      if (!order) throw new Error("Commande d'abonnement introuvable.");
      if (order.status === "PAID" && orderAction[2] === "simulate-payment") return order;
      if (order.status !== "PENDING") throw new Error(`Cette commande ne peut plus être réglée (statut : ${order.status}).`);
      if (orderAction[2] === "cancel") {
        order.status = "CANCELLED";
      } else {
        applyMockPaidPeriod(db, order);
      }
      this.persist(db);
      return order;
    }

    if (pathname === "/api/v1/admin/super/plans") {
      const now = new Date().toISOString();
      const plan: SubscriptionPlanRecord = {
        id: `plan-${Date.now()}`,
        name: String(body.name ?? "Nouveau plan"),
        description: String(body.description ?? ""),
        maxFleets: Number(body.maxFleets ?? 1),
        maxVehicles: Number(body.maxVehicles ?? 5),
        maxDrivers: Number(body.maxDrivers ?? 10),
        monthlyPrice: Number(body.monthlyPrice ?? 0),
        annualPrice: body.annualPrice != null ? Number(body.annualPrice) : null,
        currency: String(body.currency ?? "XAF"),
        features: String(body.features ?? ""),
        isActive: true,
        createdAt: now,
        updatedAt: now,
        sortOrder: Number(body.sortOrder ?? db.subscriptionPlans.length + 1),
        recommended: body.recommended === true,
      };
      db.subscriptionPlans.push(plan);
      const customFeatures = Array.isArray(body.technicalFeatures) ? body.technicalFeatures : null;
      db.planFeatures[plan.id] = customFeatures
        ? customFeatures.map((f: { key?: string; label?: string; enabled?: boolean }) => ({
            key: String(f.key ?? ""),
            label: String(f.label ?? f.key ?? ""),
            enabled: f.enabled === true,
          }))
        : enabledFeaturesForPlan(plan.id);
      this.persist(db);
      return plan;
    }

    const refKind = referenceKind(pathname);
    if (refKind) {
      const item = {
        id: `ref-${Date.now()}`,
        code: String(body.code ?? ""),
        label: String(body.label ?? ""),
        description: body.description ? String(body.description) : null,
      };
      if (!db.references[refKind]) db.references[refKind] = [];
      db.references[refKind].push(item);
      this.persist(db);
      return item;
    }

    return { ...body, id: `new-${Date.now()}` };
  }

  static async put(path: string, body: Record<string, unknown>): Promise<unknown> {
    await delay();
    const db = this.db();
    const { pathname } = parsePath(path);

    // Check-list avant départ (agent F) : saisie à la place du chauffeur.
    const checklistPut = mockChecklistPut(db.trips, pathname, body);
    if (checklistPut !== undefined) return checklistPut;

    const docUpdate = pathname.match(/^\/api\/v1\/documents\/([^/]+)$/);
    if (docUpdate) {
      const doc = [...db.vehicleDocuments, ...(db.driverDocuments ?? [])].find((d) => d.id === docUpdate[1]);
      if (!doc) throw new Error("Document introuvable.");
      Object.assign(doc, body);
      this.persist(db);
      return doc;
    }

    if (pathname === "/api/v1/organization/expense-policy") {
      (db as MockDb & { expenseThreshold?: number }).expenseThreshold = Number(body.approvalThreshold ?? 100000);
      this.persist(db);
      return { approvalThreshold: Number(body.approvalThreshold ?? 100000) };
    }
    const receipt = pathname.match(/^\/api\/v1\/budget\/expenses\/([^/]+)\/receipt$/);
    if (receipt) {
      const exp = db.expenses.find((e) => e.id === receipt[1]);
      if (!exp) throw new Error("Dépense introuvable");
      exp.receiptUrl = String(body.fileUrl ?? "");
      exp.receiptName = body.fileName ? String(body.fileName) : null;
      exp.receiptMime = body.mimeType ? String(body.mimeType) : null;
      this.persist(db);
      return exp;
    }

    if (pathname === "/api/v1/admin/super/settings/subscription-grace-days") {
      const days = Math.max(0, Math.min(365, Number(body.graceDays ?? 7)));
      db.subscriptionGraceDays = days;
      this.persist(db);
      return { graceDays: days };
    }

    if (pathname === "/api/v1/fleet-managers/me/company") {
      const user = db.users.find((u) => u.id === DEMO_MANAGER_ID);
      if (user) {
        user.companyName = String(body.companyName ?? user.companyName ?? "");
        const mgr = db.fleetManagers.find((m) => m.id === DEMO_MANAGER_ID);
        if (mgr) mgr.companyName = user.companyName;
      }
      this.persist(db);
      return undefined;
    }

    const fleetId = idFromPath(pathname, "/api/v1/fleets");
    if (fleetId) {
      const fleet = db.fleets.find((f) => f.id === fleetId);
      if (fleet) fleet.name = String(body.name ?? fleet.name);
      this.persist(db);
      return fleet;
    }

    const vehicleGalleryPut = pathname.match(/^\/api\/v1\/vehicles\/([^/]+)\/gallery$/);
    if (vehicleGalleryPut) {
      const vehicle = db.vehicles.find((v) => v.id === vehicleGalleryPut[1]);
      if (vehicle) {
        if (body.photoUrl !== undefined) vehicle.photoUrl = body.photoUrl ? String(body.photoUrl) : null;
        if (Array.isArray(body.galleryUrls)) {
          vehicle.galleryUrls = body.galleryUrls.map(String);
          if (!vehicle.photoUrl && vehicle.galleryUrls.length > 0) {
            vehicle.photoUrl = vehicle.galleryUrls[0];
          }
        }
      }
      this.persist(db);
      return vehicle;
    }

    const vehicleDocPut = pathname.match(/^\/api\/v1\/vehicles\/([^/]+)\/documents\/([^/]+)$/);
    if (vehicleDocPut) {
      const doc = db.vehicleDocuments.find((d) => d.id === vehicleDocPut[2]);
      if (doc) {
        if (body.docType != null) doc.docType = String(body.docType);
        if (body.docNumber != null) doc.docNumber = String(body.docNumber);
        if (body.issuer !== undefined) doc.issuer = body.issuer ? String(body.issuer) : null;
        if (body.issueDate !== undefined) doc.issueDate = body.issueDate ? String(body.issueDate) : null;
        if (body.expiryDate !== undefined) doc.expiryDate = body.expiryDate ? String(body.expiryDate) : null;
        if (body.notes !== undefined) doc.notes = body.notes ? String(body.notes) : null;
        if (body.fileUrl != null) doc.fileUrl = String(body.fileUrl);
        doc.status = computeDocStatus(doc.expiryDate);
        doc.daysUntilExpiry = daysUntil(doc.expiryDate);
        doc.updatedAt = new Date().toISOString();
      }
      this.persist(db);
      return doc;
    }

    const driverDocPut = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/documents\/([^/]+)$/);
    if (driverDocPut) {
      const doc = db.driverDocuments.find((d) => d.id === driverDocPut[2]);
      if (doc) {
        if (body.docType != null) doc.docType = String(body.docType);
        if (body.docNumber != null) doc.docNumber = String(body.docNumber);
        if (body.issuer !== undefined) doc.issuer = body.issuer ? String(body.issuer) : null;
        if (body.issueDate !== undefined) doc.issueDate = body.issueDate ? String(body.issueDate) : null;
        if (body.expiryDate !== undefined) doc.expiryDate = body.expiryDate ? String(body.expiryDate) : null;
        if (body.notes !== undefined) doc.notes = body.notes ? String(body.notes) : null;
        if (body.licenseCategories !== undefined) {
          doc.licenseCategories = body.licenseCategories ? String(body.licenseCategories) : null;
        }
        if (body.fileUrl != null) doc.fileUrl = String(body.fileUrl);
        doc.status = computeDocStatus(doc.expiryDate);
        doc.daysUntilExpiry = daysUntil(doc.expiryDate);
        doc.updatedAt = new Date().toISOString();
      }
      this.persist(db);
      return doc;
    }

    const driverPut = idFromPath(pathname, "/api/v1/drivers");
    if (driverPut && !pathname.includes("/documents")) {
      const driver = db.drivers.find((d) => d.userId === driverPut);
      if (driver) {
        if (body.firstName != null) driver.firstName = String(body.firstName);
        if (body.lastName != null) driver.lastName = String(body.lastName);
        if (body.email != null) driver.email = String(body.email);
        if (body.phone != null) driver.phone = String(body.phone);
        if (body.licenceNumber != null) driver.licenceNumber = String(body.licenceNumber);
        if (body.status === "LEFT" || body.status === "INACTIVE") {
          driver.status = "LEFT";
          driver.contractStatus = "LEFT";
          driver.leftAt = localDate(Date.now());
          driver.assignedVehicleId = null;
        } else if (body.status === "ACTIVE") {
          driver.status = "ACTIVE";
          driver.contractStatus = "ACTIVE";
          driver.leftAt = null;
        }
        if (body.photoUrl !== undefined) driver.photoUrl = body.photoUrl ? String(body.photoUrl) : null;
        if (body.fleetId != null) driver.fleetId = String(body.fleetId);
      }
      this.persist(db);
      return driver;
    }

    const vehicleId = idFromPath(pathname, "/api/v1/vehicles");
    if (vehicleId && !pathname.includes("/documents") && !pathname.includes("/gallery")) {
      const vehicle = db.vehicles.find((v) => v.id === vehicleId);
      if (vehicle?.status === "RETIRED") {
        throw new Error("Ce véhicule a été retiré du parc : il est conservé pour l'historique et ne peut plus être modifié ni engagé.");
      }
      if (vehicle) {
        if (body.status === "IMMOBILIZED" && !body.statusReason) {
          throw new Error("Indiquez le motif de l'immobilisation (ex. assurance expirée, panne en attente de pièce).");
        }
        if (body.status != null && body.status !== vehicle.status && vehicle.status === "ON_TRIP") {
          throw new Error("Le statut « en trajet » est géré par les trajets : il ne peut pas être modifié à la main pendant un trajet en cours.");
        }
        if (body.status != null && body.status !== vehicle.status) {
          vehicle.lifecycle = {
            statusReason: body.status === "AVAILABLE" ? null : body.statusReason ? String(body.statusReason) : null,
            statusChangedAt: new Date().toISOString(),
            retiredAt: null,
            retirementType: null,
            retirementReason: null,
            salePrice: null,
          };
        }
        if (body.vehicleTypeId != null) vehicle.vehicleTypeId = String(body.vehicleTypeId);
        if (body.vehicleSerialNumber !== undefined) vehicle.vehicleSerialNumber = body.vehicleSerialNumber ? String(body.vehicleSerialNumber) : null;
        if (body.tankCapacity !== undefined) vehicle.tankCapacity = body.tankCapacity != null ? Number(body.tankCapacity) : null;
        if (body.totalSeatNumber !== undefined) vehicle.totalSeatNumber = body.totalSeatNumber != null ? Number(body.totalSeatNumber) : null;
        if (body.averageFuelConsumption !== undefined) {
          vehicle.averageFuelConsumption = body.averageFuelConsumption != null ? Number(body.averageFuelConsumption) : null;
        }
        if (body.licensePlate != null) vehicle.licensePlate = String(body.licensePlate);
        if (body.brand != null) vehicle.brand = String(body.brand);
        if (body.model != null) vehicle.model = String(body.model);
        if (body.manufacturingYear != null) vehicle.manufacturingYear = Number(body.manufacturingYear);
        if (body.fuelType != null) vehicle.fuelType = String(body.fuelType);
        if (body.transmissionType != null) vehicle.transmissionType = String(body.transmissionType);
        if (body.color != null) vehicle.color = String(body.color);
        if (body.status != null) vehicle.status = String(body.status);
      }
      this.persist(db);
      return vehicle;
    }

    const planId = idFromPath(pathname, "/api/v1/admin/super/plans");
    if (planId) {
      const plan = db.subscriptionPlans.find((p) => p.id === planId);
      if (plan) {
        Object.assign(plan, {
          name: body.name ?? plan.name,
          description: body.description ?? plan.description,
          maxFleets: body.maxFleets ?? plan.maxFleets,
          maxVehicles: body.maxVehicles ?? plan.maxVehicles,
          maxDrivers: body.maxDrivers ?? plan.maxDrivers,
          monthlyPrice: body.monthlyPrice ?? plan.monthlyPrice,
          annualPrice: body.annualPrice ?? plan.annualPrice,
          features: body.features ?? plan.features,
          sortOrder: body.sortOrder ?? plan.sortOrder,
          recommended: body.recommended ?? plan.recommended,
          updatedAt: new Date().toISOString(),
        });
        if (Array.isArray(body.technicalFeatures)) {
          db.planFeatures[plan.id] = (body.technicalFeatures as Array<{ key?: string; label?: string; enabled?: boolean }>).map((f) => ({
            key: String(f.key ?? ""),
            label: String(f.label ?? f.key ?? ""),
            enabled: f.enabled === true,
          }));
        }
      }
      this.persist(db);
      return plan;
    }

    const planFeaturesPut = pathname.match(/^\/api\/v1\/admin\/super\/plans\/([^/]+)\/features$/);
    if (planFeaturesPut) {
      const planId = planFeaturesPut[1];
      const features = Array.isArray(body.features) ? body.features : [];
      db.planFeatures[planId] = features.map((f) => {
        const row = f as { key?: string; label?: string; enabled?: boolean };
        return {
          key: String(row.key ?? ""),
          label: String(row.label ?? row.key ?? ""),
          enabled: row.enabled !== false,
        };
      });
      this.persist(db);
      return undefined;
    }

    const refKind = referenceKind(pathname);
    if (refKind) {
      const refId = idFromPath(pathname, `/api/v1/admin/resources/${refKind}`);
      const list = db.references[refKind] ?? [];
      const item = list.find((x) => x.id === refId);
      if (item) {
        item.code = String(body.code ?? item.code);
        item.label = String(body.label ?? item.label);
      }
      this.persist(db);
      return item;
    }

    return body;
  }

  static async patch(path: string, body?: Record<string, unknown>): Promise<unknown> {
    await delay();
    const db = this.db();
    const repeated = await this.repeatRoute("PATCH", path, body, db); // trajets répétés (lib/trips/repeat-mock)
    if (repeated !== NOT_HANDLED) return repeated;
    const { pathname } = parsePath(path);

    const assignmentStatus = pathname.match(/^\/api\/v1\/assignments\/([^/]+)\/status$/);
    if (assignmentStatus) {
      const assignment = db.assignments.find((x) => x.id === assignmentStatus[1]);
      if (!assignment) throw new Error("Affectation introuvable.");
      const status = String(body?.status ?? "");
      if (status !== "NO_SHOW" && status !== "CANCELLED") {
        throw new Error("Seuls NO_SHOW et CANCELLED sont manuels.");
      }
      assignment.status = status;
      this.persist(db);
      return assignment;
    }

    const toggleMgr = pathname.match(/^\/api\/v1\/admin\/management\/managers\/([^/]+)\/toggle$/);
    if (toggleMgr) {
      const mgr = db.fleetManagers.find((m) => m.id === toggleMgr[1]);
      if (mgr) {
        mgr.isActive = !(mgr.isActive ?? mgr.active);
        mgr.active = mgr.isActive;
      }
      this.persist(db);
      return undefined;
    }

    const publishSchedule = pathname.match(/^\/api\/v1\/schedules\/([^/]+)\/publish$/);
    if (publishSchedule) {
      const s = db.schedules.find((x) => x.id === publishSchedule[1]);
      if (s) s.status = "PUBLISHED";
      this.persist(db);
      return s;
    }

    const archiveSchedule = pathname.match(/^\/api\/v1\/schedules\/([^/]+)\/archive$/);
    if (archiveSchedule) {
      const s = db.schedules.find((x) => x.id === archiveSchedule[1]);
      if (s) s.status = "ARCHIVED";
      this.persist(db);
      return s;
    }

    const incidentStatus = pathname.match(/^\/api\/v1\/operations\/incidents\/([^/]+)\/status$/);
    if (incidentStatus && body?.status) {
      const inc = db.incidents.find((i) => i.id === incidentStatus[1]);
      if (inc) {
        inc.status = String(body.status);
        inc.isOpen = !["RESOLVED", "CLOSED"].includes(inc.status);
        if (!inc.isOpen) inc.resolvedAt = new Date().toISOString();
        applyMockIncidentImpact(db, inc as unknown as Record<string, unknown>);
      }
      this.persist(db);
      return inc;
    }

    const readAlert = pathname.match(/^\/api\/v1\/alerts\/events\/([^/]+)\/read$/);
    if (readAlert) {
      const alert = db.alerts.find((a) => a.id === readAlert[1]);
      if (alert) {
        alert.unread = false;
        alert.readStatus = "READ";
        alert.readAt = new Date().toISOString();
      }
      this.persist(db);
      return alert;
    }

    const approveExpense = pathname.match(/^\/api\/v1\/budget\/expenses\/([^/]+)\/approve$/);
    if (approveExpense) {
      const exp = db.expenses.find((e) => e.id === approveExpense[1]);
      const actor = getCurrentUser();
      if (exp && exp.sourceType === "MANUAL" && !exp.receiptUrl) {
        throw new Error("Joignez le justificatif (photo du ticket, avis d'amende, facture) avant d'approuver cette dépense.");
      }
      if (exp && actor?.id && exp.createdBy === actor.id) {
        throw new Error("Vous ne pouvez pas valider une dépense que vous avez saisie vous-même.");
      }
      if (exp && exp.approvalLevel === "ADMIN" && !actor?.roles?.includes("FLEET_ADMIN")) {
        throw new Error("Cette dépense doit être validée par l'administrateur de l'entreprise.");
      }
      if (exp) {
        exp.status = "APPROVED";
        exp.validatedAt = new Date().toISOString();
        exp.validatedBy = DEMO_MANAGER_ID;
      }
      this.persist(db);
      return exp;
    }

    const rejectExpense = pathname.match(/^\/api\/v1\/budget\/expenses\/([^/]+)\/reject$/);
    if (rejectExpense) {
      const exp = db.expenses.find((e) => e.id === rejectExpense[1]);
      if (exp) {
        exp.status = "REJECTED";
        exp.rejectionReason = body?.rejectionReason ? String(body.rejectionReason) : "Rejeté";
        exp.validatedAt = new Date().toISOString();
        exp.validatedBy = DEMO_MANAGER_ID;
      }
      this.persist(db);
      return exp;
    }

    if (pathname === "/api/v1/alerts/events/read-all") {
      db.alerts.forEach((a) => {
        a.unread = false;
        a.readStatus = "READ";
        a.readAt = new Date().toISOString();
      });
      this.persist(db);
      return { markedCount: db.alerts.length };
    }

    const verifySubDoc = pathname.match(
      /^\/api\/v1\/admin\/super\/subscriptions\/([^/]+)\/documents\/([^/]+)\/verify$/
    );
    if (verifySubDoc) {
      const userId = verifySubDoc[1];
      const documentId = verifySubDoc[2];
      const docs = db.subscriptionDocuments[userId] ?? [];
      const doc = docs.find((d) => d.id === documentId);
      if (!doc) throw new Error("Document introuvable pour cette demande.");
      const isIdCard = doc.docType === "ID_CARD";
      return {
        documentId: doc.id,
        docType: doc.docType,
        fileOriginalName: doc.fileOriginalName,
        documentType: isIdCard ? "ID_CARD" : "UNKNOWN",
        documentNumber: doc.docNumber,
        issuingCountry: "CM",
        holderName: "Jean Dupont",
        dateOfBirth: "1990-01-15",
        issueDate: "2020-05-10",
        expirationDate: "2030-05-09",
        isValid: isIdCard,
        validationMessage: isIdCard ? "Document valide." : "Type de document non reconnu.",
        confidenceScore: isIdCard ? 0.82 : 0.1,
        hasUncertainty: !isIdCard,
        additionalFields: {},
        rawExtractedText: "Texte OCR simulé pour les tests.",
        suggestedDecision: isIdCard ? "ACCEPT" : "REJECT",
        suggestedDecisionReason: isIdCard
          ? "Document valide et conforme selon l'analyse KYC."
          : "Document non reconnu ou confiance insuffisante.",
        storedDocNumber: doc.docNumber,
        docNumberMatches: true,
      };
    }

    const approveSub = pathname.match(/^\/api\/v1\/admin\/super\/subscriptions\/([^/]+)\/approve$/);
    if (approveSub) {
      const pending = db.pendingSubscriptions.find((s) => s.id === approveSub[1]);
      if (pending) {
        // Plan choisi, sinon celui demandé, sinon le premier plan gratuit (comme le backend).
        const active = db.subscriptionPlans.filter((p) => p.isActive);
        const plan =
          active.find((p) => p.id === String(body?.planId ?? "")) ??
          active.find((p) => p.id === pending.requestedPlanId) ??
          active.filter((p) => !p.monthlyPrice).sort((x, y) => (x.sortOrder ?? 0) - (y.sortOrder ?? 0))[0] ??
          null;
        db.subscriptionHistory.unshift({
          id: `sub-hist-${Date.now()}`,
          username: pending.username,
          email: pending.email,
          firstName: pending.firstName,
          lastName: pending.lastName,
          companyName: pending.companyName,
          requestedAt: pending.createdAt,
          processedAt: new Date().toISOString(),
          status: "APPROVED",
          planName: plan?.name ?? null,
          processedBy: "Super Admin",
        });
        if (plan) {
          const free = !plan.monthlyPrice;
          const cycle = body?.billingCycle === "ANNUAL" && plan.annualPrice != null ? "ANNUAL" : "MONTHLY";
          const start = new Date();
          const end = new Date(start);
          if (cycle === "ANNUAL") end.setFullYear(end.getFullYear() + 1);
          else end.setMonth(end.getMonth() + 1);
          const newManagerId = `user-mgr-${Date.now()}`;
          db.managerSubscriptions[newManagerId] = {
            planId: plan.id,
            subscriptionStatus: "ACTIVE",
            subscriptionStart: start.toISOString().slice(0, 10),
            subscriptionEnd: free ? null : end.toISOString().slice(0, 10),
            billingCycle: free ? null : cycle,
          };
        }
      }
      db.pendingSubscriptions = db.pendingSubscriptions.filter((s) => s.id !== approveSub[1]);
      this.persist(db);
      return undefined;
    }

    const rejectSub = pathname.match(/^\/api\/v1\/admin\/super\/subscriptions\/([^/]+)\/reject$/);
    if (rejectSub) {
      const pending = db.pendingSubscriptions.find((s) => s.id === rejectSub[1]);
      if (pending) {
        db.subscriptionHistory.unshift({
          id: `sub-hist-${Date.now()}`,
          username: pending.username,
          email: pending.email,
          firstName: pending.firstName,
          lastName: pending.lastName,
          companyName: pending.companyName,
          requestedAt: pending.createdAt,
          processedAt: new Date().toISOString(),
          status: "REJECTED",
          rejectionReason: body?.reason ? String(body.reason) : body?.message ? String(body.message) : null,
          processedBy: "Super Admin",
        });
        // Simulation envoi email de rejet
        console.info(
          `[MOCK EMAIL] To: ${pending.email} | Subject: ${body?.subject ?? "Rejet de votre demande FleetMan"} | Body: ${body?.message ?? body?.reason ?? ""}`
        );
      }
      delete db.subscriptionDocuments[rejectSub[1]];
      db.pendingSubscriptions = db.pendingSubscriptions.filter((s) => s.id !== rejectSub[1]);
      this.persist(db);
      return undefined;
    }

    const updateAssignment = pathname.match(/^\/api\/v1\/assignments\/([^/]+)$/);
    if (updateAssignment && body) {
      const assignment = db.assignments.find((a) => a.id === updateAssignment[1]);
      if (assignment) {
        if (body.vehicleId) assignment.vehicleId = String(body.vehicleId);
        if (body.driverId) assignment.driverId = String(body.driverId);
      }
      this.persist(db);
      return assignment;
    }

    const cancelTrip = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/cancel$/);
    if (cancelTrip) {
      const trip = db.trips.find((t) => t.id === cancelTrip[1]);
      if (trip) {
        if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
          throw new Error("Trajet déjà clôturé");
        }
        // Un trajet seulement planifié ne mobilise pas le véhicule (il peut être en route
        // sur un autre trajet) : on ne libère que pour un trajet parti.
        const wasInProgress = IN_PROGRESS_TRIP_STATUSES.has(trip.status);
        trip.status = "CANCELLED";
        if (wasInProgress) {
          const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
          if (vehicle && vehicle.status === "ON_TRIP") vehicle.status = "AVAILABLE";
          unlinkDriverFromVehicleForTrip(db, trip.driverId, trip.vehicleId);
        }
      }
      this.persist(db);
      return trip;
    }

    const updateTrip = idFromPath(pathname, "/api/v1/trips");
    if (updateTrip && !pathname.endsWith("/cancel") && !pathname.endsWith("/driver") && !pathname.endsWith("/vehicle")) {
      const trip = db.trips.find((t) => t.id === updateTrip);
      if (trip) {
        if (body?.missionObject != null) trip.missionObject = String(body.missionObject);
        if (body?.destinationLocation) trip.destinationLocation = String(body.destinationLocation);
        if (body?.departureLocation != null) trip.departureLocation = String(body.departureLocation);
      }
      this.persist(db);
      return trip;
    }

    const updateTripDriver = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/driver$/);
    if (updateTripDriver && body?.newDriverId) {
      const trip = db.trips.find((t) => t.id === updateTripDriver[1]);
      if (trip) {
        const slot = tripSlot(trip);
        assertMockTripSlot(db, {
          vehicleId: trip.vehicleId, driverId: String(body.newDriverId),
          start: slot.start, end: slot.end, excludeTripId: trip.id,
        });
        trip.driverId = String(body.newDriverId);
      }
      this.persist(db);
      return trip;
    }

    const updateTripVehicle = pathname.match(/^\/api\/v1\/trips\/([^/]+)\/vehicle$/);
    if (updateTripVehicle && body?.newVehicleId) {
      const trip = db.trips.find((t) => t.id === updateTripVehicle[1]);
      if (trip) {
        const slot = tripSlot(trip);
        assertMockTripSlot(db, {
          vehicleId: String(body.newVehicleId), driverId: trip.driverId,
          start: slot.start, end: slot.end, excludeTripId: trip.id,
        });
        // Véhicule de remplacement sur un trajet interrompu : la mission reprend.
        const swapped = trip as ApiTrip & { interrupted?: boolean; resumedAt?: string | null };
        if (IN_PROGRESS_TRIP_STATUSES.has(trip.status) && swapped.interrupted) {
          swapped.interrupted = false;
          swapped.resumedAt = new Date().toISOString();
        }
        trip.vehicleId = String(body.newVehicleId);
      }
      this.persist(db);
      return trip;
    }

    return body ?? { success: true };
  }

  static async delete(path: string): Promise<unknown> {
    await delay();
    const db = this.db();
    const repeated = await this.repeatRoute("DELETE", path, undefined, db); // trajets répétés (lib/trips/repeat-mock)
    if (repeated !== NOT_HANDLED) return repeated;
    const { pathname } = parsePath(path);

    const docArchive = pathname.match(/^\/api\/v1\/documents\/([^/]+)$/);
    if (docArchive) {
      db.vehicleDocuments = db.vehicleDocuments.filter((d) => d.id !== docArchive[1]);
      db.driverDocuments = (db.driverDocuments ?? []).filter((d) => d.id !== docArchive[1]);
      this.persist(db);
      return undefined;
    }

    const tripId = idFromPath(pathname, "/api/v1/trips");
    if (tripId) {
      db.trips = db.trips.filter((t) => t.id !== tripId);
      this.persist(db);
      return undefined;
    }

    const vehicleId = idFromPath(pathname, "/api/v1/vehicles");
    if (vehicleId && !pathname.includes("/documents")) {
      // Un véhicule qui a roulé se retire du parc (historique conservé), il ne se supprime pas.
      const used =
        db.trips.some((t) => t.vehicleId === vehicleId) ||
        db.assignments.some((a) => a.vehicleId === vehicleId) ||
        db.fuelRecharges.some((f) => f.vehicleId === vehicleId) ||
        db.maintenances.some((m) => m.vehicleId === vehicleId) ||
        db.incidents.some((i) => i.vehicleId === vehicleId);
      if (used) {
        throw new Error("Ce véhicule a déjà un historique (trajets, carburant, dépenses ou maintenance) : retirez-le du parc (vente, réforme…) au lieu de le supprimer.");
      }
      db.vehicles = db.vehicles.filter((v) => v.id !== vehicleId);
      db.drivers.forEach((d) => {
        if (d.assignedVehicleId === vehicleId) d.assignedVehicleId = null;
      });
      this.persist(db);
      return undefined;
    }

    const fleetId = idFromPath(pathname, "/api/v1/fleets");
    if (fleetId) {
      db.fleets = db.fleets.filter((f) => f.id !== fleetId);
      this.persist(db);
      return undefined;
    }

    const budgetId = idFromPath(pathname, "/api/v1/budget/budgets");
    if (budgetId) {
      db.budgets = db.budgets.filter((b) => b.id !== budgetId);
      this.persist(db);
      return undefined;
    }

    const planId = idFromPath(pathname, "/api/v1/admin/super/plans");
    if (planId) {
      const plan = db.subscriptionPlans.find((p) => p.id === planId);
      if (plan) plan.isActive = false;
      this.persist(db);
      return undefined;
    }

    const refKind = referenceKind(pathname);
    if (refKind) {
      const refId = idFromPath(pathname, `/api/v1/admin/resources/${refKind}`);
      db.references[refKind] = (db.references[refKind] ?? []).filter((x) => x.id !== refId);
      this.persist(db);
      return undefined;
    }

    const vehicleDocDelete = pathname.match(/^\/api\/v1\/vehicles\/([^/]+)\/documents\/([^/]+)$/);
    if (vehicleDocDelete) {
      const docId = vehicleDocDelete[2];
      db.vehicleDocuments = db.vehicleDocuments.filter((d) => d.id !== docId);
      this.persist(db);
      return undefined;
    }

    const driverDocDelete = pathname.match(/^\/api\/v1\/drivers\/([^/]+)\/documents\/([^/]+)$/);
    if (driverDocDelete) {
      const docId = driverDocDelete[2];
      db.driverDocuments = db.driverDocuments.filter((d) => d.id !== docId);
      this.persist(db);
      return undefined;
    }

    return undefined;
  }
}

export type { PendingSubscriptionRecord, SubscriptionPlanRecord };
