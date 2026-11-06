"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { OrdersTable } from "../BillingWidgets";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchBillingOrders } from "@/lib/api/billing";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

const STATUSES = ["PENDING", "PAID", "CANCELLED", "FAILED"];

/** Commandes de toutes les entreprises et enregistrement des règlements reçus hors ligne. */
export function BillingOrders() {
  const { t } = useLang();
  const { data, loading, error, refetch } = useApiQuery(fetchBillingOrders, []);
  const [status, setStatus] = useState("ALL");

  const rows = useMemo(() => (data ?? []).filter((o) => status === "ALL" || o.status === status), [data, status]);

  return (
    <div>
      <PageHeader title={t("Paiements")} description={t("Commandes d'abonnement et règlements reçus hors ligne.")} />
      <div className="mb-4 flex flex-wrap gap-2">
        {["ALL", ...STATUSES].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm transition-colors",
              status === s ? "border-primary bg-primary/10 font-medium text-primary" : "border-border/60 bg-card text-muted-foreground hover:bg-muted"
            )}
          >
            {s === "ALL" ? t("Toutes") : codeLabel(s, "orderStatus")}
          </button>
        ))}
      </div>
      <DataGate loading={loading} error={error} empty={rows.length === 0} emptyMessage={t("Aucune commande.")}>
        <div className="rounded-2xl border border-border/60 bg-card shadow-dashboard">
          <OrdersTable orders={rows} showCompany onChanged={() => void refetch()} />
        </div>
      </DataGate>
    </div>
  );
}
