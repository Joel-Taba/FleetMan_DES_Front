"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { formatDate, formatDateTimeShort } from "../BillingWidgets";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  fetchCompanyOverview,
  fetchOrganizationDrivers,
  fetchOrganizationIncidents,
  fetchOrganizationTrips,
  fetchOrganizationVehicles,
} from "@/lib/api/organization";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

type Variant = "success" | "warning" | "destructive" | "muted" | "default";

function vehicleVariant(status: string): Variant {
  if (status === "AVAILABLE") return "success";
  if (status === "ON_TRIP") return "default";
  if (status === "RETIRED") return "muted";
  return "warning";
}

function driverVariant(status: string): Variant {
  if (status === "ACTIVE") return "success";
  if (status === "LEFT") return "muted";
  return "warning";
}

function tripVariant(status: string): Variant {
  if (status === "COMPLETED") return "success";
  if (status === "DEPARTED" || status === "ARRIVED") return "default";
  if (status === "MISSED" || status === "CANCELLED") return "muted";
  return "warning";
}

function incidentVariant(status: string, severity: string | null): Variant {
  if (status === "RESOLVED" || status === "CLOSED" || status === "CANCELLED") return "muted";
  return severity === "HIGH" || severity === "CRITICAL" ? "destructive" : "warning";
}

