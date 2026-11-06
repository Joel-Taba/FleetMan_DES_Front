"use client";

import { BudgetTrackingPanel } from "../BudgetTrackingPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMemo, useState } from "react";
import { Wallet, ShieldCheck, Clock } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NumericInput } from "@/components/ui/numeric-input";
import { Label } from "@/components/ui/label";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchAdminFleets, updateAdminFleet } from "@/lib/api/admin";
import {
  fetchCompanyBudgets,
  fetchCompanyExpenses,
  fetchExpensePolicy,
  updateExpensePolicy,
} from "@/lib/api/manager";
import type { FleetResponse } from "@/lib/api/types/manager";
import { parseDecimalInput } from "@/lib/numeric-input";
import { codeLabel } from "@/lib/labels";
import { useLang } from "@/lib/i18n";
import { ExpenseActions } from "../ExpenseActions";
import { appLocale } from "@/lib/i18n-messages";

function fmt(n: number | null | undefined) {
  const safe = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return `${new Intl.NumberFormat(appLocale()).format(Math.round(safe))} XAF`;
}

/**
 * Administrateur : enveloppe mensuelle de chaque flotte (répartie ensuite par ses gestionnaires
 * entre les véhicules), seuil d'approbation des dépenses et dépenses qui attendent sa validation.
 */
