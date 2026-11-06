"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  CreditCard,
  FileText,
  Fuel,
  MapPin,
  Route,
  Wallet,
  Wrench,
} from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchAlertEvents, markAlertAsRead, markAllAlertsAsRead } from "@/lib/api/manager";
import { formatRelativeTime } from "@/lib/api/mappers/manager";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { humanizeCodesInText } from "@/lib/labels";
import { useNotificationCenter, signalNotificationsChanged } from "@/lib/notifications/hooks";
import { notificationHref, type NotificationViewer } from "@/lib/notifications/links";
import type { AppNotification } from "@/lib/notifications/api";

type IconCfg = { icon: typeof Wrench; color: string };

const ALERT_ICONS: Record<string, IconCfg> = {
  MAINTENANCE: { icon: Wrench, color: "bg-primary/15 text-primary" },
  MAINTENANCE_DECLARED: { icon: Wrench, color: "bg-primary/15 text-primary" },
  MAINTENANCE_ALERT_DUE: { icon: Wrench, color: "bg-primary/15 text-primary" },
  INCIDENT: { icon: AlertTriangle, color: "bg-destructive/15 text-destructive" },
  INCIDENT_REPORTED: { icon: AlertTriangle, color: "bg-destructive/15 text-destructive" },
  GEOFENCE: { icon: MapPin, color: "bg-success/15 text-success" },
  DOCUMENT: { icon: FileText, color: "bg-warning/15 text-warning" },
  DOCUMENT_EXPIRY: { icon: FileText, color: "bg-warning/15 text-warning" },
  KPI: { icon: BarChart3, color: "bg-violet-500/15 text-violet-600" },
};

/** Icône d'une notification in-app selon la famille de son événement. */
function eventIcon(n: AppNotification): IconCfg {
  const e = (n.event ?? "").toUpperCase();
  if (e.startsWith("INCIDENT")) return { icon: AlertTriangle, color: "bg-destructive/15 text-destructive" };
  if (e.startsWith("FUEL")) return { icon: Fuel, color: "bg-sky-500/15 text-sky-600" };
  if (e.startsWith("MAINTENANCE")) return { icon: Wrench, color: "bg-primary/15 text-primary" };
  if (e.startsWith("EXPENSE") || e.startsWith("BUDGET")) return { icon: Wallet, color: "bg-emerald-500/15 text-emerald-600" };
  if (e.startsWith("TRIP") || e.startsWith("STOP") || e.startsWith("SUBMISSION")) return { icon: Route, color: "bg-success/15 text-success" };
  if (e.startsWith("SHIFT") || e.startsWith("SCHEDULE") || e.startsWith("ASSIGNMENT") || e.startsWith("ABSENCE")) {
    return { icon: CalendarClock, color: "bg-indigo-500/15 text-indigo-600" };
  }
  if (e.startsWith("DOCUMENT")) return { icon: FileText, color: "bg-warning/15 text-warning" };
  if (e.startsWith("SUBSCRIPTION")) return { icon: CreditCard, color: "bg-violet-500/15 text-violet-600" };
  if (n.level === "WARNING") return { icon: AlertTriangle, color: "bg-warning/15 text-warning" };
  return { icon: Bell, color: "bg-muted text-muted-foreground" };
}

const chips = ["Toutes", "Non lues"] as const;

/**
 * Centre de notifications du gestionnaire (activité de la flotte + alertes) et de l'administrateur.
 * Un clic marque la notification lue et ouvre l'écran concerné.
 */
