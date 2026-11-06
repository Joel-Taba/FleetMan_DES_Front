"use client";

import { useEffect, useMemo } from "react";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyIncidents } from "@/lib/api/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import {
  EXPENSE_STATUS_LABEL,
  MAINTENANCE_STATUS_LABEL,
  fetchMyFuelRecharges,
  fetchMyMaintenances,
} from "@/lib/operations/api";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ClipboardList, Fuel, ReceiptText, ShieldAlert, Wrench } from "lucide-react";
import {
  DRIVER_EXPENSE_LABEL,
  fetchMyDeclaredExpenses,
  type DriverExpenseType,
} from "@/app/(dashboard)/dashboard/driver/declarations/expense/driver-expenses";
import { useDriverRecentDeclarations } from "@/lib/offline/hooks/useDriverRecentDeclarations";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import {
  GlassBadge,
  GlassCard,
  GlassListItem,
  IconTile,
  PageIntro,
  SectionTitle,
  TONE_TILE,
  glassCardClass,
  type GlassTone,
} from "@/components/driver/glass";

const actions: { href: string; label: string; hint: string; icon: typeof Fuel; tone: GlassTone }[] = [
  { href: "/dashboard/driver/declarations/incident", label: "Signaler un Incident", hint: "Accident, panne, vol, infraction…", icon: AlertTriangle, tone: "danger" },
  { href: "/dashboard/driver/declarations/fuel", label: "Déclarer un Plein", hint: "Litres, montant, station", icon: Fuel, tone: "info" },
  { href: "/dashboard/driver/declarations/maintenance", label: "Signaler Maintenance", hint: "Un problème à faire réparer", icon: Wrench, tone: "warning" },
  {
    href: "/dashboard/driver/declarations/expense",
    label: "Déclarer une dépense (péage, amende)",
    hint: "Montant, justificatif, validation du gestionnaire",
    icon: ReceiptText,
    tone: "success",
  },
];

const KIND_ICON: Record<string, typeof Fuel> = { incident: AlertTriangle, fuel: Fuel, maintenance: Wrench, expense: ReceiptText };
const KIND_TONE: Record<string, GlassTone> = { incident: "danger", fuel: "info", maintenance: "warning", expense: "success" };

/** Déclaration du chauffeur telle que le serveur la connaît, avec la réponse du gestionnaire. */
type ServerDeclaration = {
  key: string;
  kind: "fuel" | "maintenance" | "expense";
  title: string;
  subtitle: string;
  status: string;
  statusLabel: string;
  tone: GlassTone;
  details: string[];
  at: string;
};

const MAINTENANCE_TONE: Record<string, GlassTone> = {
  REQUESTED: "warning",
  PLANNED: "info",
  IN_PROGRESS: "info",
  COMPLETED: "success",
  CANCELLED: "danger",
};

/** Teinte des statuts de déclaration (mêmes familles que l'ancien code couleur). */
const statusTone: Record<string, GlassTone> = {
  APPROVED: "success",
  RESOLVED: "success",
  CLOSED: "success",
  ENREGISTRÉ: "info",
  PENDING: "warning",
  OPEN: "warning",
  IN_PROGRESS: "warning",
  REPORTED: "warning",
  REJECTED: "danger",
};

