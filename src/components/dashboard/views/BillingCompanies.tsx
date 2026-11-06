"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { CompanyStateBadge, formatDate } from "../BillingWidgets";
import { Input } from "@/components/ui/input";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchBillingCompanies, type CompanyState } from "@/lib/api/billing";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

const STATES: CompanyState[] = ["ACTIVE", "EXPIRING", "GRACE", "EXPIRED", "SUSPENDED", "FREE", "PENDING"];

function limitLabel(current: number, max: number, unlimited: string) {
  return max > 0 ? `${current} / ${max}` : `${current} / ${unlimited}`;
}

/** Portefeuille : toutes les entreprises clientes et l'état de leur abonnement. */
export function BillingCompanies() {
  const { t } = useLang();
  const initial = useSearchParams().get("state") as CompanyState | null;
  const { data, loading, error } = useApiQuery(fetchBillingCompanies, []);
  const [state, setState] = useState<CompanyState | "ALL">(initial && STATES.includes(initial) ? initial : "ALL");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    (data ?? []).forEach((c) => map.set(c.state, (map.get(c.state) ?? 0) + 1));
    return map;
  }, [data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? [])
      .filter((c) => state === "ALL" || c.state === state)
      .filter((c) => !q || [c.name, c.adminName, c.email, c.city, c.planName].some((v) => v?.toLowerCase().includes(q)));
  }, [data, state, search]);

  const chips: { key: CompanyState | "ALL"; label: string; count: number }[] = [
    { key: "ALL", label: t("Toutes"), count: data?.length ?? 0 },
    ...STATES.filter((s) => counts.has(s)).map((s) => ({ key: s, label: codeLabel(s, "companyState"), count: counts.get(s) ?? 0 })),
  ];

  return (
    <div>
      <PageHeader title={t("Entreprises clientes")} description={t("Leur abonnement, leur usage et leurs échéances.")} />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setState(chip.key)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition-colors",
                state === chip.key ? "border-primary bg-primary/10 font-medium text-primary" : "border-border/60 bg-card text-muted-foreground hover:bg-muted"
              )}
            >
              {chip.label} <span className="tabular-nums">({chip.count})</span>
            </button>
          ))}
        </div>
        <div className="relative lg:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder={t("Rechercher…")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("Rechercher…")} />
        </div>
      </div>
      <DataGate loading={loading} error={error} empty={rows.length === 0} emptyMessage={t("Aucune entreprise ne correspond.")}>
        <div className="overflow-x-auto rounded-2xl border border-border/60 bg-card shadow-dashboard">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-border/60 bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">{t("Entreprise")}</th>
                <th className="px-3 py-3 font-medium">{t("Plan")}</th>
                <th className="px-3 py-3 font-medium">{t("État")}</th>
                <th className="px-3 py-3 font-medium">{t("Échéance")}</th>
                <th className="px-3 py-3 font-medium">{t("Véhicules")}</th>
                <th className="px-3 py-3 font-medium">{t("Conducteurs")}</th>
                <th className="px-5 py-3 font-medium">{t("Dernier règlement")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((c) => (
                <tr key={c.id} className="transition-colors hover:bg-muted/30">
                  <td className="px-5 py-3">
                    <Link href={`/dashboard/super-admin/companies/${c.id}`} className="font-medium hover:text-primary hover:underline">
                      {c.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{c.adminName ?? c.username ?? "-"} · {c.email ?? "-"}</p>
                  </td>
                  <td className="px-3 py-3">
                    {c.planName ?? "-"}
                    {c.billingCycle && <p className="text-xs text-muted-foreground">{codeLabel(c.billingCycle, "billingCycle")}</p>}
                  </td>
                  <td className="px-3 py-3"><CompanyStateBadge state={c.state} /></td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                    {c.subscriptionEnd ? formatDate(c.subscriptionEnd) : c.state === "PENDING" ? "-" : t("Sans échéance")}
                  </td>
                  <td className={cn("whitespace-nowrap px-3 py-3 tabular-nums", c.maxVehicles > 0 && c.vehicles > c.maxVehicles && "font-semibold text-destructive")}>
                    {limitLabel(c.vehicles, c.maxVehicles, "∞")}
                  </td>
                  <td className={cn("whitespace-nowrap px-3 py-3 tabular-nums", c.maxDrivers > 0 && c.drivers > c.maxDrivers && "font-semibold text-destructive")}>
                    {limitLabel(c.drivers, c.maxDrivers, "∞")}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">{formatDate(c.lastPaymentAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataGate>
    </div>
  );
}