/** Colonnes, filtres et recherche communs aux registres en lecture seule de l'administrateur. */
function RegistryFrame({
  title,
  description,
  loading,
  error,
  empty,
  search,
  onSearch,
  fleetId,
  onFleet,
  fleets,
  status,
  onStatus,
  statuses,
  statusLabel,
  children,
}: {
  title: string;
  description: string;
  loading: boolean;
  error: string | null;
  empty: boolean;
  search: string;
  onSearch: (value: string) => void;
  fleetId: string;
  onFleet: (value: string) => void;
  fleets: { id: string; name: string }[];
  status: string;
  onStatus: (value: string) => void;
  statuses: string[];
  statusLabel: (code: string) => string;
  children: React.ReactNode;
}) {
  const { t } = useLang();
  return (
    <div>
      <PageHeader title={title} description={description} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder={t("Rechercher…")} aria-label={t("Rechercher…")} value={search} onChange={(e) => onSearch(e.target.value)} />
        </div>
        <select aria-label={t("Flotte")} className="h-11 rounded-lg border border-input bg-background px-3 text-sm" value={fleetId} onChange={(e) => onFleet(e.target.value)}>
          <option value="">{t("Toutes les flottes")}</option>
          {fleets.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
        <select aria-label={t("Statut")} className="h-11 rounded-lg border border-input bg-background px-3 text-sm" value={status} onChange={(e) => onStatus(e.target.value)}>
          <option value="">{t("Tous les statuts")}</option>
          {statuses.map((s) => (
            <option key={s} value={s}>{statusLabel(s)}</option>
          ))}
        </select>
      </div>
      <DataGate loading={loading} error={error} empty={empty} emptyMessage={t("Aucun résultat.")}>
        <div className="overflow-x-auto rounded-2xl border border-border/60 bg-card shadow-dashboard">{children}</div>
      </DataGate>
    </div>
  );
}

function useRegistry<T>(
  fetcher: () => Promise<T[]>,
  haystack: (row: T) => (string | null | undefined)[],
  fleetOf: (row: T) => string | null,
  statusOf: (row: T) => string
) {
  const params = useSearchParams();
  const { data, loading, error } = useApiQuery(fetcher, []);
  const { data: overview } = useApiQuery(fetchCompanyOverview, []);
  const [search, setSearch] = useState("");
  const [fleetId, setFleetId] = useState(params.get("fleet") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? [])
      .filter((r) => !fleetId || fleetOf(r) === fleetId)
      .filter((r) => !status || statusOf(r) === status)
      .filter((r) => !q || haystack(r).some((v) => v?.toLowerCase().includes(q)));
    // Les accesseurs sont stables d'un rendu à l'autre : ils ne lisent que la ligne.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, search, fleetId, status]);

  const statuses = useMemo(() => [...new Set((data ?? []).map(statusOf))].sort(), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const fleets = useMemo(() => (overview?.fleets ?? []).map((f) => ({ id: f.id, name: f.name })), [overview]);
  const fleetName = (id: string | null) => fleets.find((f) => f.id === id)?.name ?? "-";

  return { rows, loading, error, search, setSearch, fleetId, setFleetId, status, setStatus, statuses, fleets, fleetName };
}

const TH = "px-4 py-3 font-medium";
const HEAD_ROW = "border-b border-border/60 bg-muted/30 text-left text-xs text-muted-foreground";

export function AdminVehicles() {
  const { t } = useLang();
  const reg = useRegistry(
    fetchOrganizationVehicles,
    (v) => [v.licensePlate, v.brand, v.model, v.vehicleTypeLabel],
    (v) => v.fleetId,
    (v) => v.status
  );
  return (
    <RegistryFrame
      title={t("Véhicules")}
      description={t("Le parc de toute l'entreprise. Vos gestionnaires en assurent l'exploitation.")}
      loading={reg.loading}
      error={reg.error}
      empty={reg.rows.length === 0}
      search={reg.search}
      onSearch={reg.setSearch}
      fleetId={reg.fleetId}
      onFleet={reg.setFleetId}
      fleets={reg.fleets}
      status={reg.status}
      onStatus={reg.setStatus}
      statuses={reg.statuses}
      statusLabel={(s) => codeLabel(s, "vehicleStatus")}
    >
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className={HEAD_ROW}>
            <th className={TH}>{t("Immatriculation")}</th>
            <th className={TH}>{t("Marque / Modèle")}</th>
            <th className={TH}>{t("Type")}</th>
            <th className={TH}>{t("Flotte")}</th>
            <th className={TH}>{t("Statut")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {reg.rows.map((v) => (
            <tr key={v.id}>
              <td className="px-4 py-3"><LicensePlate plate={v.licensePlate} /></td>
              <td className="px-4 py-3">
                {[v.brand, v.model].filter(Boolean).join(" ") || "-"}
                {v.manufacturingYear && <span className="text-xs text-muted-foreground"> · {v.manufacturingYear}</span>}
              </td>
              <td className="px-4 py-3 text-muted-foreground">{v.vehicleTypeLabel ? codeLabel(v.vehicleTypeLabel) : "-"}</td>
              <td className="px-4 py-3">{reg.fleetName(v.fleetId)}</td>
              <td className="px-4 py-3"><Badge variant={vehicleVariant(v.status)}>{codeLabel(v.status, "vehicleStatus")}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </RegistryFrame>
  );
}

export function AdminDrivers() {
  const { t } = useLang();
  const reg = useRegistry(
    fetchOrganizationDrivers,
    (d) => [d.firstName, d.lastName, d.email, d.phone, d.licenceNumber],
    (d) => d.fleetId,
    (d) => d.status
  );
  return (
    <RegistryFrame
      title={t("Conducteurs")}
      description={t("Tous les conducteurs de l'entreprise, par flotte.")}
      loading={reg.loading}
      error={reg.error}
      empty={reg.rows.length === 0}
      search={reg.search}
      onSearch={reg.setSearch}
      fleetId={reg.fleetId}
      onFleet={reg.setFleetId}
      fleets={reg.fleets}
      status={reg.status}
      onStatus={reg.setStatus}
      statuses={reg.statuses}
      statusLabel={(s) => codeLabel(s, "driverStatus")}
    >
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className={HEAD_ROW}>
            <th className={TH}>{t("Conducteur")}</th>
            <th className={TH}>{t("Contact")}</th>
            <th className={TH}>{t("N° Permis")}</th>
            <th className={TH}>{t("Flotte")}</th>
            <th className={TH}>{t("Statut")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {reg.rows.map((d) => (
            <tr key={d.userId}>
              <td className="px-4 py-3 font-medium">{[d.firstName, d.lastName].filter(Boolean).join(" ") || "-"}</td>
              <td className="px-4 py-3 text-muted-foreground">{d.phone || d.email || "-"}</td>
              <td className="px-4 py-3 font-mono text-xs">{d.licenceNumber || "-"}</td>
              <td className="px-4 py-3">{reg.fleetName(d.fleetId)}</td>
              <td className="px-4 py-3"><Badge variant={driverVariant(d.status)}>{codeLabel(d.status, "driverStatus")}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </RegistryFrame>
  );
}

export function AdminTrips() {
  const { t } = useLang();
  const reg = useRegistry(
    fetchOrganizationTrips,
    (x) => [x.tripCode, x.vehicleRegistration, x.driverFullName, x.departureLocation, x.returnLocation, x.missionObject],
    (x) => x.fleetId,
    (x) => x.status
  );
  return (
    <RegistryFrame
      title={t("Trajets")}
      description={t("Les trajets de toute l'entreprise, en cours et passés.")}
      loading={reg.loading}
      error={reg.error}
      empty={reg.rows.length === 0}
      search={reg.search}
      onSearch={reg.setSearch}
      fleetId={reg.fleetId}
      onFleet={reg.setFleetId}
      fleets={reg.fleets}
      status={reg.status}
      onStatus={reg.setStatus}
      statuses={reg.statuses}
      statusLabel={(s) => codeLabel(s)}
    >
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className={HEAD_ROW}>
            <th className={TH}>{t("Code")}</th>
            <th className={TH}>{t("Départ")}</th>
            <th className={TH}>{t("Véhicule")}</th>
            <th className={TH}>{t("Conducteur")}</th>
            <th className={TH}>{t("Flotte")}</th>
            <th className={TH}>{t("Distance")}</th>
            <th className={TH}>{t("Statut")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {reg.rows.map((x) => (
            <tr key={x.id}>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{x.tripCode ?? "-"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(x.startDate)}</td>
              <td className="whitespace-nowrap px-4 py-3">{x.vehicleRegistration ?? "-"}</td>
              <td className="px-4 py-3">{x.driverFullName ?? "-"}</td>
              <td className="px-4 py-3">{reg.fleetName(x.fleetId)}</td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                {x.computedDistanceKm ?? x.distanceKm ?? "-"}{x.computedDistanceKm ?? x.distanceKm ? " km" : ""}
              </td>
              <td className="px-4 py-3"><Badge variant={tripVariant(x.status)}>{codeLabel(x.status)}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </RegistryFrame>
  );
}

export function AdminIncidents() {
  const { t } = useLang();
  const { data: vehicles } = useApiQuery(fetchOrganizationVehicles, []);
  const fleetOfVehicle = useMemo(() => new Map((vehicles ?? []).map((v) => [v.id, v.fleetId])), [vehicles]);
  const reg = useRegistry(
    fetchOrganizationIncidents,
    (i) => [i.vehicleRegistration, i.driverFullName, i.description, codeLabel(i.type)],
    (i) => (i.vehicleId ? fleetOfVehicle.get(i.vehicleId) ?? null : null),
    (i) => i.status
  );
  return (
    <RegistryFrame
      title={t("Incidents")}
      description={t("Les incidents de toute l'entreprise. Vos gestionnaires instruisent les dossiers.")}
      loading={reg.loading}
      error={reg.error}
      empty={reg.rows.length === 0}
      search={reg.search}
      onSearch={reg.setSearch}
      fleetId={reg.fleetId}
      onFleet={reg.setFleetId}
      fleets={reg.fleets}
      status={reg.status}
      onStatus={reg.setStatus}
      statuses={reg.statuses}
      statusLabel={(s) => codeLabel(s)}
    >
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className={HEAD_ROW}>
            <th className={TH}>{t("Date")}</th>
            <th className={TH}>{t("Véhicule")}</th>
            <th className={TH}>{t("Type")}</th>
            <th className={TH}>{t("Gravité")}</th>
            <th className={TH}>{t("Conducteur")}</th>
            <th className={TH}>{t("Statut")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {reg.rows.map((i) => (
            <tr key={i.id}>
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTimeShort(i.incidentDateTime)}</td>
              <td className="whitespace-nowrap px-4 py-3">{i.vehicleRegistration ?? "-"}</td>
              <td className="px-4 py-3">{codeLabel(i.type)}</td>
              <td className="px-4 py-3">{codeLabel(i.severity)}</td>
              <td className="px-4 py-3">{i.driverFullName ?? "-"}</td>
              <td className="px-4 py-3"><Badge variant={incidentVariant(i.status, i.severity)}>{codeLabel(i.status)}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </RegistryFrame>
  );
}
