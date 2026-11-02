"use client";

import { LanguageSelect } from "@/components/LanguageSelect";
import { Bell, Car, ClipboardList, Home, Menu, Route, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { DashboardSidebar } from "./DashboardSidebar";
import { DashboardHeader } from "./DashboardHeader";
import { OfflineBanner } from "@/components/offline/OfflineBanner";
import { BootstrapProgress } from "@/components/offline/BootstrapProgress";
import { SyncStatusBadge } from "@/components/offline/SyncStatusBadge";
import { StaleDataIndicator } from "@/components/offline/StaleDataIndicator";
import { getRoleFromPath } from "@/lib/navigation";
import { useAuth } from "@/context/AuthProvider";
import { getPrimaryRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { t } = useLang();
  const pathname = usePathname();
  const { user } = useAuth();
  const primaryRole = user ? getPrimaryRole(user.roles) : null;
  const role = getRoleFromPath(pathname, primaryRole);
  const isDriver = role === "FLEET_DRIVER";
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const expanded = window.localStorage.getItem("fleetman-sidebar-expanded");
    if (expanded === "true") setCollapsed(false);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("fleetman-sidebar-expanded", next ? "false" : "true");
      }
      return next;
    });
  }, []);

  if (isDriver) {
    return (
      <div className="min-h-screen bg-fleet-cream pb-20">
        <BootstrapProgress />
        <OfflineBanner />
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-card px-4 py-3 shadow-sm">
          <button
            type="button"
            className="rounded-xl p-2 hover:bg-muted"
            onClick={() => setSidebarOpen(true)}
            aria-label={t("Menu")}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link href="/dashboard/driver" className="flex items-center gap-2">
            <Image
              src="/assets/logo-fleetMan.svg"
              alt="FleetMan"
              width={32}
              height={32}
              className="h-8 w-8"
            />
            <span className="font-display font-semibold text-primary">FleetMan</span>
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSelect className="px-1" />
            <StaleDataIndicator className="hidden min-[380px]:inline-flex" />
            <SyncStatusBadge />
            <Link
              href="/dashboard/driver/notifications"
              className="relative rounded-xl p-2 hover:bg-muted"
              aria-label={t("Notifications")}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </header>
        <main className="px-4 py-4">{children}</main>
        <DriverBottomNav />
        {sidebarOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/40"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 z-50 shadow-2xl">
              <DashboardSidebar
                role={role}
                collapsed={false}
                onNavigate={() => setSidebarOpen(false)}
              />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-fleet-cream">
      <div className="hidden shrink-0 lg:block">
        <DashboardSidebar
          role={role}
          collapsed={collapsed}
          onToggle={toggleCollapsed}
        />
      </div>
      {sidebarOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 z-50 shadow-2xl lg:hidden">
            <DashboardSidebar
              role={role}
              collapsed={false}
              onNavigate={() => setSidebarOpen(false)}
            />
          </div>
        </>
      )}
      <div className="flex min-w-0 flex-1 flex-col bg-fleet-cream">
        <BootstrapProgress />
        <OfflineBanner />
        <DashboardHeader onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

function DriverBottomNav() {
  const { t } = useLang();
  const pathname = usePathname();
  const items = [
    { href: "/dashboard/driver", label: t("Accueil"), icon: Home },
    { href: "/dashboard/driver/trips", label: t("Trajets"), icon: Route },
    { href: "/dashboard/driver/vehicle", label: t("Véhicule"), icon: Car },
    { href: "/dashboard/driver/declarations", label: t("Déclarer"), icon: ClipboardList },
    { href: "/dashboard/driver/profile", label: t("Profil"), icon: UserRound },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-border/60 bg-card px-2 py-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-xs",
              active ? "font-semibold text-primary" : "text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                active ? "bg-primary/15" : "bg-transparent"
              )}
            >
              <item.icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
