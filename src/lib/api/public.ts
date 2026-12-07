import { apiFetch } from "@/lib/api/mock-wrapper";

export type PublicSubscriptionPlan = {
  id: string;
  name: string;
  description: string;
  maxFleets: number;
  maxVehicles: number;
  maxDrivers: number;
  monthlyPrice: number;
  annualPrice: number | null;
  currency: string;
  features: string;
  isActive: boolean;
  sortOrder?: number;
  recommended?: boolean;
  includedFeatures?: string[];
  free?: boolean;
};

export type RegisterManagerDocument = {
  docType: string;
  docNumber: string;
  fileUrl: string;
  fileMimeType?: string;
  fileOriginalName?: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  notes?: string;
};

export type RegisterManagerBody = {
  username: string;
  password: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  companyName: string;
  requestedPlanId?: string;
  requestedBillingCycle?: "MONTHLY" | "ANNUAL";
  documents: RegisterManagerDocument[];
};

/** Chiffres globaux de la page d'accueil, lus dans la base (cache serveur de 10 min). */
export type PublicStats = { vehicles: number; drivers: number; completedTrips: number; kilometers: number };

export function fetchPublicStats() {
  return apiFetch<PublicStats | { data?: PublicStats }>("/api/v1/public/stats", {}, false).then((raw) => {
    const s = (raw as { data?: PublicStats })?.data ?? (raw as PublicStats);
    if (!s || typeof s.vehicles !== "number") throw new Error("stats indisponibles");
    return s;
  });
}

export function fetchPublicSubscriptionPlans() {
  return apiFetch<PublicSubscriptionPlan[] | { data?: PublicSubscriptionPlan[] }>(
    "/api/v1/public/subscription-plans",
    {},
    false
  ).then((raw) => {
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as { data?: PublicSubscriptionPlan[] })?.data)
        ? (raw as { data: PublicSubscriptionPlan[] }).data
        : [];
    return list.map((p) => ({
      ...p,
      monthlyPrice: Number(p.monthlyPrice ?? 0),
      annualPrice: p.annualPrice == null ? null : Number(p.annualPrice),
      // Jackson peut sérialiser isActive → active
      isActive: (p as PublicSubscriptionPlan & { active?: boolean }).isActive
        ?? (p as PublicSubscriptionPlan & { active?: boolean }).active
        ?? true,
    }));
  });
}

export function registerManager(body: RegisterManagerBody) {
  return apiFetch<{ id: string; status: string; message: string }>(
    "/api/v1/public/register-manager",
    { method: "POST", body: JSON.stringify(body) },
    false
  );
}
