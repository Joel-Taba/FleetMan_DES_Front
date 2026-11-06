"use client";

import { Fragment, useState } from "react";
import { BookOpen, ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchBudgetTracking } from "@/lib/api/manager";
import type { BudgetShare, BudgetUsage } from "@/lib/api/types/manager";
import { localDay } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { BudgetBurnChart } from "./charts/BudgetBurnChart";
import { BudgetTrendChart } from "./charts/BudgetTrendChart";
import { BudgetLedgerDialog } from "./BudgetLedgerDialog";
import { DataGate } from "./DataGate";

const money = (v: number | null | undefined) => (v == null ? "-" : `${Number(v).toLocaleString()} XAF`);
/** Sous 7 jours écoulés, le rythme du mois ne dit encore rien de sa fin. */
const MIN_DAYS_FOR_PROJECTION = 7;

function levelVariant(level: string | null): "success" | "warning" | "destructive" | "muted" {
  if (level === "EXCEEDED") return "destructive";
  if (level === "WARNING") return "warning";
  return level ? "success" : "muted";
}

/** Barre de consommation : la couleur dit l'état, le taux écrit à côté évite de s'y fier seul. */
function RateBar({ usage }: { usage: BudgetUsage }) {
  if (usage.rate == null) return <span className="text-xs text-muted-foreground">-</span>;
  const tone = usage.rate >= 100 ? "bg-destructive" : usage.rate >= 80 ? "bg-warning" : "bg-primary";
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className={cn("block h-full rounded-full", tone)} style={{ width: `${Math.min(usage.rate, 100)}%` }} />
      </span>
      <span className="text-xs tabular-nums">{usage.rate}%</span>
    </span>
  );
}

