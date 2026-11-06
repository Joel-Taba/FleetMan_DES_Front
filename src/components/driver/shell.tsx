"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Car, ClipboardList, Home, Menu, Route, UserRound } from "lucide-react";
import { LanguageSelect } from "@/components/LanguageSelect";
import { SyncStatusBadge } from "@/components/offline/SyncStatusBadge";
import { StaleDataIndicator } from "@/components/offline/StaleDataIndicator";
import { useUnreadNotificationCount } from "@/lib/notifications/hooks";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GlassIconButton } from "./glass";

/** Fond de l'espace chauffeur : dégradé marine et halos bleus flous (décoratifs). */
export function GlassBackdrop() {
  return (
    <div aria-hidden="true" className="glass-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#1D6FAE_0%,#0F3552_38%,#0A2334_100%)]" />
      <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#2696E4]/45 blur-[110px]" />
      <div className="absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-[#5BB4F0]/20 blur-[120px]" />
      <div className="absolute -bottom-24 left-1/4 h-80 w-80 rounded-full bg-[#1D6FAE]/35 blur-[120px]" />
      <div className="absolute inset-0 opacity-[0.06] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:22px_22px]" />
    </div>
  );
}

/** Notifications in-app non lues du chauffeur (serveur), rafraîchies périodiquement et au retour sur l'onglet. */
function useDriverUnreadCount() {
  return useUnreadNotificationCount();
}

export function GlassHeader({ onMenuClick }: { onMenuClick: () => void }) {
  const { t } = useLang();
  const unread = useDriverUnreadCount();
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A2334]/35 backdrop-blur-2xl">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-2 px-4 py-3">
        <GlassIconButton icon={Menu} label={t("Menu")} onClick={onMenuClick} />
        <Link href="/dashboard/driver" className="flex min-w-0 items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/10">
            <Image src="/assets/logo-fleetMan.svg" alt="FleetMan" width={40} height={40} className="h-10 w-10 scale-[1.6] brightness-0 invert" />
          </span>
          <span className="hidden font-display text-lg font-semibold tracking-tight text-white min-[370px]:inline">FleetMan</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSelect className="h-11 rounded-full border border-white/15 bg-white/10 px-3 text-white/80 backdrop-blur-xl hover:bg-white/15" />
          <GlassIconButton icon={Bell} label={t("Notifications")} href="/dashboard/driver/notifications" badge={unread} />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-end gap-2 px-4 pb-2 empty:hidden">
        <StaleDataIndicator />
        <SyncStatusBadge />
      </div>
    </header>
  );
}

export function GlassBottomNav() {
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
    <nav
      aria-label={t("Navigation principale")}
      className="fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-md items-center justify-between rounded-[28px] border border-white/15 bg-[#0A2334]/55 px-2 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_20px_40px_-12px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      {items.map((item) => {
        const active =
          pathname === item.href || (item.href !== "/dashboard/driver" && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className="flex min-w-0 flex-1 flex-col items-center gap-1 py-0.5"
          >
            <span
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full transition-all",
                active
                  ? "bg-gradient-to-b from-[#A9DBFB] to-[#5BB4F0] text-[#0A2334] shadow-[0_6px_18px_-6px_rgba(91,180,240,0.9)]"
                  : "text-white/60"
              )}
            >
              <item.icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
            </span>
            <span className={cn("max-w-full truncate text-[10px] leading-none", active ? "font-semibold text-white" : "text-white/55")}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