export function DriverDeclarations() {
  const { t } = useLang();
  const { items, loading, offlineReady } = useDriverRecentDeclarations();
  const { data: myIncidents, refetch: refetchIncidents } = useApiQuery(fetchMyIncidents, []);
  const fuel = useApiQuery(fetchMyFuelRecharges, []);
  const maintenances = useApiQuery(fetchMyMaintenances, []);
  const expenses = useApiQuery(fetchMyDeclaredExpenses, []);
  const [featured, ...others] = actions;

  // Statuts à jour quand le chauffeur revient sur l'écran (décision du gestionnaire entre-temps).
  const refetchFuel = fuel.refetch;
  const refetchMaintenances = maintenances.refetch;
  const refetchExpenses = expenses.refetch;
  useEffect(() => {
    const refresh = () => {
      void refetchFuel();
      void refetchMaintenances();
      void refetchExpenses();
      void refetchIncidents();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("fm:notifications-changed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("fm:notifications-changed", refresh);
    };
  }, [refetchFuel, refetchMaintenances, refetchExpenses, refetchIncidents]);

  const serverItems = useMemo<ServerDeclaration[]>(() => {
    const out: ServerDeclaration[] = [];
    for (const f of fuel.data ?? []) {
      const status = f.expenseStatus ?? "APPROVED";
      const details: string[] = [];
      if (f.stationLabel || f.stationName) details.push(`${t("Station")} : ${f.stationLabel ?? codeLabel(f.stationName)}`);
      if (f.odometerKm != null) details.push(`${t("Kilométrage")} : ${Number(f.odometerKm).toLocaleString()} km`);
      if (status === "REJECTED" && f.expenseRejectionReason) details.push(`${t("Motif")} : ${f.expenseRejectionReason}`);
      if (status === "PENDING" && f.expenseApprovalLevel === "ADMIN") details.push(t("Validation par l'administrateur"));
      out.push({
        key: `fuel-${f.id}`,
        kind: "fuel",
        title: `${t("Plein")} · ${f.quantity} L · ${Number(f.price).toLocaleString()} XAF`,
        subtitle: `${f.vehicleRegistration ?? ""} · ${formatDateTime(f.rechargeDateTime)}`,
        status,
        statusLabel: t(EXPENSE_STATUS_LABEL[status] ?? status),
        tone: status === "APPROVED" ? "success" : status === "REJECTED" ? "danger" : "warning",
        details,
        at: f.rechargeDateTime ?? "",
      });
    }
    for (const m of maintenances.data ?? []) {
      const status = m.status ?? "COMPLETED";
      const details: string[] = [];
      if (m.maintenanceType) details.push(`${t("Type")} : ${codeLabel(m.maintenanceType)}${m.urgent ? ` · ${t("Urgent")}` : ""}`);
      if (m.plannedAt && (status === "PLANNED" || status === "IN_PROGRESS")) details.push(`${t("Prévue le")} ${formatDateTime(m.plannedAt)}`);
      if (m.garage) details.push(`${t("Garage")} : ${m.garage}`);
      if (status === "IN_PROGRESS") details.push(t("Véhicule à l'atelier : indisponible jusqu'à la fin de l'intervention."));
      if (status === "COMPLETED" && m.completedAt) details.push(`${t("Terminée le")} ${formatDateTime(m.completedAt)}`);
      if (status === "CANCELLED" && m.cancelReason) details.push(`${t("Motif")} : ${m.cancelReason}`);
      out.push({
        key: `maintenance-${m.id}`,
        kind: "maintenance",
        title: codeLabel(m.subject),
        subtitle: `${m.vehicleRegistration ?? ""} · ${formatDateTime(m.dateTime)}`,
        status,
        statusLabel: t(MAINTENANCE_STATUS_LABEL[status] ?? status),
        tone: MAINTENANCE_TONE[status] ?? "neutral",
        details,
        at: m.dateTime ?? "",
      });
    }
    // Dépenses déclarées (péage, amende, autre) : validation ou rejet motivé du gestionnaire.
    for (const e of expenses.data ?? []) {
      const details: string[] = [];
      if (e.description) details.push(e.description);
      if (e.status === "REJECTED" && e.rejectionReason) details.push(`${t("Motif")} : ${e.rejectionReason}`);
      if (e.status === "PENDING" && e.approvalLevel === "ADMIN") details.push(t("Validation par l'administrateur"));
      if (e.status === "PENDING" && !e.receiptUrl) details.push(t("Sans justificatif : la dépense ne pourra pas être validée."));
      out.push({
        key: `expense-${e.id}`,
        kind: "expense",
        title: `${t(DRIVER_EXPENSE_LABEL[e.expenseType as DriverExpenseType] ?? e.expenseType)} · ${Number(e.amount).toLocaleString()} XAF`,
        subtitle: `${e.vehicleRegistration ?? ""} · ${formatDateTime(e.expenseDate)}`,
        status: e.status,
        statusLabel: t(EXPENSE_STATUS_LABEL[e.status] ?? e.status),
        tone: e.status === "APPROVED" ? "success" : e.status === "REJECTED" ? "danger" : "warning",
        details,
        at: e.expenseDate ?? "",
      });
    }
    return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15);
  }, [fuel.data, maintenances.data, expenses.data, t]);
  const serverLoaded = fuel.data != null || maintenances.data != null || expenses.data != null;

  return (
    <div className="space-y-7">
      <PageIntro title={t("Déclarations terrain")} subtitle={t("Signalez ce qui se passe sur la route, en quelques secondes.")} />

      <div className="space-y-3">
        <Link
          href={featured.href}
          className={cn(glassCardClass, "flex items-center gap-4 overflow-hidden p-4 transition hover:bg-white/[0.1] active:scale-[0.99]")}
        >
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#F87171]/20 blur-3xl" />
          <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px]", TONE_TILE[featured.tone])}>
            <featured.icon className="h-8 w-8" aria-hidden="true" />
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="block font-display text-lg font-semibold text-[#F5F9FC]">{t(featured.label)}</span>
            <span className="block truncate text-sm text-white/60">{t(featured.hint)}</span>
          </span>
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#A9DBFB] to-[#5BB4F0] text-[#0A2334]">
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </Link>
        <div className="grid grid-cols-2 gap-3">
          {others.map((a, i) => (
            <Link
              key={a.label}
              href={a.href}
              className={cn(
                glassCardClass,
                "flex min-h-[150px] flex-col justify-between p-4 transition hover:bg-white/[0.1] active:scale-[0.98]",
                // Carte seule sur sa ligne : pleine largeur, disposition horizontale.
                i === others.length - 1 && others.length % 2 === 1 && "col-span-2 min-h-0 flex-row items-center justify-start gap-4"
              )}
            >
              <span className={cn("flex h-12 w-12 items-center justify-center rounded-2xl", TONE_TILE[a.tone])}>
                <a.icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-display text-[15px] font-semibold leading-snug text-[#F5F9FC]">{t(a.label)}</span>
                <span className="mt-0.5 block text-xs text-white/55">{t(a.hint)}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      {(myIncidents ?? []).length > 0 && (
        <section>
          <SectionTitle title={t("Mes incidents")} href="/dashboard/driver/incidents" linkLabel={t("Voir tout")} />
          <ul className="space-y-3">
            {(myIncidents ?? []).map((inc) => (
              <li key={inc.id}>
                <GlassListItem
                  href={`/dashboard/driver/incidents/${inc.id}`}
                  leading={<IconTile icon={ShieldAlert} tone="danger" />}
                  title={codeLabel(inc.type)}
                  subtitle={`${inc.vehicleRegistration ?? ""} · ${inc.incidentDateTime?.slice(0, 10) ?? ""}`}
                  trailing={<GlassBadge tone={statusTone[inc.status] ?? "neutral"}>{codeLabel(inc.status)}</GlassBadge>}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionTitle title={t("Mes déclarations récentes")} />
        {serverLoaded ? (
          serverItems.length === 0 ? (
            <GlassCard className="px-5 py-4 text-sm text-white/60">{t("Aucune déclaration de plein, de maintenance ou de dépense pour le moment.")}</GlassCard>
          ) : (
            <ul className="space-y-3">
              {serverItems.map((item) => (
                <li key={item.key}>
                  <GlassListItem
                    leading={<IconTile icon={KIND_ICON[item.kind] ?? ClipboardList} tone={KIND_TONE[item.kind] ?? "neutral"} />}
                    title={item.title}
                    subtitle={item.subtitle}
                    trailing={<GlassBadge tone={item.tone}>{item.statusLabel}</GlassBadge>}
                  >
                    {item.details.length > 0 ? (
                      <ul className="mt-2 space-y-0.5 pl-[60px] text-xs text-white/65">
                        {item.details.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </ul>
                    ) : null}
                  </GlassListItem>
                </li>
              ))}
            </ul>
          )
        ) : loading || fuel.loading || maintenances.loading || expenses.loading ? (
          <p className="text-sm text-white/60">{t("Chargement…")}</p>
        ) : items.length === 0 ? (
          <GlassCard className="px-5 py-4 text-sm text-white/60">
            {offlineReady
              ? t("Aucune déclaration enregistrée localement.")
              : t("Les déclarations apparaîtront ici après enregistrement ou synchronisation.")}
          </GlassCard>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <GlassListItem
                  leading={<IconTile icon={KIND_ICON[item.kind] ?? ClipboardList} tone={KIND_TONE[item.kind] ?? "neutral"} />}
                  title={item.label}
                  trailing={<GlassBadge tone={statusTone[item.status] ?? "neutral"}>{codeLabel(item.status)}</GlassBadge>}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
