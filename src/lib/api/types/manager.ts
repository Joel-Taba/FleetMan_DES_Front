export type PageResponse<T> = {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  empty: boolean;
};

export type ManagerKpiResponse = {
  totalFleets: number;
  totalVehicles: number;
  totalDrivers: number;
  activeTrips: number;
  maintenancesThisMonth: number;
  openIncidents: number;
  totalIncidentCost: number;
  totalFuelLitersThisMonth: number;
  totalFuelCostThisMonth: number;
};

export type FleetManagerResponse = {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyName: string;
  status: string;
  fleetCount: number;
  photoUrl: string | null;
  galleryUrls: string[];
};

export type PlanFeatureDto = {
  key: string;
  label: string;
  enabled: boolean;
};

export type ManagerSubscriptionResponse = {
  managerId: string;
  planId: string | null;
  planName: string;
  subscriptionStatus: string;
  subscriptionStart: string | null;
  subscriptionEnd: string | null;
  graceDays: number;
  daysUntilExpiry: number;
  inGracePeriod: boolean;
  accessAllowed: boolean;
  maxFleets: number;
  maxVehicles: number;
  maxDrivers: number;
  currentFleets: number;
  currentVehicles: number;
  currentDrivers: number;
  features: PlanFeatureDto[];
  /** MONTHLY, ANNUAL ou null (plan gratuit, sans date de fin). Limites : 0 = illimité. */
  billingCycle?: "MONTHLY" | "ANNUAL" | null;
};

export type FleetResponse = {
  id: string;
  name: string;
  phoneNumber: string | null;
  monthlyBudget: number | null;
  creationDate: string;
  managerUserId: string;
  vehicleCount: number | null;
  /** Agence Yowyob de la flotte (flotte = agence du noyau), si le backend l'expose. */
  kernelAgencyId?: string | null;
};

export type VehicleLocation = { latitude: number; longitude: number };

export type VehicleOperational = {
  status: boolean | null;
  currentSpeed: number | null;
  fuelLevel: string | null;
  mileage: number | null;
  odometerReading: number | null;
  bearing: number | null;
  timestamp: string | null;
  currentLocation: VehicleLocation | null;
};

export type VehicleFinancial = {
  insuranceNumber: string | null;
  insuranceExpiryDate: string | null;
  registrationDate: string | null;
  purchaseDate: string | null;
  depreciationRate: number | null;
  costPerKm: number | null;
};

export type VehicleMaintenance = {
  lastMaintenanceDate: string | null;
  nextMaintenanceDue: string | null;
  engineStatus: string | null;
  batteryHealth: number | null;
  maintenanceStatus: string | null;
};

export type ApiVehicle = {
  id: string;
  fleetId: string;
  managerId: string;
  currentDriverId: string | null;
  vehicleTypeId: string | null;
  licensePlate: string;
  vehicleSerialNumber: string | null;
  brand: string;
  model: string;
  manufacturingYear: number | null;
  transmissionType: string | null;
  fuelType: string | null;
  tankCapacity: number | null;
  totalSeatNumber: number | null;
  averageFuelConsumption: number | null;
  color: string | null;
  status: string;
  photoUrl: string | null;
  galleryUrls?: string[] | null;
  financialParameters: VehicleFinancial | null;
  maintenanceParameters: VehicleMaintenance | null;
  operationalParameters: VehicleOperational | null;
  /** Motif du statut courant et, pour un véhicule retiré du parc, sa sortie. */
  lifecycle?: VehicleLifecycleInfo | null;
};

export type VehicleLifecycleInfo = {
  statusReason: string | null;
  statusChangedAt: string | null;
  retiredAt: string | null;
  retirementType: string | null;
  retirementReason: string | null;
  salePrice: number | null;
};

export type DriverAbsence = {
  id: string;
  driverId: string;
  /** LEAVE (congé), SICK_LEAVE (arrêt maladie) ou SUSPENSION. */
  type: string;
  startDate: string;
  endDate: string | null;
  reason: string | null;
  createdAt: string | null;
  cancelledAt: string | null;
};

