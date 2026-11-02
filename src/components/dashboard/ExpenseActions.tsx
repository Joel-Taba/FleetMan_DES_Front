"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Paperclip, Upload, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import { approveExpense, attachExpenseReceipt, rejectExpense } from "@/lib/api/manager";
import type { ExpenseResponse } from "@/lib/api/types/manager";
import { openSecureFile } from "@/lib/files/secure-file";
import { getCurrentUser } from "@/lib/auth/session";
import { useLang } from "@/lib/i18n";

/**
 * Justificatif et validation d'une dépense (même règle que le backend, ExpenseService) :
 * justificatif exigé pour approuver une dépense manuelle, personne ne valide sa propre
 * dépense, et une dépense de niveau administrateur n'est validée que par l'admin.
 */
export function ExpenseActions({ expense, onChanged }: { expense: ExpenseResponse; onChanged: () => void }) {
  const { t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);
  const user = getCurrentUser();
  const isAdmin = user?.roles?.includes("FLEET_ADMIN") ?? false;
  const mine = !!user?.id && user.id === expense.createdBy;
  const manual = expense.sourceType === "MANUAL";
  const pending = expense.status === "PENDING";
  const needsAdmin = expense.approvalLevel === "ADMIN";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setRejectOpen(false);
      setReason("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Opération impossible."));
      // Une escalade vers l'administrateur a pu être enregistrée : on rafraîchit.
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File | null) {
    if (!file) return;
    await run(async () => {
      const uploaded = await apiUploadFile(file, "expense-receipt");
      await attachExpenseReceipt(expense.id, {
        fileUrl: uploaded.fileUrl,
        fileName: uploaded.originalName,
        mimeType: uploaded.mimeType,
      });
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-1">
        {expense.receiptUrl ? (
          <Tooltip label={expense.receiptName ?? t("Justificatif")}>
            <button
              type="button"
              className="rounded-full p-1.5 text-primary hover:bg-muted"
              aria-label={t("Voir le justificatif")}
              onClick={() => void openSecureFile(expense.receiptUrl)}
            >
              <Paperclip className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        ) : (
          manual && pending && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => void upload(e.target.files?.[0] ?? null)}
              />
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Upload className="mr-1 h-3.5 w-3.5" /> {t("Justificatif")}
              </Button>
            </>
          )
        )}
        {pending && mine && <span className="text-xs text-muted-foreground">{t("Saisie par vous")}</span>}
        {pending && !mine && needsAdmin && !isAdmin && (
          <Badge variant="warning" className="text-[10px]">{t("Validation admin")}</Badge>
        )}
        {pending && !mine && (!needsAdmin || isAdmin) && (
          <>
            <Tooltip label={manual && !expense.receiptUrl ? t("Justificatif requis") : t("Approuver")}>
              <span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-green-600 hover:text-green-800"
                  disabled={busy || (manual && !expense.receiptUrl)}
                  aria-label={t("Approuver")}
                  onClick={() => void run(() => approveExpense(expense.id))}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </Button>
              </span>
            </Tooltip>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-red-500 hover:text-red-700"
              disabled={busy}
              aria-label={t("Rejeter")}
              onClick={() => setRejectOpen(true)}
            >
              <XCircle className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      </div>
      {error && <p className="max-w-[16rem] text-right text-xs text-destructive">{error}</p>}

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t("Rejeter la dépense")}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Label>{t("Motif de rejet *")}</Label>
            <Input placeholder={t("Justificatif illisible, montant non conforme…")} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejectOpen(false)}>{t("Annuler")}</Button>
              <Button variant="destructive" disabled={!reason.trim() || busy} onClick={() => void run(() => rejectExpense(expense.id, reason.trim()))}>
                {t("Rejeter")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
