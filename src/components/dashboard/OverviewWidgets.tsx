"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  FileClock,
  FileWarning,
  FileX,
  PackageCheck,
  ReceiptText,
  Route,
  Siren,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ProgressMeter, type AttentionItem, type Tone } from "./DashboardKit";
import { formatRelativeTime } from "@/lib/api/mappers/manager";
import type { CompanyOverview, OverviewActivity, OverviewFleet } from "@/lib/api/organization";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function formatAmount(value: number) {
  return `${Math.round(value).toLocaleString(appLocale())} XAF`;
}

/** Parc utilisable (sans les véhicules retirés), toutes flottes confondues. */
export function parkTotals(fleets: OverviewFleet[]) {
  return fleets.reduce(
    (acc, f) => ({
      vehicles: acc.vehicles + f.vehicles,
      available: acc.available + f.available,
      onTrip: acc.onTrip + f.onTrip,
      inMaintenance: acc.inMaintenance + f.inMaintenance,
      immobilized: acc.immobilized + f.immobilized,
    }),
    { vehicles: 0, available: 0, onTrip: 0, inMaintenance: 0, immobilized: 0 }
  );
}

/** Répartition du parc par état : barre segmentée, légende chiffrée toujours visible. */
export function ParkStatus({ fleets }: { fleets: OverviewFleet[] }) {
  const { t } = useLang();
  const totals = parkTotals(fleets);
  const segments = [
    { key: "available", label: t("Disponibles"), value: totals.available, color: "bg-emerald-500" },
    { key: "onTrip", label: t("En mission"), value: totals.onTrip, color: "bg-primary" },
    { key: "maintenance", label: t("En maintenance"), value: totals.inMaintenance, color: "bg-warning" },
    { key: "immobilized", label: t("Immobilisés"), value: totals.immobilized, color: "bg-destructive" },
  ];
  if (totals.vehicles === 0) {
    return <p className="text-sm text-muted-foreground">{t("Aucun véhicule dans le parc.")}</p>;
  }
  return (
    <div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(", ")}>
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div key={s.key} className={s.color} style={{ width: `${(s.value / totals.vehicles) * 100}%` }} title={`${s.label} : ${s.value}`} />
          ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {segments.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", s.color)} aria-hidden="true" />
            <div className="min-w-0">
              <dd className="font-display text-lg font-bold leading-none tabular-nums">{s.value}</dd>
              <dt className="truncate text-xs text-muted-foreground">{s.label}</dt>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function budgetTone(consumed: number, budget: number): Tone {
  if (consumed > budget) return "destructive";
  if (consumed >= budget * 0.8) return "warning";
  return "success";
}

/** Tableau des flottes : disponibilité, équipes, opérations et consommation du mois. */
export function FleetsTable({
  fleets,
  fleetHref,
  showManager = false,
}: {
  fleets: OverviewFleet[];
  fleetHref: (fleet: OverviewFleet) => string;
  showManager?: boolean;
}) {
  const { t } = useLang();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-y border-border/60 bg-muted/30 text-left text-xs text-muted-foreground">
            <th className="px-5 py-2.5 font-medium">{t("Flotte")}</th>
            {showManager && <th className="px-3 py-2.5 font-medium">{t("Gestionnaire")}</th>}
            <th className="px-3 py-2.5 font-medium">{t("Véhicules disponibles")}</th>
            <th className="px-3 py-2.5 font-medium">{t("Chauffeurs dispo.")}</th>
            <th className="px-3 py-2.5 font-medium">{t("Trajets en cours")}</th>
            <th className="px-3 py-2.5 font-medium">{t("Incidents")}</th>
            <th className="w-[200px] px-5 py-2.5 font-medium">{t("Budget du mois")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {fleets.map((f) => (
            <tr key={f.id} className="transition-colors hover:bg-muted/30">
              <td className="px-5 py-3">
                <Link href={fleetHref(f)} className="font-medium hover:text-primary hover:underline">
                  {f.name}
                </Link>
                {f.siteName && <p className="text-xs text-muted-foreground">{f.siteName}</p>}
              </td>
              {showManager && (
                <td className="px-3 py-3">
                  <span>{f.managerName ?? "-"}</span>
                  {f.managerStatus && f.managerStatus !== "ACTIVE" && (
                    <Badge variant="warning" className="ml-2">{codeLabel(f.managerStatus)}</Badge>
                  )}
                </td>
              )}
              <td className="px-3 py-3 tabular-nums">
                {f.available} / {f.vehicles}
              </td>
              <td className="px-3 py-3 tabular-nums">
                {f.driversAvailable} / {f.drivers}
              </td>
              <td className="px-3 py-3 tabular-nums">{f.activeTrips}</td>
              <td className="px-3 py-3 tabular-nums">
                {f.openIncidents > 0 ? <Badge variant="warning">{f.openIncidents}</Badge> : <span className="text-muted-foreground">0</span>}
              </td>
              <td className="px-5 py-3">
                {f.budget ? (
                  <ProgressMeter
                    value={f.consumed}
                    max={f.budget}
                    display={`${Math.round((f.consumed / f.budget) * 100)} %`}
                    label={formatAmount(f.consumed)}
                    tone={budgetTone(f.consumed, f.budget)}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">{t("Sans enveloppe")}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ACTIVITY_ICON: Record<OverviewActivity["kind"], LucideIcon> = {
  INCIDENT: AlertTriangle,
  TRIP: Route,
  EXPENSE: ReceiptText,
  DOCUMENT: FileClock,
};

const ACTIVITY_DOMAIN: Record<OverviewActivity["kind"], string | undefined> = {
  INCIDENT: "incidentStatus",
  TRIP: "tripStatus",
  EXPENSE: undefined,
  DOCUMENT: "reviewStatus",
};

function activityTitle(a: OverviewActivity) {
  const detail = a.kind === "TRIP" ? a.detail : codeLabel(a.detail);
  const prefix = a.kind === "TRIP" ? a.subject : detail;
  const suffix = a.kind === "TRIP" ? detail : a.subject;
  return [prefix, suffix].filter(Boolean).join(a.kind === "TRIP" ? " → " : " · ");
}

/** Dernières opérations du périmètre : texte composé de codes traduits, jamais de texte serveur. */
export function ActivityFeed({ items }: { items: OverviewActivity[] }) {
  const { t } = useLang();
  if (items.length === 0) {
    return <p className="px-5 py-6 text-sm text-muted-foreground">{t("Aucune activité récente.")}</p>;
  }
  return (
    <ul className="max-h-[420px] divide-y divide-border/60 overflow-y-auto">
      {items.map((a) => {
        const Icon = ACTIVITY_ICON[a.kind];
        return (
          <li key={`${a.kind}-${a.id}`} className="flex items-start gap-3 px-5 py-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{activityTitle(a)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[codeLabel(a.status, ACTIVITY_DOMAIN[a.kind]), a.amount != null ? formatAmount(a.amount) : null, formatRelativeTime(a.at)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Points à traiter, du plus urgent au moins urgent ; seuls les compteurs non nuls apparaissent. */
export function buildAttention(
  overview: CompanyOverview,
  t: (s: string) => string,
  links: { incidents?: string; trips?: string; budget: string; documents: string; vehicles?: string }
): AttentionItem[] {
  const { operations: ops, documents: docs, fleets, expensesToApprove } = overview;
  const totals = parkTotals(fleets);
  const overBudget = fleets.filter((f) => f.budget && f.consumed > f.budget).length;
  const items: AttentionItem[] = [
    { key: "critical", label: t("Incidents graves en cours"), count: ops.criticalIncidents, icon: Siren, tone: "destructive", href: links.incidents },
    { key: "overdue", label: t("Trajets en retard de retour"), count: ops.overdueTrips, icon: Clock, tone: "destructive", href: links.trips },
    { key: "over", label: t("Flottes en dépassement de budget"), count: overBudget, icon: ReceiptText, tone: "destructive", href: links.budget },
    { key: "expired", label: t("Documents expirés"), count: docs.expiredDocuments, icon: FileX, tone: "destructive", href: links.documents },
    { key: "immobilized", label: t("Véhicules immobilisés"), count: totals.immobilized, icon: Wrench, tone: "warning", href: links.vehicles },
    {
      key: "expenses",
      label: t("Dépenses à valider"),
      detail: expensesToApprove.count > 0 ? formatAmount(expensesToApprove.amount) : undefined,
      count: expensesToApprove.count,
      icon: ReceiptText,
      tone: "warning",
      href: links.budget,
    },
    { key: "review", label: t("Documents à contrôler"), count: docs.pendingDocuments, icon: FileClock, tone: "warning", href: links.documents },
    { key: "load", label: t("Changements de chargement à valider"), count: ops.pendingLoadChanges, icon: PackageCheck, tone: "warning", href: links.trips },
    { key: "open", label: t("Incidents ouverts"), count: ops.openIncidents - ops.criticalIncidents, icon: AlertTriangle, tone: "warning", href: links.incidents },
    { key: "missing", label: t("Documents manquants"), count: docs.missingDocuments, icon: FileWarning, tone: "warning", href: links.documents },
    { key: "expiring", label: t("Documents expirant sous 30 jours"), count: docs.expiringSoonDocuments, icon: FileClock, tone: "muted", href: links.documents },
  ];
  return items.filter((i) => (i.count ?? 0) > 0);
}