export type ApiDriver = {
  userId: string;
  /** false : compte bloqué par le gestionnaire (connexion refusée, non engageable). */
  isActive?: boolean | null;
  fleetId: string;
  managerId: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  username?: string | null;
  licenceNumber: string;
  status: string;
  assignedVehicleId: string | null;
  photoUrl: string | null;
  onActiveTrip?: boolean;
  /** Statut contractuel : ACTIVE ou LEFT ; `status` donne le statut du jour (ACTIVE, ON_LEAVE, SUSPENDED, LEFT). */
  contractStatus?: string | null;
  hireDate?: string | null;
  leftAt?: string | null;
  leftReason?: string | null;
  currentAbsence?: DriverAbsence | null;
  nextAbsence?: DriverAbsence | null;
  fleetName?: string | null;
  assignedVehicleLabel?: string | null;
};

/** Champs communs de revue et de version (fleet.documents). */
export type DocumentReviewFields = {
  /** PENDING, APPROVED ou REJECTED ; `status` en découle : PENDING, REJECTED, VALID, EXPIRING_SOON, EXPIRED, REPLACED, ARCHIVED. */
  reviewStatus?: string;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  version?: number;
  /** Version en vigueur de la pièce. */
  current?: boolean;
  archiveReason?: string | null;
  submittedBy?: string | null;
  targetType?: string;
  targetId?: string;
  targetName?: string | null;
};

export type DocumentChecklistItem = {
  docType: string;
  legal: boolean;
  mandatory: boolean;
  /** OK, EXPIRING, EXPIRED, PENDING, REJECTED ou MISSING. */
  state: string;
  expiryDate: string | null;
  documentId: string | null;
  renewalPending: boolean;
  /** Pièce demandée par le contrôleur et pas encore déposée. */
  requestedAt?: string | null;
  requestMessage?: string | null;
};

export type DocumentCatalogEntry = {
  targetType: string;
  docType: string;
  legal: boolean;
  mandatory: boolean;
  expiryRequired: boolean;
};

export type MissingDocumentPiece = {
  entityType: string;
  entityId: string;
  entityName: string;
  docType: string;
  state: string;
};

