"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, Download, FileText, Flag, Paperclip, PencilLine, PlusCircle, ShieldAlert, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchBudgetLedger } from "@/lib/api/manager";
import type { BudgetLedger, BudgetLedgerEntry, BudgetLedgerOpenExpense } from "@/lib/api/types/manager";
import { openSecureFile } from "@/lib/files/secure-file";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

const money = (v: number | null | undefined) => (v == null ? "—" : `${Number(v).toLocaleString()} XAF`);
const when = (v: string | null | undefined) => (v ? v.replace("T", " ").slice(0, 16) : "—");

const EVENT_LABEL: Record<string, string> = {
  CREATED: "Budget créé",
  AMOUNT_CHANGED: "Montant modifié",
  DELETED: "Budget supprimé",
  THRESHOLD_80: "Seuil de 80 % franchi",
  THRESHOLD_100: "Budget dépassé",
  RECOVERED: "Retour sous le seuil",
};

function EntryIcon({ kind }: { kind: string }) {
  const className = "h-4 w-4 shrink-0 text-muted-foreground";
  if (kind === "EXPENSE") return <ArrowDownRight className={className} aria-hidden="true" />;
  if (kind === "CREATED") return <PlusCircle className={className} aria-hidden="true" />;
  if (kind === "AMOUNT_CHANGED") return <PencilLine className={className} aria-hidden="true" />;
  if (kind === "DELETED") return <Trash2 className={className} aria-hidden="true" />;
  if (kind === "THRESHOLD_100") return <ShieldAlert className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />;
  return <Flag className={kind === "THRESHOLD_80" ? "h-4 w-4 shrink-0 text-warning" : className} aria-hidden="true" />;
}

function toCsv(ledger: BudgetLedger) {
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const header = ["Date", "Mouvement", "Montant", "Plafond", "Consommé", "Solde", "Type", "Description", "Véhicule", "Chauffeur", "Déposée par", "Validée par", "Validée le"];
  const rows = ledger.entries.map((e) => [
    when(e.at), e.kind === "EXPENSE" ? "Dépense" : EVENT_LABEL[e.kind] ?? e.kind, e.amount, e.budgetAfter, e.consumedAfter, e.remainingAfter,
    e.expenseType, e.description ?? e.note, e.vehiclePlate, e.driverName, e.submittedBy ?? e.actor, e.validatedBy, when(e.validatedAt),
  ]);
  return [header, ...rows].map((r) => r.map(cell).join(";")).join("\n");
}

