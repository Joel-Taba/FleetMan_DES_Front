"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { usePlanFeatures } from "@/hooks/use-plan-features";
import { getCurrentUser } from "@/lib/auth/session";

const ALLOWED_WHEN_BLOCKED = [
  "/dashboard/manager/settings",
  "/dashboard/manager/subscription",
  "/dashboard/manager/subscription-expired",
  "/dashboard/admin/subscription",
  "/dashboard/admin/settings",
];

export function SubscriptionGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = getCurrentUser();
  const roles = user?.roles ?? [];
  const isAdmin = roles.includes("FLEET_ADMIN") && !roles.includes("FLEET_SUPER_ADMIN");
  const isManager = roles.includes("FLEET_MANAGER") || isAdmin;
  const { subscription, loading, accessAllowed } = usePlanFeatures();

  useEffect(() => {
    if (!isManager || loading || !subscription) return;
    const allowed = ALLOWED_WHEN_BLOCKED.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`)
    );
    if (!accessAllowed && !allowed) {
      // L'administrateur renouvelle lui-même ; un gestionnaire est invité à le contacter.
      router.replace(isAdmin ? "/dashboard/admin/subscription" : "/dashboard/manager/subscription-expired");
    }
  }, [isManager, isAdmin, loading, subscription, accessAllowed, pathname, router]);

  return <>{children}</>;
}
