"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, HelpCircle, Home, ChevronRight } from "lucide-react";
import { getRoleFromPath, getPageTitle, getNotificationsHref, getRoleLabel } from "@/lib/navigation";
import { useLang } from "@/lib/i18n";
import { LanguageSelect } from "@/components/LanguageSelect";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/context/AuthProvider";
import { getPrimaryRole } from "@/lib/auth/session";
import { Tooltip } from "@/components/ui/tooltip";
import { SyncStatusBadge } from "@/components/offline/SyncStatusBadge";
import { StaleDataIndicator } from "@/components/offline/StaleDataIndicator";
import { FleetScopeSwitcher } from "@/components/dashboard/FleetScopeSwitcher";
import { CompanySwitcher } from "@/components/dashboard/CompanySwitcher";
import { AppLauncher } from "@/components/dashboard/AppLauncher";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { countUnreadAlerts } from "@/lib/api/manager";
import { useUnreadNotificationCount } from "@/lib/notifications/hooks";
import { SecureImage } from "@/components/ui/secure-image";

type DashboardHeaderProps = {
  onMenuClick?: () => void;
};

const profileHrefByRole: Record<string, string> = {
  FLEET_SUPER_ADMIN: "/dashboard/super-admin/settings",
  FLEET_ADMIN: "/dashboard/admin/settings",
  FLEET_MANAGER: "/dashboard/manager/settings",
  FLEET_DRIVER: "/dashboard/driver/profile",
};

const homeHrefByRole: Record<string, string> = {
  FLEET_SUPER_ADMIN: "/dashboard/super-admin",
  FLEET_ADMIN: "/dashboard/admin",
  FLEET_MANAGER: "/dashboard/manager",
  FLEET_DRIVER: "/dashboard/driver",
};

const iconButton =
  "relative flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-white hover:text-foreground hover:shadow-sm dark:hover:bg-card";

export function DashboardHeader({ onMenuClick }: DashboardHeaderProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const primaryRole = user ? getPrimaryRole(user.roles) : null;
  const role = getRoleFromPath(pathname, primaryRole);
  const { t } = useLang();
  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || "FM"
    : "FM";
  const fullName = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username : "";
  const title = t(getPageTitle(pathname));
  const profileHref = profileHrefByRole[role] ?? "/dashboard";
  const homeHref = homeHrefByRole[role] ?? "/dashboard";
  const roleLabel = role ? t(getRoleLabel(role)) : "";
  const notificationsHref = getNotificationsHref(pathname ?? "");
  const showNotifications = role === "FLEET_MANAGER" || role === "FLEET_DRIVER" || role === "FLEET_ADMIN";
  const isManager = role === "FLEET_MANAGER";
  // Badge : notifications in-app non lues (+ alertes de flotte pour le gestionnaire), rafraîchi
  // toutes les 45 s, au retour sur l'onglet et dès qu'une notification est lue.
  const unreadNotifications = useUnreadNotificationCount(showNotifications);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const loadAlerts = useCallback(() => {
    if (!isManager) return;
    countUnreadAlerts()
      .then((r) => setUnreadAlerts(r?.count ?? 0))
      .catch(() => undefined);
  }, [isManager]);
  useEffect(() => {
    if (!isManager) return;
    loadAlerts();
    const timer = window.setInterval(loadAlerts, 60_000);
    window.addEventListener("focus", loadAlerts);
    window.addEventListener("fm:notifications-changed", loadAlerts);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", loadAlerts);
      window.removeEventListener("fm:notifications-changed", loadAlerts);
    };
  }, [isManager, loadAlerts]);
  const unreadCount = unreadNotifications + (isManager ? unreadAlerts : 0);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-border/60 bg-fleet-cream/80 px-5 shadow-[0_1px_0_rgba(15,23,42,0.02),0_8px_24px_-18px_rgba(15,23,42,0.25)] backdrop-blur-md lg:px-8">
      <button
        type="button"
        className={cn(iconButton, "lg:hidden")}
        onClick={onMenuClick}
        aria-label={t("Menu")}
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="min-w-0">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-label={t("Fil d'Ariane")}>
          <Link href={homeHref} className="flex items-center gap-1 transition-colors hover:text-primary">
            <Home className="h-3.5 w-3.5" />
            {roleLabel && <span className="hidden sm:inline">{roleLabel}</span>}
          </Link>
          <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
          <span className="truncate">{title}</span>
        </nav>
        <h1 className="truncate font-display text-base font-bold leading-tight sm:text-lg">{title}</h1>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <StaleDataIndicator className="hidden md:inline-flex" />
        <SyncStatusBadge className="hidden sm:inline-flex" />
        {isManager && <FleetScopeSwitcher className="hidden md:inline-flex" />}

        <div className="flex items-center gap-0.5 rounded-2xl border border-border/60 bg-muted/40 p-1">
          <Tooltip label={t("Centre d'aide")} side="bottom">
            <Link href="/dashboard/aide" className={iconButton} aria-label={t("Aide")}>
              <HelpCircle className="h-[18px] w-[18px]" />
            </Link>
          </Tooltip>

          {showNotifications && (
            <Tooltip label={t("Notifications")} side="bottom">
              <Link href={notificationsHref} className={iconButton} aria-label={t("Notifications")}>
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white ring-2 ring-fleet-cream">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
            </Tooltip>
          )}

          <ThemeToggle buttonClassName={iconButton} />
          <CompanySwitcher buttonClassName={iconButton} />
          <AppLauncher buttonClassName={iconButton} />

          <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
          <LanguageSelect className="rounded-xl hover:bg-white hover:shadow-sm dark:hover:bg-card" />
        </div>

        <Tooltip label={t("Mon profil")} side="bottom">
          <Link
            href={profileHref}
            className="group flex items-center gap-2.5 rounded-2xl p-1 pr-1 transition-colors hover:bg-white hover:shadow-sm dark:hover:bg-card md:pr-3"
            aria-label={t("Mon profil")}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl",
                user?.photoUrl ? "ring-2 ring-primary/20" : "bg-gradient-to-br from-primary to-sky-400 text-sm font-semibold text-white"
              )}
            >
              {user?.photoUrl ? (
                <SecureImage
                  src={user.photoUrl}
                  alt={t("Photo de profil")}
                  width={36}
                  height={36}
                  className="h-full w-full object-cover"
                  fallback={
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary to-sky-400 text-sm font-semibold text-white">
                      {initials}
                    </span>
                  }
                />
              ) : (
                initials
              )}
            </span>
            <span className="hidden min-w-0 text-left leading-tight md:block">
              <span className="block max-w-[150px] truncate text-sm font-semibold">{fullName}</span>
              <span className="block max-w-[150px] truncate text-xs text-muted-foreground">{roleLabel}</span>
            </span>
          </Link>
        </Tooltip>
      </div>
    </header>
  );
}
