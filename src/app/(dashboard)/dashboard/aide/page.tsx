"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { HelpCenter } from "@/components/fleetman/HelpCenter";
import { useAuth } from "@/context/AuthProvider";
import { getDashboardPathForRole, getPrimaryRole } from "@/lib/auth/session";
import { useLang } from "@/lib/i18n";

export default function DashboardAidePage() {
  const { user } = useAuth();
  const { t } = useLang();
  const role = user ? (getPrimaryRole(user.roles) ?? user.roles[0]) : null;
  const backHref = role ? getDashboardPathForRole(role) : "/dashboard";

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href={backHref}
        className="mb-6 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("Retour")}
      </Link>
      <HelpCenter role={role} inDashboard />
    </div>
  );
}
