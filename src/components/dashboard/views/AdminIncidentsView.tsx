"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Camera, ChevronRight, HelpCircle, Lock, Search } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { formatDateTimeShort } from "../BillingWidgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchCompanyIncidents } from "@/lib/api/manager";
import { fetchCompanyOverview, fetchOrganizationVehicles } from "@/lib/api/organization";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { INCIDENT_STATUS_LABEL, sortIncidents } from "@/lib/incidents";
import { cn } from "@/lib/utils";

const selectClass = "h-11 rounded-lg border border-input bg-background px-3 text-sm";

function statusVariant(status: string, critical: boolean): "muted" | "destructive" | "warning" | "default" {
  if (status === "RESOLVED" || status === "CLOSED" || status === "CANCELLED") return "muted";
  if (status === "REPORTED") return critical ? "destructive" : "warning";
  return "default";
}

/** Incidents de toutes les flottes, suivis par l'administrateur ; les gestionnaires instruisent les dossiers. */
export function AdminIncidentsView() {
  const { t } = useLang();
  const params = useSearchParams();
  const { data, loading, error } = useApiQuery(fetchCompanyIncidents, []);
  const { data: vehicles } = useApiQuery(fetchOrganizationVehicles, []);
  const { data: overview } = useApiQuery(fetchCompanyOverview, []);
  const [search, setSearch] = useState("");
  const [fleetId, setFleetId] = useState(params.get("fleet") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [openOnly, setOpenOnly] = useState(false);

  const fleetOfVehicle = useMemo(() => new Map((vehicles ?? []).map((v) => [v.id, v.fleetId])), [vehicles]);
  const fleets = useMemo(() => (overview?.fleets ?? []).map((f) => ({ id: f.id, name: f.name })), [overview]);
  const fleetName = (id: string | null | undefined) => fleets.find((f) => f.id === id)?.name ?? "-";

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortIncidents(data ?? [])
      .filter((i) => !openOnly || i.isOpen)
      .filter((i) => !fleetId || fleetOfVehicle.get(i.vehicleId) === fleetId)
      .filter((i) => !status || i.status === status)
      .filter((i) => !q || [i.vehicleRegistration, i.driverFullName, i.description, codeLabel(i.type), i.locationLabel, i.handlerName]
        .some((v) => v?.toLowerCase().includes(q)));
  }, [data, search, fleetId, status, openOnly, fleetOfVehicle]);

  const statuses = useMemo(() => [...new Set((data ?? []).map((i) => i.status))], [data]);

  return (
    <div>
      <PageHeader title={t("Incidents")} description={t("Les incidents de toute l'entreprise. Vos gestionnaires instruisent les dossiers.")} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder={t("Rechercher…")} aria-label={t("Rechercher…")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label={t("Flotte")} className={selectClass} value={fleetId} onChange={(e) => setFleetId(e.target.value)}>
          <option value="">{t("Toutes les flottes")}</option>
          {fleets.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select aria-label={t("Statut")} className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t("Tous les statuts")}</option>
          {statuses.map((s) => <option key={s} value={s}>{t(INCIDENT_STATUS_LABEL[s] ?? s)}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          {t("Dossiers ouverts seulement")}
        </label>
      </div>
      <DataGate loading={loading} error={error} empty={rows.length === 0} emptyMessage={t("Aucun résultat.")}>
        <div className="overflow-x-auto rounded-2xl border border-border/60 bg-card shadow-dashboard">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border/60 bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">{t("Date")}</th>
                <th className="px-4 py-3 font-medium">{t("Flotte")}</th>
                <th className="px-4 py-3 font-medium">{t("Véhicule")}</th>
                <th className="px-4 py-3 font-medium">{t("Conducteur")}</th>
                <th className="px-4 py-3 font-medium">{t("Type")}</th>
                <th className="px-4 py-3 font-medium">{t("Gravité")}</th>
                <th className="px-4 py-3 font-medium">{t("Responsable du dossier")}</th>
                <th className="px-4 py-3 font-medium">{t("Statut")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((i) => (
                <tr key={i.id} className={cn(i.isCritical && i.isOpen && "bg-destructive/5")}>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTimeShort(i.incidentDateTime)}</td>
                  <td className="px-4 py-3">{fleetName(fleetOfVehicle.get(i.vehicleId))}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex items-center gap-2">
                      <LicensePlate plate={i.vehicleRegistration ?? "-"} />
                      {i.vehicleImmobilized ? <Lock className="h-3.5 w-3.5 text-destructive" aria-label={t("Véhicule immobilisé")} /> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3">{i.driverFullName ?? "-"}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5">
                      {codeLabel(i.type)}
                      {i.photoCount ? <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground"><Camera className="h-3.5 w-3.5" aria-hidden="true" />{i.photoCount}</span> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3">{codeLabel(i.severity)}</td>
                  <td className="px-4 py-3">{i.handlerName ?? "-"}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5">
                      <Badge variant={statusVariant(i.status, i.isCritical)}>{t(INCIDENT_STATUS_LABEL[i.status] ?? i.status)}</Badge>
                      {i.infoRequestPending && i.isOpen ? <HelpCircle className="h-4 w-4 text-warning" aria-label={t("En attente de la réponse du chauffeur")} /> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="ghost" className="gap-1" asChild>
                      <Link href={`/dashboard/admin/incidents/${i.id}`}>{t("Voir le dossier")} <ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataGate>
    </div>
  );
}
