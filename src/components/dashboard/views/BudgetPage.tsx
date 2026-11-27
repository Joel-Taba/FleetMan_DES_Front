"use client";

import { localDay } from "@/lib/dates";
import { BudgetTrackingPanel } from "../BudgetTrackingPanel";
import { useState, useMemo, useEffect } from "react";
import {
  BarChart3, Wallet, Plus, TrendingUp, TrendingDown, AlertTriangle,
  CheckCircle2, XCircle, Clock, RefreshCw,
  Search, Route, X
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchExpenseSummary, MANUAL_EXPENSE_TYPES } from "@/lib/api/manager";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import { ExpenseActions } from "../ExpenseActions";
import {
  createBudgetOfflineAware,
  createExpenseOfflineAware,
  deleteBudgetOfflineAware,
  recalculateBudgetOfflineAware,
} from "@/lib/offline/mutations/budget-mutations";
import {
  useManagerBudgets,
  useManagerExpenses,
  useManagerFleets,
  useManagerTrips,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { BudgetSyncBadge, ExpenseSyncBadge } from "@/components/offline/EntitySyncBadges";
import type {
  BudgetResponse, ExpenseResponse, ExpenseType, BudgetScope,
} from "@/lib/api/types/manager";
import { parseDecimalInput, validateDecimalInput } from "@/lib/numeric-input";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";

// ── Helpers ──────────────────────────────────────────────────────────────────

const EXPENSE_TYPE_LABELS: Record<ExpenseType, string> = {
  FUEL: "Carburant",
  MAINTENANCE: "Maintenance",
  INCIDENT: "Incident",
  FINE: "Amende",
  TOLL: "Péage",
  PARKING: "Stationnement",
  MEAL: "Repas",
  LODGING: "Hébergement",
  OTHER: "Autre",
};

const EXPENSE_TYPE_COLORS: Record<ExpenseType, string> = {
  FUEL: "bg-blue-100 text-blue-800",
  MAINTENANCE: "bg-orange-100 text-orange-800",
  INCIDENT: "bg-red-100 text-red-800",
  FINE: "bg-purple-100 text-purple-800",
  TOLL: "bg-cyan-100 text-cyan-800",
  PARKING: "bg-sky-100 text-sky-800",
  MEAL: "bg-amber-100 text-amber-800",
  LODGING: "bg-indigo-100 text-indigo-800",
  OTHER: "bg-gray-100 text-gray-700",
};

function alertLevelColor(level: string) {
  if (level === "EXCEEDED") return "bg-red-100 text-red-800 border-red-200";
  if (level === "CRITICAL") return "bg-orange-100 text-orange-800 border-orange-200";
  if (level === "WARNING") return "bg-yellow-100 text-yellow-800 border-yellow-200";
  return "bg-green-100 text-green-800 border-green-200";
}

function alertLevelLabel(level: string) {
  if (level === "EXCEEDED") return "Dépassé";
  if (level === "CRITICAL") return "Critique (>85%)";
  if (level === "WARNING") return "Attention (>70%)";
  return "Normal";
}

function statusIcon(status: string) {
  if (status === "APPROVED") return <CheckCircle2 className="h-4 w-4 text-green-600" />;
  if (status === "REJECTED") return <XCircle className="h-4 w-4 text-red-500" />;
  return <Clock className="h-4 w-4 text-yellow-500" />;
}

function statusLabel(status: string) {
  if (status === "APPROVED") return "Approuvée";
  if (status === "REJECTED") return "Rejetée";
  return "En attente";
}

function fmt(n: number | null | undefined) {
  const safe = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat(appLocale()).format(Math.round(safe)) + " FCFA";
}

// ── Composant BudgetCard ──────────────────────────────────────────────────────

function BudgetCard({
  budget,
  entityName,
  onRecalc,
  onDelete,
}: {
  budget: BudgetResponse;
  entityName: string;
  onRecalc: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useLang();
  const pct = Math.min(budget.consumptionRate, 100);
  const barColor =
    budget.alertLevel === "EXCEEDED" ? "bg-red-500"
    : budget.alertLevel === "CRITICAL" ? "bg-orange-500"
    : budget.alertLevel === "WARNING" ? "bg-yellow-400"
    : "bg-green-500";

  return (
    <Card className={`border ${alertLevelColor(budget.alertLevel)}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">
              {budget.scope === "FLEET" ? t("Enveloppe de la flotte") : t("Véhicule")} · {entityName}
              <BudgetSyncBadge entityId={budget.id} />
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {new Date(budget.budgetMonth).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </p>
          </div>
          <Badge className={alertLevelColor(budget.alertLevel)}>
            {alertLevelLabel(budget.alertLevel)}
          </Badge>
        </div>

        <div className="mt-4 space-y-1">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">{t("Consommé")}</span>
            <span className="font-medium">{fmt(budget.consumed)} / {fmt(budget.amount)}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{budget.consumptionRate.toFixed(1)}% {t("utilisé")}</span>
            <span>{t("Reste")} : {fmt(budget.remaining)}</span>
          </div>
        </div>

        {budget.notes && (
          <p className="mt-3 text-xs text-muted-foreground italic border-t pt-2">{budget.notes}</p>
        )}

        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => onRecalc(budget.id)}>
            <RefreshCw className="h-3 w-3" />
          </Button>
          {budget.scope === "VEHICLE" ? (
            <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-700"
              onClick={() => onDelete(budget.id)}>
              <XCircle className="h-3 w-3" />
            </Button>
          ) : (
            <span className="self-center text-xs text-muted-foreground">{t("Fixée par l'administrateur")}</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Dialog création budget ────────────────────────────────────────────────────

function CreateBudgetDialog({
  vehicles,
  onCreated,
}: {
  vehicles: { id: string; licensePlate: string }[];
  onCreated: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  // L'enveloppe de flotte est fixée par l'administrateur : le gestionnaire la répartit par véhicule.
  const scope: BudgetScope = "VEHICLE";
  const [entityId, setEntityId] = useState("");
  const [amount, setAmount] = useState("");
  const [budgetMonth, setBudgetMonth] = useState(
    new Date().toISOString().slice(0, 7) + "-01"
  );
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!entityId) { setError(t("Sélectionnez un véhicule.")); return; }
    const amountErr = validateDecimalInput(amount, { required: true, min: 0, label: "Montant" });
    if (amountErr) { setError(amountErr); return; }
    setLoading(true);
    try {
      await createBudgetOfflineAware({ scope, entityId, amount: parseDecimalInput(amount)!, budgetMonth, notes: notes || undefined });
      setOpen(false);
      setEntityId(""); setAmount(""); setNotes("");
      onCreated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("Erreur lors de la création"));
    } finally { setLoading(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4 mr-1" />{t("Budget de véhicule")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t("Budget mensuel d'un véhicule")}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <p className="text-xs text-muted-foreground">
            {t("Répartissez l'enveloppe mensuelle de la flotte entre ses véhicules : le total ne peut pas la dépasser.")}
          </p>
          <div className="space-y-2">
            <Label>{t("Véhicule")} *</Label>
            <select value={entityId} onChange={e => setEntityId(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">{t("-- Sélectionner --")}</option>
              {vehicles.map(v => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("Mois *")}</Label>
              <Input type="month" value={budgetMonth.slice(0, 7)}
                onChange={e => setBudgetMonth(e.target.value + "-01")} />
            </div>
            <div className="space-y-2">
              <Label>{t("Montant (FCFA) *")}</Label>
              <NumericInput mode="decimal" placeholder="500000" value={amount}
                onValueChange={setAmount} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Notes</Label>
            <Input placeholder={t("Budget carburant mensuel...")} value={notes}
              onChange={e => setNotes(e.target.value)} />
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t("Annuler")}</Button>
            <Button type="submit" disabled={loading}>{loading ? t("Création…") : t("Créer")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Dialog création dépense ───────────────────────────────────────────────────

function CreateExpenseDialog({
  vehicles,
  onCreated,
}: {
  vehicles: { id: string; licensePlate: string }[];
  onCreated: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [expenseType, setExpenseType] = useState<ExpenseType>("TOLL");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 16));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!vehicleId) { setError(t("Véhicule obligatoire.")); return; }
    if (expenseType === "OTHER" && !description.trim()) { setError(t("Décrivez la dépense (nature, lieu) pour une dépense « Autre ».")); return; }
    const amountErr = validateDecimalInput(amount, { required: true, min: 0, label: "Montant" });
    if (amountErr) { setError(amountErr); return; }
    setLoading(true);
    try {
      // Le justificatif est téléversé d'abord ; il peut aussi être joint plus tard.
      const uploaded = receipt ? await apiUploadFile(receipt, "expense-receipt") : null;
      await createExpenseOfflineAware({
        vehicleId,
        expenseType,
        amount: parseDecimalInput(amount)!,
        description: description || undefined,
        expenseDate: expenseDate || undefined,
        receiptUrl: uploaded?.fileUrl,
        receiptName: uploaded?.originalName,
        receiptMime: uploaded?.mimeType,
      });
      setOpen(false);
      setVehicleId(""); setAmount(""); setDescription(""); setReceipt(null);
      onCreated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("Erreur lors de la création"));
    } finally { setLoading(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary"><Plus className="h-4 w-4 mr-1" />{t("Nouvelle dépense")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t("Enregistrer une dépense manuelle")}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label>{t("Véhicule *")}</Label>
            <select value={vehicleId} onChange={e => setVehicleId(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">{t("-- Sélectionner un véhicule --")}</option>
              {vehicles.map(v => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("Type *")}</Label>
              <select value={expenseType} onChange={e => setExpenseType(e.target.value as ExpenseType)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                {MANUAL_EXPENSE_TYPES.map(type => (
                  <option key={type} value={type}>{t(EXPENSE_TYPE_LABELS[type])}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>{t("Montant (FCFA) *")}</Label>
              <NumericInput mode="decimal" placeholder="15000" value={amount}
                onValueChange={setAmount} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Date</Label>
            <Input type="datetime-local" value={expenseDate}
              onChange={e => setExpenseDate(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>{t("Description")}</Label>
            <Input placeholder={t("Péage autoroute A1...")} value={description}
              onChange={e => setDescription(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>{t("Justificatif (photo ou PDF)")}</Label>
            <Input type="file" accept="image/*,application/pdf" onChange={e => setReceipt(e.target.files?.[0] ?? null)} />
            <p className="text-xs text-muted-foreground">
              {t("Exigé pour l'approbation ; il peut être joint plus tard. Carburant, maintenance et incidents sont comptés depuis leur opération.")}
            </p>
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t("Annuler")}</Button>
            <Button type="submit" disabled={loading}>{loading ? t("Enregistrement…") : t("Enregistrer")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Onglet Dépenses ───────────────────────────────────────────────────────────

function ExpensesTab({
  expenses,
  loading,
  error,
  vehicles,
  onRefetch,
  tripCodes,
  initialTripId,
}: {
  expenses: ExpenseResponse[];
  loading: boolean;
  error: string | null;
  vehicles: { id: string; licensePlate: string }[];
  onRefetch: () => void;
  /** Code de chaque trajet connu (id → TRJ-…), pour la colonne « Trajet ». */
  tripCodes: Map<string, string>;
  /** Trajet demandé par l'URL (?tripId=), depuis la fiche du trajet. */
  initialTripId: string | null;
}) {
  const { t } = useLang();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<string>("ALL");
  // ALL, LINKED (rattachés à un trajet), NONE (sans trajet) ou l'id d'un trajet précis.
  const [filterTrip, setFilterTrip] = useState<string>(initialTripId ?? "ALL");
  useEffect(() => {
    if (initialTripId) setFilterTrip(initialTripId);
  }, [initialTripId]);

  const filtered = useMemo(() => {
    return expenses.filter(e => {
      const matchSearch = !search ||
        (e.vehicleRegistration ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (e.description ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (e.driverFullName ?? "").toLowerCase().includes(search.toLowerCase());
      const matchStatus = filterStatus === "ALL" || e.status === filterStatus;
      const matchType = filterType === "ALL" || e.expenseType === filterType;
      const matchTrip =
        filterTrip === "ALL" ||
        (filterTrip === "LINKED" ? Boolean(e.tripId) : filterTrip === "NONE" ? !e.tripId : e.tripId === filterTrip);
      return matchSearch && matchStatus && matchType && matchTrip;
    });
  }, [expenses, search, filterStatus, filterType, filterTrip]);
  const specificTrip = filterTrip !== "ALL" && filterTrip !== "LINKED" && filterTrip !== "NONE" ? filterTrip : null;

  const pendingCount = expenses.filter(e => e.status === "PENDING").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9 w-56" placeholder={t("Véhicule, description…")}
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
            className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="ALL">{t("Tous statuts")}</option>
            <option value="PENDING">{t("En attente")}</option>
            <option value="APPROVED">{t("Approuvées")}</option>
            <option value="REJECTED">{t("Rejetées")}</option>
          </select>
          <select value={filterType} onChange={e => setFilterType(e.target.value)}
            className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="ALL">{t("Tous types")}</option>
            {(Object.keys(EXPENSE_TYPE_LABELS) as ExpenseType[]).map(t => (
              <option key={t} value={t}>{EXPENSE_TYPE_LABELS[t]}</option>
            ))}
          </select>
          {specificTrip ? (
            <Badge variant="outline" className="gap-1.5 self-center py-1">
              <Route className="h-3.5 w-3.5" />
              {t("Trajet")} {tripCodes.get(specificTrip) ?? specificTrip.slice(0, 8)}
              <button type="button" aria-label={t("Retirer le filtre")} onClick={() => setFilterTrip("ALL")}>
                <X className="h-3.5 w-3.5" />
              </button>
            </Badge>
          ) : (
            <select value={filterTrip} onChange={e => setFilterTrip(e.target.value)}
              aria-label={t("Trajet")}
              className="rounded-md border bg-background px-3 py-2 text-sm">
              <option value="ALL">{t("Avec ou sans trajet")}</option>
              <option value="LINKED">{t("Rattachées à un trajet")}</option>
              <option value="NONE">{t("Sans trajet")}</option>
            </select>
          )}
        </div>
        <div className="flex items-center gap-3">
          {pendingCount > 0 && (
            <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">
              {pendingCount} {t("en attente")}
            </Badge>
          )}
          <CreateExpenseDialog vehicles={vehicles} onCreated={onRefetch} />
        </div>
      </div>

      <DataGate loading={loading} error={error} empty={filtered.length === 0}>
        <div className="rounded-lg border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">{t("Type")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">{t("Véhicule")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">{t("Description")}</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">{t("Montant")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Date</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">{t("Statut")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">{t("Source")}</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">{t("Trajet")}</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(exp => (
                <tr key={exp.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${EXPENSE_TYPE_COLORS[exp.expenseType]}`}>
                      {t(EXPENSE_TYPE_LABELS[exp.expenseType])}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {exp.vehicleRegistration ?? "-"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-w-[200px] truncate">
                    {exp.description ?? "-"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {fmt(exp.amount)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                    {new Date(exp.expenseDate).toLocaleDateString(appLocale())}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {statusIcon(exp.status)}
                      <span className="text-xs">{t(statusLabel(exp.status))}</span>
                      <ExpenseSyncBadge entityId={exp.id} />
                    </div>
                    {exp.overBudget && exp.status !== "REJECTED" && (
                      <span className="mt-1 inline-block rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                        {t("Dépassement de budget")}
                      </span>
                    )}
                    {exp.status === "REJECTED" && exp.rejectionReason && (
                      <p className="mt-1 max-w-[12rem] truncate text-[10px] text-muted-foreground" title={exp.rejectionReason}>
                        {exp.rejectionReason}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs ${exp.sourceType === "AUTO" ? "text-muted-foreground" : "text-blue-600"}`}>
                      {exp.sourceType === "AUTO" ? t("Auto") : t("Manuel")}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {exp.tripId ? (
                      <Link href={`/dashboard/manager/trips/${exp.tripId}`}
                        className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline">
                        <Route className="h-3.5 w-3.5" />
                        {tripCodes.get(exp.tripId) ?? t("Voir le trajet")}
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <ExpenseActions expense={exp} onChanged={onRefetch} />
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

// ── Composant principal ───────────────────────────────────────────────────────

export function BudgetPage() {
  const { t } = useLang();
  // Onglet ouvert depuis une notification (?tab=expenses) : lu côté client, sans Suspense.
  const [tab, setTab] = useState("budgets");
  const [tripFilter, setTripFilter] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const requested = query.get("tab");
    if (requested === "expenses" || requested === "tracking" || requested === "budgets") setTab(requested);
    // Depuis la fiche d'un trajet : ses frais, dans l'onglet des dépenses.
    const tripId = query.get("tripId");
    if (tripId) {
      setTripFilter(tripId);
      setTab("expenses");
    }
  }, []);
  const { data: trips } = useManagerTrips();
  const tripCodes = useMemo(
    () => new Map((trips ?? []).filter((tr) => tr.tripCode).map((tr) => [tr.id, tr.tripCode as string] as const)),
    [trips]
  );
  const { data: budgets, loading: bLoading, error: bError, refetch: reBudgets } =
    useManagerBudgets();
  const { data: expenses, loading: eLoading, error: eError, refetch: reExpenses } =
    useManagerExpenses();
  const { data: summary } = useApiQuery(fetchExpenseSummary, []);
  const { data: fleets } = useManagerFleets();
  const { data: vehicles } = useManagerVehicles();
  const { fleetId: scopeFleet } = useFleetScope();

  // Map id → name pour affichage dans les cartes budget
  const fleetMap = useMemo(() => {
    const m = new Map<string, string>();
    (fleets ?? []).forEach(f => m.set(f.id, f.name));
    return m;
  }, [fleets]);

  // Flotte de travail : enveloppes de la flotte, budgets de ses véhicules, dépenses de la flotte.
  const scoped = useMemo(() => {
    const fleetOfVehicle = new Map((vehicles ?? []).map((v) => [v.id, v.fleetId] as const));
    const inScope = (fleetId: string | null | undefined) => !scopeFleet || fleetId === scopeFleet;
    const scopedBudgets = (budgets ?? []).filter((b) => inScope(b.scope === "FLEET" ? b.entityId : fleetOfVehicle.get(b.entityId)));
    const scopedExpenses = (expenses ?? []).filter((e) => inScope(e.fleetId));
    return { budgets: scopedBudgets, expenses: scopedExpenses };
  }, [budgets, expenses, vehicles, scopeFleet]);
  const shownSummary = useMemo(() => {
    if (!scopeFleet || !summary) return summary;
    const approved = scoped.expenses.filter((e) => e.status === "APPROVED");
    const sum = (type: string) => approved.filter((e) => e.expenseType === type).reduce((s, e) => s + e.amount, 0);
    return {
      ...summary,
      fuel: sum("FUEL"), maintenance: sum("MAINTENANCE"), incident: sum("INCIDENT"), fine: sum("FINE"), toll: sum("TOLL"),
      parking: sum("PARKING"), meal: sum("MEAL"), lodging: sum("LODGING"), other: sum("OTHER"),
      total: approved.reduce((s, e) => s + e.amount, 0),
    };
  }, [scopeFleet, summary, scoped.expenses]);

  const vehicleMap = useMemo(() => {
    const m = new Map<string, string>();
    (vehicles ?? []).forEach(v => m.set(v.id, v.licensePlate));
    return m;
  }, [vehicles]);

  const vehicleList = useMemo(() =>
    (vehicles ?? []).map(v => ({ id: v.id, licensePlate: v.licensePlate })),
    [vehicles]
  );

  async function handleRecalc(id: string) {
    await recalculateBudgetOfflineAware(id);
    reBudgets();
  }

  async function handleDeleteBudget(id: string) {
    if (!confirm(t("Supprimer ce budget ?"))) return;
    await deleteBudgetOfflineAware(id);
    reBudgets();
  }

  // Mois en cours, enveloppes de flotte seules : les budgets de véhicules en sont une répartition,
  // les additionner comptait deux fois le même argent.
  const thisMonth = localDay().slice(0, 7);
  const monthBudgets = scoped.budgets.filter(b => b.budgetMonth.slice(0, 7) === thisMonth);
  const envelopes = monthBudgets.filter(b => b.scope === "FLEET");
  const totalBudget = envelopes.reduce((s, b) => s + b.amount, 0);
  const totalConsumed = envelopes.reduce((s, b) => s + b.consumed, 0);
  const exceeded = monthBudgets.filter(b => b.exceeded).length;
  const pendingExpenses = scoped.expenses.filter(e => e.status === "PENDING").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Dépenses & Budget")}
        description={t("Suivez l'enveloppe de vos flottes, répartissez-la par véhicule et validez les dépenses de vos chauffeurs.")}>
        <div className="flex gap-2">
          <CreateBudgetDialog
            vehicles={vehicleList}
            onCreated={reBudgets}
          />
        </div>
      </PageHeader>
      <FleetScopeNotice />

      {/* KPIs synthèse */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-blue-100 p-2.5"><Wallet className="h-5 w-5 text-blue-600" /></div>
              <div>
                <p className="text-xs text-muted-foreground">{t("Enveloppes du mois")}</p>
                <p className="font-bold text-lg leading-tight">{fmt(totalBudget)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-orange-100 p-2.5"><TrendingDown className="h-5 w-5 text-orange-500" /></div>
              <div>
                <p className="text-xs text-muted-foreground">{t("Consommé")}</p>
                <p className="font-bold text-lg leading-tight">{fmt(totalConsumed)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-red-100 p-2.5"><AlertTriangle className="h-5 w-5 text-red-500" /></div>
              <div>
                <p className="text-xs text-muted-foreground">{t("Budgets dépassés")}</p>
                <p className="font-bold text-lg leading-tight">{exceeded}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-yellow-100 p-2.5"><Clock className="h-5 w-5 text-yellow-500" /></div>
              <div>
                <p className="text-xs text-muted-foreground">{t("Dépenses en attente")}</p>
                <p className="font-bold text-lg leading-tight">{pendingExpenses}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Récapitulatif dépenses par type */}
      {shownSummary && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4" /> {t("Répartition des dépenses approuvées")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
              {([
                ["FUEL", shownSummary.fuel],
                ["MAINTENANCE", shownSummary.maintenance],
                ["INCIDENT", shownSummary.incident],
                ["FINE", shownSummary.fine],
                ["TOLL", shownSummary.toll],
                ["PARKING", shownSummary.parking ?? 0],
                ["MEAL", shownSummary.meal ?? 0],
                ["LODGING", shownSummary.lodging ?? 0],
                ["OTHER", shownSummary.other],
              ] as [ExpenseType, number][])
                // Les nouveaux types n'apparaissent que s'ils ont servi, pour garder la grille lisible.
                .filter(([type, val]) => val > 0 || !["PARKING", "MEAL", "LODGING"].includes(type))
                .map(([type, val]) => (
                <div key={type} className="text-center">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${EXPENSE_TYPE_COLORS[type]}`}>
                    {t(EXPENSE_TYPE_LABELS[type])}
                  </span>
                  <p className="mt-1 text-sm font-semibold">{fmt(val)}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t flex justify-between items-center">
              <span className="text-sm text-muted-foreground">{t("Total dépenses approuvées")}</span>
              <span className="font-bold text-base">{fmt(shownSummary.total)}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Onglets Budgets / Dépenses */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="tracking" className="flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4" /> {t("Suivi")}
          </TabsTrigger>
          <TabsTrigger value="budgets" className="flex items-center gap-1.5">
            <Wallet className="h-4 w-4" /> {t("Budgets")}
            {scoped.budgets.length > 0 && (
              <span className="ml-1 rounded-full bg-muted px-1.5 text-xs">{scoped.budgets.length}</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="expenses" className="flex items-center gap-1.5">
            <TrendingDown className="h-4 w-4" /> {t("Dépenses")}
            {pendingExpenses > 0 && (
              <span className="ml-1 rounded-full bg-yellow-200 text-yellow-800 px-1.5 text-xs">{pendingExpenses}</span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tracking" className="mt-4">
          <BudgetTrackingPanel />
        </TabsContent>

        <TabsContent value="budgets" className="mt-4">
          <DataGate loading={bLoading} error={bError} empty={scoped.budgets.length === 0}>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {scoped.budgets.map(b => (
                <BudgetCard
                  key={b.id}
                  budget={b}
                  entityName={
                    b.scope === "FLEET"
                      ? (fleetMap.get(b.entityId) ?? b.entityId.slice(0, 8))
                      : (vehicleMap.get(b.entityId) ?? b.entityId.slice(0, 8))
                  }
                  onRecalc={handleRecalc}
                  onDelete={handleDeleteBudget}
                />
              ))}
            </div>
          </DataGate>
        </TabsContent>

        <TabsContent value="expenses" className="mt-4">
          <ExpensesTab
            expenses={scoped.expenses}
            loading={eLoading}
            error={eError}
            vehicles={vehicleList}
            onRefetch={reExpenses}
            tripCodes={tripCodes}
            initialTripId={tripFilter}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
