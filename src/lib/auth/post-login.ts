import type { AuthUser } from "./types";
import type { UserRole } from "@/lib/types";
import { getDashboardPathForRole, getDashboardPathForUser } from "./session";
import { fetchOnboardingStatus, type OnboardingStatus } from "@/lib/api/sso";

export type PostLoginDestination =
  | { kind: "redirect"; path: string }
  | { kind: "pending"; status: OnboardingStatus }
  | { kind: "no_access"; status: OnboardingStatus | null };

const ROLES: UserRole[] = ["FLEET_SUPER_ADMIN", "FLEET_ADMIN", "FLEET_MANAGER", "FLEET_DRIVER"];

function dashboardFor(user: AuthUser, status: OnboardingStatus | null): string | null {
  const fromUser = getDashboardPathForUser(user);
  if (fromUser !== "/login") return fromUser;
  const role = status?.role?.replace(/^ROLE_/, "") as UserRole | undefined;
  return role && ROLES.includes(role) ? getDashboardPathForRole(role) : null;
}

/**
 * Où envoyer la personne après l'ouverture de sa session SSO, selon l'état de
 * son entreprise côté FleetMan (GET /api/v1/onboarding/status).
 */
export async function resolvePostLoginDestination(user: AuthUser): Promise<PostLoginDestination> {
  let status: OnboardingStatus | null = null;
  try {
    status = await fetchOnboardingStatus();
  } catch {
    // Statut illisible : un compte qui a déjà un rôle FleetMan garde son espace.
    const path = dashboardFor(user, null);
    return path ? { kind: "redirect", path } : { kind: "no_access", status: null };
  }
  switch (status.state) {
    case "READY": {
      const path = dashboardFor(user, status);
      return path ? { kind: "redirect", path } : { kind: "no_access", status };
    }
    case "NEEDS_COMPANY":
      return { kind: "redirect", path: "/onboarding" };
    case "PENDING_APPROVAL":
      return { kind: "pending", status };
    default:
      return { kind: "no_access", status };
  }
}