export function AdminBudgetPage() {
  const { t } = useLang();
  const { data: fleets, loading: fLoading, error: fError, refetch: refetchFleets } = useApiQuery(fetchAdminFleets, []);
  const { data: budgets, refetch: refetchBudgets } = useApiQuery(() => fetchCompanyBudgets(), []);
  const { data: pending, loading: pLoading, error: pError, refetch: refetchPending } = useApiQuery(
    () => fetchCompanyExpenses(true),
    []
  );
  const { data: policy, refetch: refetchPolicy } = useApiQuery(fetchExpensePolicy, []);
  const [threshold, setThreshold] = useState<string | null>(null);
  const [policyMessage, setPolicyMessage] = useState<string | null>(null);
  const [envelopeEdits, setEnvelopeEdits] = useState<Record<string, string>>({});
  const [envelopeError, setEnvelopeError] = useState<string | null>(null);
  const [savingFleet, setSavingFleet] = useState<string | null>(null);

  const byFleet = useMemo(() => {
    const map = new Map<string, { envelope: number | null; consumed: number; allocated: number }>();
    (budgets ?? []).forEach((b) => {
      if (b.scope === "FLEET") {
        const cur = map.get(b.entityId) ?? { envelope: null, consumed: 0, allocated: 0 };
        map.set(b.entityId, { ...cur, envelope: b.amount, consumed: b.consumed });
      }
    });
    return map;
  }, [budgets]);

  async function savePolicy() {
    const value = parseDecimalInput(threshold ?? "");
    if (value == null || value < 0) return;
    setPolicyMessage(null);
    try {
      await updateExpensePolicy(value);
      setThreshold(null);
      setPolicyMessage(t("Seuil enregistré."));
      refetchPolicy();
    } catch (err) {
      setPolicyMessage(err instanceof Error ? err.message : t("Enregistrement impossible."));
    }
  }

  async function saveEnvelope(fleet: FleetResponse) {
    const value = parseDecimalInput(envelopeEdits[fleet.id] ?? "");
    if (value == null || value <= 0) return;
    setSavingFleet(fleet.id);
    setEnvelopeError(null);
    try {
      await updateAdminFleet(fleet.id, { name: fleet.name, phoneNumber: fleet.phoneNumber, monthlyBudget: value });
      setEnvelopeEdits((e) => {
        const next = { ...e };
        delete next[fleet.id];
        return next;
      });
      refetchFleets();
      refetchBudgets();
    } catch (err) {
      setEnvelopeError(err instanceof Error ? err.message : t("Enregistrement impossible."));
    } finally {
      setSavingFleet(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Budgets et dépenses")}
        description={t("Fixez l'enveloppe mensuelle de chaque flotte et validez les dépenses qui vous reviennent.")}
      />
      <Tabs defaultValue="envelopes">
        <TabsList className="mb-4 h-auto flex-wrap">
          <TabsTrigger value="envelopes">{t("Enveloppes et validation")}</TabsTrigger>
          <TabsTrigger value="tracking">{t("Suivi")}</TabsTrigger>
        </TabsList>
        <TabsContent value="tracking">
          <BudgetTrackingPanel />
        </TabsContent>
        <TabsContent value="envelopes" className="space-y-6">

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" /> {t("Seuil d'approbation")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3 text-sm">
          <div className="space-y-2">
            <Label>{t("Au-delà de ce montant, vous validez la dépense (XAF)")}</Label>
            <NumericInput
              mode="decimal"
              min={0}
              value={threshold ?? (policy ? String(policy.approvalThreshold) : "")}
              onValueChange={setThreshold}
            />
          </div>
          <Button disabled={threshold == null} onClick={() => void savePolicy()}>{t("Enregistrer")}</Button>
          <p className="basis-full text-xs text-muted-foreground">
            {t("Vous validez aussi les dépenses saisies par un gestionnaire et celles qui dépassent un budget. Les autres sont validées par le gestionnaire de la flotte.")}
          </p>
          {policyMessage && <p className="basis-full text-xs text-muted-foreground">{policyMessage}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-primary" /> {t("Enveloppes mensuelles des flottes")}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {t("L'enveloppe est reconduite chaque mois ; le gestionnaire la répartit entre ses véhicules.")}
          </p>
        </CardHeader>
        <CardContent>
          {envelopeError && <p className="mb-3 text-sm text-destructive">{envelopeError}</p>}
          <DataGate loading={fLoading} error={fError} empty={(fleets ?? []).length === 0}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
                  <tr>
                    <th>{t("Flotte")}</th>
                    <th>{t("Ce mois-ci")}</th>
                    <th>{t("Consommé")}</th>
                    <th className="text-right">{t("Enveloppe mensuelle (XAF)")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(fleets ?? []).map((fleet) => {
                    const month = byFleet.get(fleet.id);
                    const pct = month?.envelope ? Math.min(100, (month.consumed / month.envelope) * 100) : 0;
                    return (
                      <tr key={fleet.id}>
                        <td className="px-3 py-3 font-medium">{fleet.name}</td>
                        <td className="px-3 py-3">{month?.envelope != null ? fmt(month.envelope) : <span className="text-muted-foreground">{t("Aucune enveloppe")}</span>}</td>
                        <td className="px-3 py-3">
                          {month?.envelope != null ? (
                            <div className="w-40">
                              <p className="text-xs">{fmt(month.consumed)} ({pct.toFixed(0)} %)</p>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                                <div className={`h-full ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-yellow-400" : "bg-green-500"}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          ) : "-"}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-end gap-2">
                            <NumericInput
                              mode="decimal"
                              min={0}
                              className="w-36"
                              value={envelopeEdits[fleet.id] ?? (fleet.monthlyBudget != null ? String(fleet.monthlyBudget) : "")}
                              onValueChange={(v) => setEnvelopeEdits((e) => ({ ...e, [fleet.id]: v }))}
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={envelopeEdits[fleet.id] == null || savingFleet === fleet.id}
                              onClick={() => void saveEnvelope(fleet)}
                            >
                              {t("Enregistrer")}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </DataGate>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-primary" /> {t("Dépenses à valider")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DataGate loading={pLoading} error={pError} empty={(pending ?? []).length === 0} emptyMessage={t("Aucune dépense n'attend votre validation.")}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium">
                  <tr>
                    <th>{t("Type")}</th>
                    <th>{t("Véhicule")}</th>
                    <th>{t("Description")}</th>
                    <th className="text-right">{t("Montant")}</th>
                    <th>{t("Date")}</th>
                    <th className="text-right">{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(pending ?? []).map((exp) => (
                    <tr key={exp.id}>
                      <td className="px-3 py-3">
                        {codeLabel(exp.expenseType)}
                        {exp.overBudget && <p className="text-[10px] font-medium text-red-600">{t("Dépassement de budget")}</p>}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">{exp.vehicleRegistration ?? "-"}</td>
                      <td className="max-w-[14rem] truncate px-3 py-3 text-muted-foreground">{exp.description ?? "-"}</td>
                      <td className="px-3 py-3 text-right font-semibold">{fmt(exp.amount)}</td>
                      <td className="px-3 py-3 text-muted-foreground">{new Date(exp.expenseDate).toLocaleDateString()}</td>
                      <td className="px-3 py-3">
                        <ExpenseActions expense={exp} onChanged={() => { refetchPending(); refetchBudgets(); }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DataGate>
        </CardContent>
      </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