export type VehicleDocumentResponse = DocumentReviewFields & {
  id: string;
  vehicleId: string;
  docType: string;
  docNumber: string;
  issuer: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  fileUrl: string;
  fileMimeType?: string | null;
  fileOriginalName?: string | null;
  fileSizeBytes?: number | null;
  status: string;
  daysUntilExpiry: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DriverDocumentResponse = DocumentReviewFields & {
  id: string;
  driverId: string;
  docType: string;
  docNumber: string;
  issuer: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  fileUrl: string;
  fileMimeType?: string | null;
  fileOriginalName?: string | null;
  fileSizeBytes?: number | null;
  status: string;
  daysUntilExpiry: number;
  notes: string | null;
  licenseCategories: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TripDetailInput = {
  itemType: "PASSENGER" | "CARGO" | "OTHER";
  description?: string;
  quantity: number;
  weight?: number;
  departureQuantity?: number;
  /** Indice de l'arrêt (0…n-1) dans la liste des arrêts ; à défaut, le dernier. */
  stopIndex?: number;
};

export type TripDetailLine = {
  id?: string;
  itemType?: string;
  description?: string;
  quantity?: number;
  weight?: number;
  departureQuantity?: number;
  /** Quantité livrée (ou ramassée) à l'arrêt. */
  deliveredQuantity?: number | null;
  returnQuantity?: number;
  /** Arrêt de la tournée où la ligne est traitée. */
  stopId?: string | null;
  /** Motif d'un écart entre quantité prévue et traitée. */
  shortageReason?: string | null;
};

export type TripStopStatus = "PENDING" | "ARRIVED" | "COMPLETED" | "FAILED" | "SKIPPED";

export type TripStop = {
  id: string;
  tripId: string;
  sequence: number;
  stopType: "DELIVERY" | "PICKUP";
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  instructions?: string | null;
  plannedArrival?: string | null;
  status: TripStopStatus;
  arrivedAt?: string | null;
  completedAt?: string | null;
  recipientName?: string | null;
  proofUrl?: string | null;
  notes?: string | null;
  failureReason?: string | null;
  failureNotes?: string | null;
  delayMinutes?: number | null;
  punctuality?: "ON_TIME" | "LATE" | "EARLY" | null;
};

export type ApiTrip = {
  id: string;
  vehicleId: string;
  driverId: string;
  fleetId?: string | null;
  status: string;
  startDate: string;
  startTime: string;
  /** Retour prévu : fin du créneau occupé par le trajet. */
  scheduledReturnDatetime?: string | null;
  endDate: string | null;
  endTime: string | null;
  distanceKm: number | null;
  durationMinutes: number | null;
  tripCode?: string | null;
  departureKmIndex?: number | null;
  departureFuelIndex?: number | null;
  departureLocation?: string | null;
  departureLat?: number | null;
  departureLng?: number | null;
  returnLocation?: string | null;
  returnLat?: number | null;
  returnLng?: number | null;
  returnKmIndex?: number | null;
  returnFuelIndex?: number | null;
  computedDistanceKm?: number | null;
  computedFuelConsumed?: number | null;
  missionObject?: string | null;
  destinationLocation?: string | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  /** Arrivée à destination (livraison), avant le retour à la base. */
  arrivedAt?: string | null;
  arrivalLocation?: string | null;
  arrivalNotes?: string | null;
  /** Poste (affectation) pendant lequel le trajet est effectué. */
  assignmentId?: string | null;
  /** Remorque attelée au véhicule du trajet, et sa plaque (nulles sans remorque). */
  trailerId?: string | null;
  trailerPlate?: string | null;
  cancelReason?: string | null;
  departureRegisteredAt?: string | null;
  /** Véhicule immobilisé par un incident grave pendant le trajet (mission suspendue). */
  interruptedAt?: string | null;
  resumedAt?: string | null;
  interruptionIncidentId?: string | null;
  interrupted?: boolean;
  details?: TripDetailLine[];
  /** Arrêts de la tournée, dans l'ordre de passage prévu. */
  stops?: TripStop[];
};

export type ScheduleResponse = {
  id: string;
  fleetId: string;
  managerId: string;
  title: string;
  periodType: string;
  startDate: string;
  endDate: string;
  status: string;
  notes: string | null;
  createdAt: string;
  /** Suivi des accusés de réception (postes à venir, confirmés, modifiés non confirmés). */
  upcomingShifts?: number | null;
  acknowledgedShifts?: number | null;
  changedUnacknowledged?: number | null;
};

export type AssignmentResponse = {
  id: string;
  scheduleId: string;
  fleetId: string;
  vehicleId: string;
  driverId: string;
  startDatetime: string;
  endDatetime: string;
  status: string;
  /** Km du poste : somme des trajets terminés, posée à la fin automatique du poste. */
  actualKm: number | null;
  notes: string | null;
  createdAt: string;
  /** Trajets rattachés au poste. */
  tripCount?: number;
  /** Accusé de réception du chauffeur (remis à zéro à chaque modification). */
  acknowledgedAt?: string | null;
  /** Motif de la dernière modification après publication. */
  changeReason?: string | null;
  changedAt?: string | null;
  /** Motif de dépassement accepté des règles de temps de travail. */
  workRuleOverride?: string | null;
  cancelReason?: string | null;
};

export type WorkRuleViolation = { code: string; message: string };

export type WorkRules = {
  maxShiftHours: number;
  minRestHours: number;
  maxWeeklyHours: number;
  maxConsecutiveDays: number;
};

export type WorkCheckResult = { violations: WorkRuleViolation[]; limits: WorkRules };

export type ShiftTemplate = {
  id: string;
  name: string;
  /** HH:mm[:ss] ; une fin inférieure au début désigne un poste de nuit. */
  startTime: string;
  endTime: string;
  sortOrder: number;
};

export type SkippedShift = { driverId: string; vehicleId: string; start: string; reason: string };

export type DuplicateScheduleResult = {
  schedule: ScheduleResponse;
  copied: number;
  skipped: SkippedShift[];
};

/** Complément de chargement signalé en route par le chauffeur. */
export type MissionSubmission = {
  id: string;
  tripId: string;
  submittedBy: string;
  changeType: "ADD" | "REMOVE";
  detailId: string | null;
  itemType: string;
  description: string | null;
  quantity: number | null;
  weight: number | null;
  notes: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type IncidentResponse = {
  /** Flotte de l'opération, figée à sa création (le véhicule a pu changer de flotte depuis). */
  fleetId?: string | null;
  id: string;
  type: string;
  description: string;
  severity: string;
  status: string;
  incidentDateTime: string;
  resolvedAt: string | null;
  cost: number | null;
  isCritical: boolean;
  isOpen: boolean;
  vehicleId: string;
  vehicleRegistration: string | null;
  driverId: string | null;
  driverFullName: string | null;
  report?: string | null;
  reportedBy?: string | null;
  policeReportNumber?: string | null;
  insuranceClaimNumber?: string | null;
  /** Coordonnées GPS jointes à la déclaration. */
  location?: { longitude: number; latitude: number; name?: string | null } | null;
  vehicleDrivable?: boolean;
  vehicleImmobilized?: boolean;
  /** Résumé du dossier (listes). */
  locationLabel?: string | null;
  photoCount?: number | null;
  attachmentCount?: number | null;
  reportedByName?: string | null;
  handlerName?: string | null;
  tripId?: string | null;
  tripCode?: string | null;
  tripInterrupted?: boolean | null;
  declaredAt?: string | null;
  lastEventAt?: string | null;
  lastEventType?: string | null;
  infoRequestPending?: boolean | null;
};

export type MaintenanceResponse = {
  /** Flotte de l'opération, figée à sa création (le véhicule a pu changer de flotte depuis). */
  fleetId?: string | null;
  id: string;
  subject: string;
  cost: number | null;
  dateTime: string;
  report: string | null;
  vehicleId: string;
  vehicleRegistration: string | null;
  driverId: string | null;
  driverFullName: string | null;
};

export type FuelRechargeResponse = {
  /** Flotte de l'opération, figée à sa création (le véhicule a pu changer de flotte depuis). */
  fleetId?: string | null;
  id: string;
  quantity: number;
  price: number;
  unitCost: number | null;
  rechargeDateTime: string;
  stationName: string | null;
  vehicleId: string;
  vehicleRegistration: string | null;
  driverId: string | null;
  driverFullName: string | null;
};

export type ComplianceReportDto = {
  managerId: string;
  totalDocuments: number;
  validDocuments: number;
  expiringSoonDocuments: number;
  expiredDocuments: number;
  /** Pièces exigées absentes, en attente de contrôle, rejetées. */
  missingDocuments?: number;
  pendingDocuments?: number;
  rejectedDocuments?: number;
  compliantTargets?: number;
  totalTargets?: number;
  complianceRate: number;
};

export type ExpiringDocumentDto = {
  documentId: string;
  entityType: string;
  entityId: string;
  entityName: string;
  docType: string;
  docNumber: string;
  expiryDate: string;
  daysUntilExpiry: number;
  status: string;
  fileUrl?: string | null;
  fileMimeType?: string | null;
};

export type AlertEventResponse = {
  id: string;
  ruleId: string | null;
  ruleName: string | null;
  title: string;
  message: string;
  triggerType: string | null;
  actionType: string | null;
  sourceEntityId: string | null;
  sourceEntityType: string | null;
  readStatus: string;
  unread: boolean;
  sentAt: string;
  readAt: string | null;
};

export type KpiSnapshot = {
  id: string;
  fleetId: string;
  entityType: string;
  entityId: string;
  periodType: string;
  periodStart: string;
  periodEnd: string;
  totalKm: number | null;
  totalTrips: number | null;
  totalDrivingHours: number | null;
  availabilityRate: number | null;
  totalFuelCost: number | null;
  totalFuelLiters: number | null;
  totalMaintenanceCost: number | null;
  totalIncidentCost: number | null;
  costPerKm: number | null;
  fuelPer100Km: number | null;
  totalIncidents: number | null;
  incidentRate: number | null;
  avgDriverScore: number | null;
  docComplianceRate: number | null;
  calculatedAt: string;
};

export type BudgetScope = "FLEET" | "VEHICLE";

export type ExpenseType =
  | "FUEL"
  | "MAINTENANCE"
  | "INCIDENT"
  | "FINE"
  | "TOLL"
  | "PARKING"
  | "MEAL"
  | "LODGING"
  | "OTHER";

export type BudgetResponse = {
  id: string;
  scope: BudgetScope;
  entityId: string;
  managerId: string;
  budgetMonth: string;
  amount: number;
  consumed: number;
  remaining: number;
  consumptionRate: number;
  alertLevel: string;
  exceeded: boolean;
  alert80Sent: boolean;
  alert100Sent: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ExpenseResponse = {
  id: string;
  expenseType: ExpenseType;
  amount: number;
  description: string | null;
  expenseDate: string;
  status: string;
  sourceType: string;
  sourceId: string | null;
  rejectionReason: string | null;
  validatedAt: string | null;
  validatedBy: string | null;
  vehicleId: string;
  vehicleRegistration: string | null;
  fleetId: string;
  managerId: string;
  driverId: string | null;
  driverFullName: string | null;
  createdAt: string;
  /** Auteur de la saisie : il ne peut pas valider sa propre dépense. */
  createdBy?: string | null;
  /** MANAGER ou ADMIN (saisie par un gestionnaire, au-dessus du seuil, ou dépassement de budget). */
  approvalLevel?: "MANAGER" | "ADMIN" | null;
  overBudget?: boolean;
  /** Justificatif, exigé pour approuver une dépense manuelle. */
  receiptUrl?: string | null;
  receiptName?: string | null;
  receiptMime?: string | null;
  /** Trajet pendant lequel le frais a été engagé (null si aucun). */
  tripId?: string | null;
};

export type ExpenseSummaryResponse = {
  fuel: number;
  maintenance: number;
  incident: number;
  fine: number;
  toll: number;
  parking?: number;
  meal?: number;
  lodging?: number;
  other: number;
  total: number;
};

// ── Suivi des budgets ───────────────────────────────────────────────────────

export type BudgetUsage = {
  /** Plafond du niveau ; null s'il n'en a pas (véhicule sans budget, flotte sans enveloppe). */
  budget: number | null;
  consumed: number;
  /** Dépenses en attente de validation, pas encore imputées. */
  pending: number;
  remaining: number | null;
  rate: number | null;
  /** Fin de mois au rythme actuel ; null si le mois n'a pas commencé. */
  projected: number | null;
};

export type VehicleBudgetUsage = {
  vehicleId: string;
  plate: string | null;
  budgetId: string | null;
  usage: BudgetUsage;
  alertLevel: string | null;
  expenseCount: number;
  km: number;
  costPerKm: number | null;
};

export type FleetBudgetUsage = {
  fleetId: string;
  name: string;
  managerName: string | null;
  budgetId: string | null;
  usage: BudgetUsage;
  alertLevel: string | null;
  allocatedToVehicles: number;
  unallocated: number | null;
  km: number;
  costPerKm: number | null;
  vehicles: VehicleBudgetUsage[];
};

export type BudgetShare = { key: string; label: string | null; amount: number; count: number; share: number };

export type BudgetTrackedExpense = {
  id: string;
  plate: string | null;
  driverName: string | null;
  type: string;
  source: string;
  amount: number;
  date: string;
  description: string | null;
};

export type BudgetOverview = {
  month: string;
  daysElapsed: number;
  daysInMonth: number;
  totals: BudgetUsage;
  allocatedToVehicles: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  rejectedAmount: number;
  overBudgetCount: number;
  km: number;
  costPerKm: number | null;
  fleets: FleetBudgetUsage[];
  byType: BudgetShare[];
  byDriver: BudgetShare[];
  bySource: BudgetShare[];
  trend: { month: string; budget: number; consumed: number }[];
  daily: { date: string; cumulative: number }[];
  topExpenses: BudgetTrackedExpense[];
};

export type BudgetLedgerEntry = {
  at: string;
  /** EXPENSE, CREATED, AMOUNT_CHANGED, DELETED, THRESHOLD_80, THRESHOLD_100 ou RECOVERED. */
  kind: string;
  amount: number | null;
  oldAmount: number | null;
  budgetAfter: number;
  consumedAfter: number;
  remainingAfter: number;
  expenseType: string | null;
  description: string | null;
  vehiclePlate: string | null;
  driverName: string | null;
  source: string | null;
  expenseId: string | null;
  submittedBy: string | null;
  validatedBy: string | null;
  validatedAt: string | null;
  receiptUrl: string | null;
  overBudget: boolean;
  actor: string | null;
  note: string | null;
};

export type BudgetLedgerOpenExpense = {
  id: string;
  date: string;
  type: string;
  amount: number;
  description: string | null;
  vehiclePlate: string | null;
  driverName: string | null;
  approvalLevel: string | null;
  rejectionReason: string | null;
  submittedBy: string | null;
};

export type BudgetLedger = {
  budgetId: string;
  scope: string;
  entityName: string | null;
  month: string;
  amount: number;
  consumed: number;
  remaining: number;
  alertLevel: string;
  entries: BudgetLedgerEntry[];
  pending: BudgetLedgerOpenExpense[];
  rejected: BudgetLedgerOpenExpense[];
};

// ── Dossier d'incident ──────────────────────────────────────────────────────

export type IncidentCaseDetails = {
  locationLabel: string | null;
  estimatedCost: number | null;
  injuries: boolean;
  injuriesCount: number | null;
  thirdPartyInvolved: boolean;
  thirdPartyName: string | null;
  thirdPartyPlate: string | null;
  thirdPartyInsurer: string | null;
  thirdPartyContact: string | null;
  insuranceStatus: string;
  insurerName: string | null;
  refundAmount: number | null;
  refundDate: string | null;
  rootCause: string | null;
  correctiveAction: string | null;
  responsibility: string;
  maintenanceId: string | null;
  handlerId: string | null;
  acknowledgedAt: string | null;
  closedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type IncidentCase = {
  incident: IncidentResponse;
  details: IncidentCaseDetails;
  tripCode: string | null;
  handlerName: string | null;
  reportedByName: string | null;
  vehicleStatus: string | null;
  vehicleImmobilized: boolean;
  vehicleDrivable: boolean;
  attachments: { id: string; kind: string; fileUrl: string; fileName: string | null; mimeType: string | null; uploadedBy: string | null; createdAt: string }[];
  timeline: { at: string; type: string; fromStatus: string | null; toStatus: string | null; actor: string | null; note: string | null; byDriver?: boolean }[];
  costs: { id: string; type: string; amount: number; description: string | null; status: string; approvalLevel: string | null; receiptUrl: string | null; date: string; rejectionReason: string | null; source: string }[];
  approvedCosts: number;
  pendingCosts: number;
  netCost: number;
  closureGaps: string[];
  handlers: { id: string; name: string }[];
  /** Demande d'information du gestionnaire encore sans réponse du chauffeur. */
  pendingInfoRequest?: string | null;
};

// ── Effectifs : demandes d'absence, relevés terrain (domaine workforce) ─────────

/** Demande d'absence d'un chauffeur ; conflicts = postes et trajets prévus sur ces jours (demande en attente). */
export type AbsenceRequest = {
  id: string;
  driverId: string;
  /** LEAVE ou SICK_LEAVE. */
  type: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  /** PENDING, APPROVED, REJECTED ou WITHDRAWN. */
  status: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  absenceId: string | null;
  createdAt: string;
  conflicts: number;
};

/** Relevé terrain (compteur, jauge) saisi par le chauffeur, avec ses anomalies. */
export type VehicleOperationalUpdate = {
  id: string;
  vehicleId: string;
  authorId: string | null;
  authorName: string | null;
  odometerBefore: number | null;
  odometerAfter: number | null;
  fuelBefore: string | null;
  fuelAfter: string | null;
  accepted: boolean;
  /** FUEL_LOW, ODOMETER_JUMP, ODOMETER_DECREASE. */
  anomalies: string[];
  createdAt: string;
};

/** Pièce demandée par le contrôleur. */
export type DocumentRequestResult = { docType: string; requestedAt: string; message: string | null };

/** Messagerie gestionnaire ↔ chauffeur : une conversation par chauffeur des flottes du gestionnaire. */
export type MessageConversation = {
  driverId: string;
  driverName: string | null;
  fleetId: string | null;
  fleetName: string | null;
  /** null tant qu'aucun message n'a été échangé. */
  lastMessage: string | null;
  lastFromDriver: boolean;
  lastAt: string | null;
  unread: number;
};

/** Message d'un fil (le plus ancien en premier). */
export type DriverMessage = {
  id: string;
  driverId: string;
  senderId: string;
  senderName: string | null;
  fromDriver: boolean;
  body: string;
  /** Envoyé à toute la flotte. */
  broadcast: boolean;
  readAt: string | null;
  createdAt: string;
};

// ── Suivi GPS en direct des trajets ──────────────────────────────────────────

/** Point GPS partagé par le chauffeur (vitesse en km/h, horodatage ISO UTC). */
export type TripPositionPoint = {
  lat: number;
  lng: number;
  speed: number | null;
  at: string;
};

/** Dernière position et tracé récent d'un trajet (du plus ancien au plus récent). */
export type TripPositions = {
  tripId: string;
  tripCode: string | null;
  status: string;
  vehicleId: string | null;
  licensePlate: string | null;
  /** null tant que le chauffeur n'a jamais partagé sa position. */
  last: TripPositionPoint | null;
  track: TripPositionPoint[];
};

/** Trajet en cours sur la carte de suivi de toute la flotte. */
export type LiveTripPosition = {
  tripId: string;
  tripCode: string | null;
  status: string;
  fleetId: string;
  vehicleId: string | null;
  licensePlate: string | null;
  driverId: string | null;
  last: TripPositionPoint | null;
  track: TripPositionPoint[];
};
