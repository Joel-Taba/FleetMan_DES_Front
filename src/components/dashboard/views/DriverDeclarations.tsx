"use client";

import { useApiQuery } from "@/hooks/use-api-query";
import { fetchMyIncidents } from "@/lib/api/manager";
import Link from "next/link";
import { AlertTriangle, Fuel, Wrench } from "lucide-react";
import { useDriverRecentDeclarations } from "@/lib/offline/hooks/useDriverRecentDeclarations";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

const actions = [
  { href: "/dashboard/driver/declarations/incident", label: "Signaler un Incident", icon: AlertTriangle, color: "bg-destructive/10 text-destructive" },
  { href: "/dashboard/driver/declarations/fuel", label: "Déclarer un Plein", icon: Fuel, color: "bg-primary/10 text-primary" },
  { href: "/dashboard/driver/declarations/maintenance", label: "Signaler Maintenance", icon: Wrench, color: "bg-warning/10 text-warning" },
];

const statusClass: Record<string, string> = {
  APPROVED: "text-success",
  RESOLVED: "text-success",
  ENREGISTRÉ: "text-primary",
  PENDING: "text-warning",
  OPEN: "text-warning",
  IN_PROGRESS: "text-warning",
};

export function DriverDeclarations() {
  const { t } = useLang();
  const { items, loading, offlineReady } = useDriverRecentDeclarations();
  const { data: myIncidents } = useApiQuery(fetchMyIncidents, []);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-xl font-bold">{t("Déclarations terrain")}</h1>
      <div className="grid gap-4">
        {actions.map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className="flex min-h-[100px] flex-col items-center justify-center gap-2 rounded-2xl border bg-card p-6 shadow-card transition active:scale-[0.98]"
          >
            <div className={`rounded-full p-4 ${a.color}`}>
              <a.icon className="h-8 w-8" />
            </div>
            <span className="text-center font-semibold">{t(a.label)}</span>
          </Link>
        ))}
      </div>
      {(myIncidents ?? []).length > 0 && (
        <div>
          <h2 className="mb-3 font-semibold">{t("Mes incidents")}</h2>
          <ul className="space-y-2 text-sm">
            {(myIncidents ?? []).map((inc) => (
              <li key={inc.id}>
                <Link href={`/dashboard/driver/incidents/${inc.id}`} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-3 hover:border-primary/40">
                  <span className="min-w-0">
                    <span className="font-medium">{codeLabel(inc.type)}</span>
                    <span className="block truncate text-xs text-muted-foreground">{inc.vehicleRegistration} · {inc.incidentDateTime?.slice(0, 10)}</span>
                  </span>
                  <span className="shrink-0 text-xs">{codeLabel(inc.status)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h2 className="mb-3 font-semibold">{t("Mes déclarations récentes")}</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">{t("Chargement…")}</p>
        ) : items.length === 0 ? (
          <p className="rounded-lg border p-4 text-sm text-muted-foreground">
            {offlineReady
              ? t("Aucune déclaration enregistrée localement.")
              : t("Les déclarations apparaîtront ici après enregistrement ou synchronisation.")}
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {items.map((item) => (
              <li key={`${item.kind}-${item.id}`} className="flex justify-between rounded-lg border p-3">
                <span>{item.label}</span>
                <span className={statusClass[item.status] ?? "text-muted-foreground"}>
                  {codeLabel(item.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