export function NotificationsFeed({ viewer = "manager" }: { viewer?: Exclude<NotificationViewer, "driver"> }) {
  const { t } = useLang();
  const router = useRouter();
  const isManager = viewer === "manager";
  const [tab, setTab] = useState<"activity" | "alerts">("activity");
  const [filter, setFilter] = useState<(typeof chips)[number]>("Toutes");
  const center = useNotificationCenter();
  const alerts = useApiQuery(() => (isManager ? fetchAlertEvents() : Promise.resolve([])), [isManager]);

  const activity = useMemo(
    () => (filter === "Non lues" ? center.items.filter((n) => !n.read) : center.items),
    [filter, center.items]
  );
  const alertItems = useMemo(() => {
    const list = alerts.data ?? [];
    return filter === "Non lues" ? list.filter((n) => n.unread) : list;
  }, [filter, alerts.data]);
  const alertUnread = (alerts.data ?? []).filter((a) => a.unread).length;

  async function open(n: AppNotification) {
    const href = notificationHref(n, viewer);
    if (!n.read) void center.markRead(n.id);
    if (href) router.push(href);
  }

  async function markAll() {
    if (tab === "activity") {
      await center.markAllRead();
    } else {
      await markAllAlertsAsRead();
      signalNotificationsChanged();
      alerts.refetch();
    }
  }

  const unreadInTab = tab === "activity" ? center.unread : alertUnread;

  return (
    <div>
      <PageHeader
        title={t("Notifications")}
        description={isManager ? t("Fil d'actualité de votre flotte.") : t("Activité de votre entreprise.")}
      >
        {unreadInTab > 0 && (
          <Button size="sm" variant="secondary" onClick={() => void markAll()}>
            <CheckCheck className="h-4 w-4" /> {t("Tout marquer comme lu")}
          </Button>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {isManager && (
          <div className="mr-2 flex gap-1 rounded-full bg-muted p-1">
            {(
              [
                ["activity", t("Activité"), center.unread],
                ["alerts", t("Alertes"), alertUnread],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition",
                  tab === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
                {count > 0 && (
                  <span className="rounded-full bg-destructive px-1.5 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span>
                )}
              </button>
            ))}
          </div>
        )}
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilter(c)}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-medium transition",
              filter === c ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:bg-muted/80"
            )}
          >
            {t(c)}
          </button>
        ))}
      </div>

      {tab === "activity" ? (
        <DataGate
          loading={center.loading}
          error={center.error}
          empty={activity.length === 0}
          emptyMessage={filter === "Non lues" ? t("Aucune notification non lue.") : t("Aucune notification pour le moment.")}
        >
          <ul className="space-y-2">
            {activity.map((n) => {
              const cfg = eventIcon(n);
              const Icon = cfg.icon;
              const href = notificationHref(n, viewer);
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void open(n)}
                    className={cn(
                      "flex w-full items-start gap-4 rounded-xl border p-4 text-left transition hover:shadow-card",
                      n.read ? "bg-card" : "border-primary/30 bg-primary/[0.04]"
                    )}
                  >
                    <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", cfg.color)}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn(n.read ? "font-medium" : "font-semibold")}>{humanizeCodesInText(n.title)}</p>
                      <p className="text-sm text-muted-foreground">{humanizeCodesInText(n.message)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatRelativeTime(n.createdAt ?? "")}</p>
                    </div>
                    {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label={t("Non lue")} />}
                    {href && <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        </DataGate>
      ) : (
        <DataGate loading={alerts.loading} error={alerts.error} empty={alertItems.length === 0}>
          <ul className="space-y-2">
            {alertItems.map((n) => {
              const cfg = ALERT_ICONS[(n.triggerType ?? "").toUpperCase()] ?? ALERT_ICONS.DOCUMENT;
              const Icon = cfg.icon;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (n.unread) {
                        void markAlertAsRead(n.id).then(() => {
                          signalNotificationsChanged();
                          alerts.refetch();
                        });
                      }
                    }}
                    className={cn(
                      "flex w-full items-start gap-4 rounded-xl border p-4 text-left transition hover:shadow-card",
                      n.unread ? "border-primary/30 bg-primary/[0.04]" : "bg-card"
                    )}
                  >
                    <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", cfg.color)}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn(n.unread ? "font-semibold" : "font-medium")}>{humanizeCodesInText(n.title)}</p>
                      <p className="text-sm text-muted-foreground">{humanizeCodesInText(n.message)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatRelativeTime(n.sentAt)}</p>
                    </div>
                    {n.unread && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label={t("Non lue")} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </DataGate>
      )}
    </div>
  );
}
