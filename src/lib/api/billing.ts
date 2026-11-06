import { apiFetch } from "@/lib/api/mock-wrapper";

const BASE = "/api/v1/admin/super/billing";

export type CompanyState = "PENDING" | "SUSPENDED" | "EXPIRED" | "GRACE" | "EXPIRING" | "ACTIVE" | "FREE";

export type BillingCompany = {
  id: string;
  name: string;
  adminName: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  planId: string | null;
  planName: string | null;
  monthlyPrice: number | null;
  annualPrice: number | null;
  billingCycle: "MONTHLY" | "ANNUAL" | null;
  subscriptionStatus: string;
  state: CompanyState;
  subscriptionStart: string | null;
  subscriptionEnd: string | null;
  daysLeft: number | null;
  graceDays: number;
  monthlyRevenue: number;
  maxFleets: number;
  maxVehicles: number;
  maxDrivers: number;
  fleets: number;
  vehicles: number;
  drivers: number;
  managers: number;
  lastPaymentAt: string | null;
  pendingOrders: number;
  suspensionReason: string | null;
  suspendedAt: string | null;
  createdAt: string | null;
};

export type BillingOrder = {
  id: string;
  companyId: string | null;
  companyName: string | null;
  planName: string;
  billingCycle: string | null;
  amount: number;
  currency: string;
  status: string;
  paymentProvider: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentNote: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
  paidAt: string | null;
};

export type BillingEvent = {
  id: string;
  type: string;
  actorName: string | null;
  planName: string | null;
  periodEnd: string | null;
  amount: number | null;
  reference: string | null;
  reason: string | null;
  at: string;
};

export type BillingCompanyDetail = {
  company: BillingCompany;
  legalName: string | null;
  legalForm: string | null;
  registrationNumber: string | null;
  taxId: string | null;
  sector: string | null;
  address: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  orders: BillingOrder[];
  events: BillingEvent[];
};

export type BillingOverview = {
  companies: number;
  payingCompanies: number;
  freeCompanies: number;
  pendingRequests: number;
  monthlyRecurringRevenue: number;
  annualRecurringRevenue: number;
  collectedThisMonth: number;
  collectedTotal: number;
  pendingOrders: number;
  pendingOrdersAmount: number;
  states: { state: CompanyState; count: number }[];
  plans: { planName: string; companies: number; monthlyRevenue: number }[];
  revenue: { month: string; amount: number }[];
  expiringSoon: BillingCompany[];
  paymentSimulation: boolean;
};

export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE", "OTHER"] as const;

function post<T>(path: string, body?: unknown) {
  return apiFetch<T>(`${BASE}${path}`, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
}

export function fetchBillingOverview() {
  return apiFetch<BillingOverview>(`${BASE}/overview`);
}

export function fetchBillingCompanies() {
  return apiFetch<BillingCompany[]>(`${BASE}/companies`);
}

export function fetchBillingCompany(id: string) {
  return apiFetch<BillingCompanyDetail>(`${BASE}/companies/${id}`);
}

export function fetchBillingOrders() {
  return apiFetch<BillingOrder[]>(`${BASE}/orders`);
}

export function changeCompanyPlan(id: string, planId: string, billingCycle: string, reason: string) {
  return post<BillingCompanyDetail>(`/companies/${id}/plan`, { planId, billingCycle, reason });
}

export function extendCompanySubscription(id: string, days: number, reason: string) {
  return post<BillingCompanyDetail>(`/companies/${id}/extend`, { days, reason });
}

export function suspendCompany(id: string, reason: string) {
  return post<BillingCompanyDetail>(`/companies/${id}/suspend`, { reason });
}

export function reactivateCompany(id: string, reason: string) {
  return post<BillingCompanyDetail>(`/companies/${id}/reactivate`, { reason });
}

export function remindCompany(id: string) {
  return post<BillingCompanyDetail>(`/companies/${id}/remind`);
}

export function recordOrderPayment(id: string, body: { method: string; reference: string; note: string }) {
  return post<BillingOrder>(`/orders/${id}/record-payment`, body);
}

export function cancelOrderAsAdmin(id: string, reason: string) {
  return post<BillingOrder>(`/orders/${id}/cancel`, { reason });
}
