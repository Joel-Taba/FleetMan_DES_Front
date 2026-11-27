"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Plus, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SectionCard } from "./DashboardKit";
import { ExpenseActions } from "./ExpenseActions";
import { useApiQuery } from "@/hooks/use-api-query";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import type { ApiTrip, ExpenseType } from "@/lib/api/types/manager";
import { codeLabel } from "@/lib/labels";
import { appLocale } from "@/lib/i18n-messages";
import { useLang } from "@/lib/i18n";
import { parseDecimalInput, validateDecimalInput } from "@/lib/numeric-input";
import { createTripExpenseOfflineAware, fetchTripExpenses } from "@/lib/trips/trip-expenses-api";
import {
  TRIP_EXPENSE_TYPES,
  tripExpenseBlocker,
  tripExpenseDateError,
  tripWindow,
  type TripExpensesResponse,
} from "@/lib/trips/trip-expenses";

function fmt(n: number | null | undefined) {
  const safe = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat(appLocale()).format(Math.round(safe)) + " FCFA";
}

function localInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const STATUS_VARIANT: Record<string, "success" | "warning" | "destructive"> = {
  APPROVED: "success",
  PENDING: "warning",
  REJECTED: "destructive",
};

/** Carte « Frais du trajet » de la fiche trajet : liste, totaux, ajout et validation. */
export function TripExpensesCard({ trip }: { trip: ApiTrip }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  // Pas de frais sur un trajet planifié : la carte n'apparaît qu'une fois le trajet parti.
  const started = !["SCHEDULED"].includes(trip.status);
  const { data, refetch } = useApiQuery(
    () => (started ? fetchTripExpenses(trip.id).catch(() => null as TripExpensesResponse | null) : Promise.resolve(null)),
    [trip.id, trip.status, started]
  );
  if (!started) return null;
  const blocker = tripExpenseBlocker(tripWindow(trip));
  const canDeclare = data ? data.canDeclare : blocker == null;
  const expenses = data?.expenses ?? [];
  const totals = data?.totals;

  return (
    <SectionCard
      title={t("Frais du trajet")}
      description={
        data?.declarableUntil && canDeclare
          ? `${t("Déclarables jusqu'au")} ${new Date(data.declarableUntil).toLocaleString(appLocale())}`
          : undefined
      }
      icon={Receipt}
      flush
      action={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" className="gap-1.5" asChild>
            <Link href={`/dashboard/manager/budget?tab=expenses&tripId=${encodeURIComponent(trip.id)}`}>
              <ExternalLink className="h-4 w-4" />
              {t("Dans les dépenses")}
            </Link>
          </Button>
          {canDeclare && (
            <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("Ajouter un frais")}
            </Button>
          )}
        </div>
      }
    >
      {totals && totals.count > 0 && (
        <div className="grid gap-3 border-b border-border/60 px-5 pb-4 sm:grid-cols-4">
          <Amount label={t("Approuvé")} value={fmt(totals.approved)} />
          <Amount label={t("En attente")} value={fmt(totals.pending)} />
          <Amount label={t("Rejeté")} value={fmt(totals.rejected)} muted />
          <Amount
            label={t("Carburant consommé")}
            value={data?.fuelConsumedLiters != null ? `${data.fuelConsumedLiters} L` : "-"}
          />
          <div className="flex flex-wrap gap-2 sm:col-span-4">
            {Object.entries(data?.byType ?? {}).map(([type, a]) => (
              <Badge key={type} variant="outline" className="gap-1">
                {t(codeLabel(type))} : {fmt(a.committed)}
                {a.rejected > 0 ? ` (${t("rejeté")} ${fmt(a.rejected)})` : ""}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {expenses.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          {canDeclare ? t("Aucun frais rattaché à ce trajet pour l'instant.") : t(blocker ?? "Aucun frais rattaché à ce trajet.")}
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {expenses.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{t(codeLabel(e.expenseType))}</span>
                <span className="ml-2 font-semibold">{fmt(e.amount)}</span>
                <Badge variant={STATUS_VARIANT[e.status] ?? "outline"} className="ml-2">{t(codeLabel(e.status))}</Badge>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {new Date(e.expenseDate).toLocaleString(appLocale())}
                  {e.driverFullName ? ` · ${e.driverFullName}` : ""}
                  {e.description ? ` · ${e.description}` : ""}
                  {e.status === "REJECTED" && e.rejectionReason ? ` · ${e.rejectionReason}` : ""}
                </span>
              </span>
              <ExpenseActions expense={e} onChanged={() => void refetch()} />
            </li>
          ))}
        </ul>
      )}
      <TripExpenseDialog trip={trip} open={open} onOpenChange={setOpen} onCreated={() => void refetch()} />
    </SectionCard>
  );
}

function Amount({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={muted ? "text-sm text-muted-foreground" : "text-sm font-semibold"}>{value}</p>
    </div>
  );
}

function TripExpenseDialog({
  trip,
  open,
  onOpenChange,
  onCreated,
}: {
  trip: ApiTrip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const { t } = useLang();
  const [type, setType] = useState<ExpenseType>("TOLL");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => localInput(new Date()));
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amountErr = validateDecimalInput(amount, { required: true, min: 0, label: "Montant" });
    if (amountErr) return setError(amountErr);
    if (type === "OTHER" && !description.trim()) return setError(t("Décrivez la dépense (nature, lieu) pour une dépense « Autre »."));
    const dateErr = tripExpenseDateError(tripWindow(trip), new Date(date));
    if (dateErr) return setError(t(dateErr));
    setBusy(true);
    try {
      const uploaded = receipt ? await apiUploadFile(receipt, "expense-receipt") : null;
      await createTripExpenseOfflineAware(trip, {
        expenseType: type,
        amount: parseDecimalInput(amount)!,
        description: description.trim() || undefined,
        expenseDate: date,
        receiptUrl: uploaded?.fileUrl,
        receiptName: uploaded?.originalName,
        receiptMime: uploaded?.mimeType,
      });
      onOpenChange(false);
      setAmount("");
      setDescription("");
      setReceipt(null);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Ajouter un frais au trajet")} {trip.tripCode ?? ""}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="trip-expense-type">{t("Type *")}</Label>
              <select
                id="trip-expense-type"
                value={type}
                onChange={(e) => setType(e.target.value as ExpenseType)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                {TRIP_EXPENSE_TYPES.map((x) => (
                  <option key={x} value={x}>{t(codeLabel(x))}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>{t("Montant (FCFA) *")}</Label>
              <NumericInput mode="decimal" placeholder="1500" value={amount} onValueChange={setAmount} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trip-expense-date">{t("Date du frais")}</Label>
            <Input id="trip-expense-date" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trip-expense-desc">{t("Description")}</Label>
            <Input id="trip-expense-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trip-expense-receipt">{t("Justificatif (photo ou PDF)")}</Label>
            <Input
              id="trip-expense-receipt"
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
            />
            <p className="text-xs text-muted-foreground">
              {t("Le frais est rattaché au trajet et à son véhicule. Justificatif exigé pour l'approuver.")}
            </p>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>{t("Annuler")}</Button>
            <Button type="submit" disabled={busy}>{busy ? t("Enregistrement…") : t("Enregistrer")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
