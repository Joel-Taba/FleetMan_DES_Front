"use client";

import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  FileText,
  Fuel,
  Info,
  Route,
  Truck,
  Wallet,
  Wrench,
} from "lucide-react";
import { DataGate } from "../DataGate";
import { useDriverActiveTrip } from "@/lib/offline/hooks/useDriverResources";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { cn } from "@/lib/utils";
import {
  GlassButton,
  GlassCard,
  GlassListItem,
  IconTile,
  ScreenTitle,
  SectionTitle,
  glassCardClass,
  type GlassTone,
} from "@/components/driver/glass";
import { useLang } from "@/lib/i18n";
import { humanizeCodesInText } from "@/lib/labels";
import { useNotificationCenter } from "@/lib/notifications/hooks";
import { notificationHref } from "@/lib/notifications/links";
import type { AppNotification } from "@/lib/notifications/api";

function iconFor(n: AppNotification): { icon: typeof Info; tone: GlassTone } {
  const e = (n.event ?? "").toUpperCase();
  if (e.startsWith("INCIDENT")) return { icon: AlertTriangle, tone: "danger" };
  if (e.startsWith("FUEL")) return { icon: Fuel, tone: "info" };
  if (e.startsWith("MAINTENANCE")) return { icon: Wrench, tone: "warning" };
  if (e.startsWith("EXPENSE")) return { icon: Wallet, tone: e.endsWith("REJECTED") ? "danger" : "success" };
  if (e.startsWith("TRIP") || e.startsWith("STOP") || e.startsWith("SUBMISSION")) return { icon: Route, tone: "success" };
  if (e.startsWith("SHIFT") || e.startsWith("SCHEDULE") || e.startsWith("ASSIGNMENT") || e.startsWith("ABSENCE")) {
    return { icon: CalendarClock, tone: "info" };
  }
  if (e.startsWith("DOCUMENT")) return { icon: FileText, tone: "warning" };
  if (e.startsWith("VEHICLE")) return { icon: Truck, tone: "info" };
  return { icon: Info, tone: n.level === "WARNING" ? "warning" : "neutral" };
}

/** Notifications du chauffeur : un clic marque lu et ouvre l'écran concerné. */
export function DriverNotifications() {
  const { t } = useLang();
  const router = useRouter();
  const center = useNotificationCenter();
  const { data: activeTrip } = useDriverActiveTrip();

  function open(n: AppNotification) {
    if (!n.read) void center.markRead(n.id);
    const href = notificationHref(n, "driver");
    if (href) router.push(href);
  }

  return (
    <div className="space-y-6">
      <ScreenTitle
        title={t("Notifications")}
        subtitle={center.unread > 0 ? `${center.unread} ${t("non lue(s)")}` : t("Tout est à jour")}
        backHref="/dashboard/driver"
      />

      {activeTrip ? (
        <section>
          <SectionTitle title={t("Aujourd'hui")} />
          <GlassListItem
            href="/dashboard/driver/trips/active"
            highlight
            leading={<IconTile icon={Route} tone="success" />}
            title={t("Trajet en cours")}
            subtitle={`${activeTrip.tripCode} · ${activeTrip.departureLocation ?? t("Départ enregistré")}`}
          />
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <SectionTitle title={t("Notifications")} className="mb-0" />
          {center.unread > 0 ? (
            <button
              type="button"
              onClick={() => void center.markAllRead()}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/15"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t("Tout marquer comme lu")}
            </button>
          ) : null}
        </div>
        <DataGate loading={center.loading} error={center.error}>
          {center.items.length === 0 ? (
            <GlassCard className="px-5 py-4 text-sm text-white/60">
              {t("Vos notifications d'affectation et de trajet s'afficheront ici.")}
            </GlassCard>
          ) : (
            <ul className="space-y-3">
              {center.items.map((n) => {
                const cfg = iconFor(n);
                const href = notificationHref(n, "driver");
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => open(n)}
                      className={cn(
                        glassCardClass,
                        "block w-full rounded-[20px] p-3 pr-4 text-left transition hover:bg-white/[0.1] active:scale-[0.99]",
                        !n.read && "border-[#8CCBF5]/45 bg-[#2696E4]/[0.14]"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <IconTile icon={cfg.icon} tone={cfg.tone} className="self-start" />
                        <div className="min-w-0 flex-1">
                          <p className={cn("text-[15px] text-[#F5F9FC]", n.read ? "font-medium" : "font-semibold")}>
                            {humanizeCodesInText(n.title)}
                          </p>
                          <p className="mt-0.5 text-sm text-white/70">{humanizeCodesInText(n.message)}</p>
                          <p className={cn("mt-1.5 text-xs", n.read ? "text-white/45" : "text-[#8CCBF5]")}>
                            {n.createdAt ? formatDateTime(n.createdAt) : ""}
                          </p>
                        </div>
                        {!n.read ? (
                          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#5BB4F0] shadow-[0_0_10px_rgba(91,180,240,0.9)]" />
                        ) : null}
                        {href ? <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-white/40" aria-hidden="true" /> : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DataGate>
      </section>

      <GlassButton href="/dashboard/driver" variant="ghost" className="w-full">
        {t("Retour à l'accueil")}
      </GlassButton>
    </div>
  );
}
