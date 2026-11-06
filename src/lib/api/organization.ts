import { apiFetch, apiFetchFormData } from "@/lib/api/mock-wrapper";

const BASE = "/api/v1/organization";

export type OrganizationProfile = {
  adminId: string;
  organizationName: string;
  logoUrl: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  managerCount: number;
  fleetCount: number;
  vehicleCount: number;
  driverCount: number;
  legalName: string | null;
  legalForm: string | null;
  registrationNumber: string | null;
  taxId: string | null;
  sector: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  website: string | null;
  createdAt: string | null;
  siteCount: number;
  completeness: number;
  missingFields: string[];
};

export type OrganizationProfileBody = {
  organizationName: string;
  legalName: string;
  legalForm: string;
  registrationNumber: string;
  taxId: string;
  sector: string;
  address: string;
  city: string;
  country: string;
  companyPhone: string;
  companyEmail: string;
  website: string;
};

export type CompanySite = {
  id: string;
  name: string;
  siteType: string;
  address: string | null;
  city: string;
  phone: string | null;
  active: boolean;
  fleetCount: number;
};

export type SiteBody = {
  name: string;
  siteType: string;
  address: string;
  city: string;
  phone: string;
};

export type StructureFleet = {
  id: string;
  name: string;
  siteId: string | null;
  managerId: string | null;
  managerName: string | null;
  managerStatus: string | null;
  vehicleCount: number;
  driverCount: number;
};

export type StructureManager = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  accountStatus: string;
  fleetCount: number;
};

export type OrganizationStructure = {
  sites: CompanySite[];
  fleets: StructureFleet[];
  managers: StructureManager[];
};

export const LEGAL_FORMS = ["ETS", "SARL", "SARLU", "SA", "SAS", "GIE", "COOPERATIVE", "OTHER"] as const;
export const SECTORS = [
  "FREIGHT",
  "PASSENGER",
  "LOGISTICS",
  "DISTRIBUTION",
  "CONSTRUCTION",
  "EXTRACTIVE",
  "AGRICULTURE",
  "SERVICES",
  "OTHER",
] as const;
export const SITE_TYPES = ["HEAD_OFFICE", "DEPOT", "AGENCY", "WORKSHOP"] as const;

export function fetchOrganizationProfile() {
  return apiFetch<OrganizationProfile>(`${BASE}/profile`);
}

export function updateOrganizationProfile(body: OrganizationProfileBody) {
  return apiFetch<OrganizationProfile>(`${BASE}/profile`, { method: "PUT", body: JSON.stringify(body) });
}

export function uploadOrganizationLogo(file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFetchFormData<OrganizationProfile>(`${BASE}/logo`, form);
}

export function fetchOrganizationStructure() {
  return apiFetch<OrganizationStructure>(`${BASE}/structure`);
}

export function createCompanySite(body: SiteBody) {
  return apiFetch<CompanySite>(`${BASE}/sites`, { method: "POST", body: JSON.stringify(body) });
}

export function updateCompanySite(id: string, body: SiteBody) {
  return apiFetch<CompanySite>(`${BASE}/sites/${id}`, { method: "PUT", body: JSON.stringify(body) });
}

export function setCompanySiteActive(id: string, active: boolean) {
  return apiFetch<CompanySite>(`${BASE}/sites/${id}/active`, { method: "PATCH", body: JSON.stringify({ active }) });
}

export function deleteCompanySite(id: string) {
  return apiFetch<void>(`${BASE}/sites/${id}`, { method: "DELETE" });
}

export function attachFleetToSite(fleetId: string, siteId: string | null) {
  return apiFetch<void>(`${BASE}/fleets/${fleetId}/site`, { method: "PUT", body: JSON.stringify({ siteId }) });
}

export type OverviewFleet = {
  id: string;
  name: string;
  siteName: string | null;
  managerId: string | null;
  managerName: string | null;
  managerStatus: string | null;
  vehicles: number;
  available: number;
  onTrip: number;
  inMaintenance: number;
  immobilized: number;
  drivers: number;
  driversAvailable: number;
  activeTrips: number;
  openIncidents: number;
  budget: number | null;
  consumed: number;
  pendingExpenses: number;
};

export type OverviewActivity = {
  kind: "INCIDENT" | "TRIP" | "EXPENSE" | "DOCUMENT";
  id: string;
  subject: string | null;
  status: string | null;
  detail: string | null;
  amount: number | null;
  at: string;
};

export type CompanyOverview = {
  fleets: OverviewFleet[];
  staff: {
    managers: number;
    managersActive: number;
    managersSuspended: number;
    drivers: number;
    driversAvailable: number;
    driversAbsent: number;
    driversSuspended: number;
  };
  operations: {
    plannedToday: number;
    activeTrips: number;
    overdueTrips: number;
    completedThisMonth: number;
    distanceThisMonth: number;
    openIncidents: number;
    criticalIncidents: number;
    pendingLoadChanges: number;
  };
  expensesToApprove: { count: number; amount: number };
  costsThisMonth: { type: string; amount: number }[];
  costTrend: { month: string; amount: number }[];
  documents: {
    totalDocuments: number;
    validDocuments: number;
    expiringSoonDocuments: number;
    expiredDocuments: number;
    missingDocuments: number;
    pendingDocuments: number;
    rejectedDocuments: number;
    compliantTargets: number;
    totalTargets: number;
    complianceRate: number;
  };
  recent: OverviewActivity[];
};

export function fetchCompanyOverview() {
  return apiFetch<CompanyOverview>(`${BASE}/overview`);
}

export type OrganizationVehicle = {
  id: string;
  fleetId: string | null;
  currentDriverId: string | null;
  vehicleTypeLabel: string | null;
  licensePlate: string;
  brand: string | null;
  model: string | null;
  manufacturingYear: number | null;
  status: string;
};

export type OrganizationDriver = {
  userId: string;
  fleetId: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  licenceNumber: string | null;
  status: string;
  assignedVehicleId: string | null;
};

export type OrganizationTrip = {
  id: string;
  tripCode: string | null;
  fleetId: string | null;
  status: string;
  startDate: string | null;
  startTime: string | null;
  departureLocation: string | null;
  returnLocation: string | null;
  missionObject: string | null;
  distanceKm: number | null;
  computedDistanceKm: number | null;
  vehicleRegistration: string | null;
  driverFullName: string | null;
};

export type OrganizationIncident = {
  id: string;
  type: string;
  severity: string | null;
  status: string;
  description: string | null;
  incidentDateTime: string;
  cost: number | null;
  vehicleId: string | null;
  driverFullName: string | null;
  vehicleRegistration: string | null;
};

export function fetchOrganizationVehicles() {
  return apiFetch<OrganizationVehicle[]>(`${BASE}/vehicles`);
}

export function fetchOrganizationDrivers() {
  return apiFetch<OrganizationDriver[]>(`${BASE}/drivers`);
}

export function fetchOrganizationTrips() {
  return apiFetch<OrganizationTrip[]>(`${BASE}/trips`);
}

export function fetchOrganizationIncidents() {
  return apiFetch<OrganizationIncident[]>(`${BASE}/incidents`);
}