function OpenList({ title, items, reason }: { title: string; items: BudgetLedgerOpenExpense[]; reason?: boolean }) {
  const { t } = useLang();
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <ul className="space-y-1 text-sm">
        {items.map((x) => (
          <li key={x.id} className="flex flex-wrap justify-between gap-2 border-b pb-1">
            <span>
              {codeLabel(x.type)} · {x.vehiclePlate ?? "—"} · {x.driverName ?? x.submittedBy ?? "—"} · {when(x.date)}
              {reason && x.rejectionReason ? <span className="block text-xs text-muted-foreground">{t("Motif")} : {x.rejectionReason}</span> : null}
            </span>
            <span className="font-medium">{money(x.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EntryRow({ entry }: { entry: BudgetLedgerEntry }) {
  const { t } = useLang();
  const isExpense = entry.kind === "EXPENSE";
  return (
    <tr className="border-t align-top">
      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{when(entry.at)}</td>
      <td className="px-3 py-2">
        <span className="flex items-start gap-2">
          <EntryIcon kind={entry.kind} />
          <span className="min-w-0">
            <span className="font-medium">
              {isExpense ? codeLabel(entry.expenseType ?? "") : t(EVENT_LABEL[entry.kind] ?? entry.kind)}
            </span>
            {isExpense && entry.overBudget ? <Badge variant="destructive" className="ml-2 text-[10px]">{t("Hors budget")}</Badge> : null}
            {isExpense && entry.source === "AUTO" ? <Badge variant="muted" className="ml-2 text-[10px]">{t("Automatique")}</Badge> : null}
            <span className="block text-xs text-muted-foreground">
              {isExpense
                ? [entry.vehiclePlate, entry.driverName, entry.description].filter(Boolean).join(" · ")
                : entry.kind === "AMOUNT_CHANGED"
                  ? `${money(entry.oldAmount)} → ${money(entry.amount)}`
                  : entry.kind === "CREATED"
                    ? money(entry.amount)
                    : entry.note}
            </span>
            <span className="block text-xs text-muted-foreground">
              {isExpense
                ? [
                    entry.submittedBy && `${t("Déposée par")} ${entry.submittedBy}`,
                    entry.validatedBy && `${t("validée par")} ${entry.validatedBy} (${when(entry.validatedAt)})`,
                  ].filter(Boolean).join(", ")
                : entry.actor ?? (entry.kind.startsWith("THRESHOLD") || entry.kind === "RECOVERED" ? "" : t("Automatique"))}
            </span>
          </span>
        </span>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right font-medium">{isExpense ? `− ${money(entry.amount)}` : ""}</td>
      <td className={`whitespace-nowrap px-3 py-2 text-right ${entry.remainingAfter < 0 ? "font-medium text-destructive" : ""}`}>
        {money(entry.remainingAfter)}
      </td>
      <td className="px-2 py-2 text-right">
        {entry.receiptUrl && (
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            aria-label={t("Ouvrir le justificatif")}
            title={t("Ouvrir le justificatif")}
            onClick={() => void openSecureFile(entry.receiptUrl).catch(() => undefined)}
          >
            <Paperclip className="h-3.5 w-3.5" />
          </Button>
        )}
      </td>
    </tr>
  );
}

/** Grand livre d'un budget : chaque mouvement avec le solde après coup. */
export function BudgetLedgerDialog({ budgetId, onClose }: { budgetId: string | null; onClose: () => void }) {
  const { t } = useLang();
  const [ledger, setLedger] = useState<BudgetLedger | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!budgetId) return;
    setLedger(null);
    setError(null);
    fetchBudgetLedger(budgetId).then(setLedger).catch((e) => setError(e instanceof Error ? e.message : t("Action impossible.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgetId]);

  function exportCsv() {
    if (!ledger) return;
    const blob = new Blob(["﻿" + toCsv(ledger)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `grand-livre-${ledger.entityName ?? ledger.budgetId}-${ledger.month.slice(0, 7)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open={budgetId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
            {t("Grand livre")}{ledger ? ` — ${ledger.entityName ?? ""} (${ledger.month.slice(0, 7)})` : ""}
          </DialogTitle>
          {ledger && (
            <DialogDescription>
              {t("Plafond")} {money(ledger.amount)} · {t("Consommé")} {money(ledger.consumed)} · {t("Solde")} {money(ledger.remaining)}
            </DialogDescription>
          )}
        </DialogHeader>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {ledger && (
          <div className="space-y-5">
            <div className="flex justify-end">
              <Button size="sm" variant="outline" className="gap-2" onClick={exportCsv}>
                <Download className="h-4 w-4" /> {t("Exporter en CSV")}
              </Button>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-2">{t("Date")}</th>
                    <th className="px-3 py-2">{t("Mouvement")}</th>
                    <th className="px-3 py-2 text-right">{t("Montant")}</th>
                    <th className="px-3 py-2 text-right">{t("Solde")}</th>
                    <th className="px-2 py-2" aria-label={t("Justificatif")} />
                  </tr>
                </thead>
                <tbody>
                  {ledger.entries.map((e, i) => <EntryRow key={`${e.at}-${i}`} entry={e} />)}
                </tbody>
              </table>
            </div>
            <OpenList title={t("En attente de validation (hors solde)")} items={ledger.pending} />
            <OpenList title={t("Dépenses rejetées")} items={ledger.rejected} reason />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
