"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { DashboardSidebar } from "./DashboardSidebar";
import { NavigationProgress } from "./NavigationProgress";
import { Suspense } from "react";
import { DashboardHeader } from "./DashboardHeader";
import { OfflineBanner } from "@/components/offline/OfflineBanner";
import { BootstrapProgress } from "@/components/offline/BootstrapProgress";
import { GlassBackdrop, GlassBottomNav, GlassHeader } from "@/components/driver/shell";
import { getRoleFromPath } from "@/lib/navigation";
import { useAuth } from "@/context/AuthProvider";
import { getPrimaryRole } from "@/lib/auth/session";

export function DashboardShell({ children }: { children: React.ReactNode }) {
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
      <>
        <div className="driver-glass relative isolate min-h-screen font-sans">
          <GlassBackdrop />
          <Suspense fallback={null}>
            <NavigationProgress />
          </Suspense>
          <BootstrapProgress />
          <OfflineBanner />
          <GlassHeader onMenuClick={() => setSidebarOpen(true)} />
          <main className="mx-auto w-full max-w-xl px-4 pb-32 pt-5">{children}</main>
          <GlassBottomNav />
        </div>
        {sidebarOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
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
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-fleet-cream">
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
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