/** Part de chaque catégorie : barres fines d'une seule couleur, classées, valeur en bout. */
function ShareList({ items, empty, label }: { items: BudgetShare[]; empty: string; label: (s: BudgetShare) => string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(...items.map((i) => i.amount));
  return (
    <ul className="space-y-3">
      {items.map((s) => (
        <li key={s.key} className="text-sm" title={`${s.count} · ${s.share}%`}>
          <div className="mb-1 flex justify-between gap-2">
            <span className="truncate">{label(s)}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {money(s.amount)} · {s.share}%
            </span>
          </div>
          <div className="h-2 rounded-r bg-muted/50">
            <div className="h-full rounded-r bg-primary" style={{ width: `${max > 0 ? (s.amount / max) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Suivi des budgets d'un mois : du périmètre à la dépense. Commun au gestionnaire (ses flottes)
 * et à l'administrateur (toutes les flottes de l'entreprise).
 */
export function BudgetTrackingPanel() {
  const { t } = useLang();
  const [month, setMonth] = useState(localDay().slice(0, 7));
  const { data, loading, error } = useApiQuery(() => fetchBudgetTracking(`${month}-01`), [month]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [ledgerId, setLedgerId] = useState<string | null>(null);

  const totals = data?.totals;
  const projectionReliable = (data?.daysElapsed ?? 0) >= MIN_DAYS_FOR_PROJECTION;
  const projectedOver = projectionReliable && totals?.budget != null && totals.projected != null && totals.projected > totals.budget;
  const expensesLabel = (n: number) => `${n} ${n === 1 ? t("dépense") : t("dépenses")}`;
  const tiles = data && totals
    ? [
        { label: t("Plafond du mois"), value: money(totals.budget), hint: `${money(data.allocatedToVehicles)} ${t("réparti sur les véhicules")}` },
        { label: t("Consommé"), value: money(totals.consumed), hint: totals.rate != null ? `${totals.rate}% · ${expensesLabel(data.approvedCount)}` : expensesLabel(data.approvedCount) },
        { label: t("En attente de validation"), value: money(totals.pending), hint: expensesLabel(data.pendingCount) },
        { label: t("Solde"), value: money(totals.remaining), hint: `${data.rejectedCount} ${t("rejetées")} · ${data.overBudgetCount} ${t("hors budget")}` },
        {
          label: t("Fin de mois au rythme actuel"),
          value: money(totals.projected),
          hint: projectedOver
            ? t("Dépassement probable")
            : projectionReliable
              ? `${data.daysElapsed}/${data.daysInMonth} ${t("jours écoulés")}`
              : t("Estimation fragile en début de mois"),
          alert: projectedOver,
        },
        { label: t("Coût au kilomètre"), value: data.costPerKm != null ? `${data.costPerKm.toLocaleString()} XAF` : "-", hint: `${Number(data.km).toLocaleString()} km` },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="tracking-month">{t("Mois")}</Label>
          <Input id="tracking-month" type="month" className="w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>
      </div>

      <DataGate loading={loading} error={error}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {tiles.map((tile) => (
                <Card key={tile.label}>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">{tile.label}</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{tile.value}</p>
                    <p className={cn("mt-1 text-xs", tile.alert ? "font-medium text-destructive" : "text-muted-foreground")}>{tile.hint}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">{t("Utilisation par niveau")}</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead className="border-y bg-muted/50 text-left">
                    <tr>
                      <th className="px-4 py-2">{t("Flotte / véhicule")}</th>
                      <th className="px-4 py-2 text-right">{t("Plafond")}</th>
                      <th className="px-4 py-2 text-right">{t("Consommé")}</th>
                      <th className="px-4 py-2 text-right">{t("En attente")}</th>
                      <th className="px-4 py-2 text-right">{t("Solde")}</th>
                      <th className="px-4 py-2">{t("Taux")}</th>
                      <th className="px-4 py-2 text-right">{t("Coût/km")}</th>
                      <th className="px-4 py-2" aria-label={t("Grand livre")} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.fleets.map((f) => (
                      <Fragment key={f.fleetId}>
                        <tr className="border-t bg-muted/20">
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              className="flex items-center gap-1 text-left font-semibold"
                              aria-expanded={!!open[f.fleetId]}
                              onClick={() => setOpen((o) => ({ ...o, [f.fleetId]: !o[f.fleetId] }))}
                            >
                              {open[f.fleetId] ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
                              {f.name}
                            </button>
                            <span className="ml-5 block text-xs text-muted-foreground">
                              {f.managerName ?? "-"}
                              {f.unallocated != null ? ` · ${money(f.unallocated)} ${t("non réparti")}` : ""}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{money(f.usage.budget)}</td>
                          <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{money(f.usage.consumed)}</td>
                          <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{money(f.usage.pending)}</td>
                          <td className={cn("whitespace-nowrap px-4 py-2 text-right tabular-nums", (f.usage.remaining ?? 0) < 0 && "font-medium text-destructive")}>{money(f.usage.remaining)}</td>
                          <td className="px-4 py-2">
                            <RateBar usage={f.usage} />
                            {f.alertLevel && f.alertLevel !== "NORMAL" ? <Badge variant={levelVariant(f.alertLevel)} className="mt-1 text-[10px]">{codeLabel(f.alertLevel)}</Badge> : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{f.costPerKm != null ? f.costPerKm.toLocaleString() : "-"}</td>
                          <td className="px-4 py-2 text-right">
                            {f.budgetId && (
                              <Button size="sm" variant="ghost" className="gap-1" onClick={() => setLedgerId(f.budgetId)}>
                                <BookOpen className="h-3.5 w-3.5" /> {t("Grand livre")}
                              </Button>
                            )}
                          </td>
                        </tr>
                        {open[f.fleetId] && f.vehicles.map((v) => (
                          <tr key={v.vehicleId} className="border-t">
                            <td className="py-2 pl-10 pr-4">
                              <span className="font-mono text-xs font-medium">{v.plate ?? "-"}</span>
                              <span className="block text-xs text-muted-foreground">{expensesLabel(v.expenseCount)} · {Number(v.km).toLocaleString()} km</span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{money(v.usage.budget)}</td>
                            <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{money(v.usage.consumed)}</td>
                            <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{money(v.usage.pending)}</td>
                            <td className={cn("whitespace-nowrap px-4 py-2 text-right tabular-nums", (v.usage.remaining ?? 0) < 0 && "font-medium text-destructive")}>{money(v.usage.remaining)}</td>
                            <td className="px-4 py-2"><RateBar usage={v.usage} /></td>
                            <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{v.costPerKm != null ? v.costPerKm.toLocaleString() : "-"}</td>
                            <td className="px-4 py-2 text-right">
                              {v.budgetId && (
                                <Button size="sm" variant="ghost" className="gap-1" onClick={() => setLedgerId(v.budgetId)}>
                                  <BookOpen className="h-3.5 w-3.5" /> {t("Grand livre")}
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("Consommé cumulé du mois")}</CardTitle></CardHeader>
                <CardContent><BudgetBurnChart data={data.daily} budget={totals?.budget ?? null} daysInMonth={data.daysInMonth} /></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("Plafond et consommé sur 6 mois")}</CardTitle></CardHeader>
                <CardContent><BudgetTrendChart data={data.trend} /></CardContent>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("Par type de dépense")}</CardTitle></CardHeader>
                <CardContent><ShareList items={data.byType} empty={t("Aucune dépense approuvée.")} label={(s) => codeLabel(s.key)} /></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("Par chauffeur")}</CardTitle></CardHeader>
                <CardContent><ShareList items={data.byDriver} empty={t("Aucune dépense approuvée.")} label={(s) => s.label ?? t("Sans chauffeur")} /></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("Par origine")}</CardTitle></CardHeader>
                <CardContent>
                  <ShareList
                    items={data.bySource}
                    empty={t("Aucune dépense approuvée.")}
                    label={(s) => (s.key === "AUTO" ? t("Générée par une opération") : t("Saisie manuelle"))}
                  />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">{t("Plus grosses dépenses du mois")}</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead className="border-y bg-muted/50 text-left">
                    <tr>
                      <th className="px-4 py-2">{t("Date")}</th>
                      <th className="px-4 py-2">{t("Type")}</th>
                      <th className="px-4 py-2">{t("Véhicule")}</th>
                      <th className="px-4 py-2">{t("Chauffeur")}</th>
                      <th className="px-4 py-2">{t("Description")}</th>
                      <th className="px-4 py-2 text-right">{t("Montant")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topExpenses.map((x) => (
                      <tr key={x.id} className="border-t">
                        <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">{x.date.slice(0, 10)}</td>
                        <td className="px-4 py-2">{codeLabel(x.type)}</td>
                        <td className="px-4 py-2 font-mono text-xs">{x.plate ?? "-"}</td>
                        <td className="px-4 py-2">{x.driverName ?? "-"}</td>
                        <td className="max-w-xs truncate px-4 py-2 text-muted-foreground">{x.description ?? "-"}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-right font-medium tabular-nums">{money(x.amount)}</td>
                      </tr>
                    ))}
                    {data.topExpenses.length === 0 && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">{t("Aucune dépense approuvée.")}</td></tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </DataGate>

      <BudgetLedgerDialog budgetId={ledgerId} onClose={() => setLedgerId(null)} />
    </div>
  );
}
