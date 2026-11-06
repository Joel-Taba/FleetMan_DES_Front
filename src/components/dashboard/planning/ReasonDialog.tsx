"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLang } from "@/lib/i18n";
import { errorMessage } from "./planning-utils";

/** Confirmation d'une action sur un poste, avec motif (obligatoire quand le planning est publié). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  reasonRequired,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  reasonRequired: boolean;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (reason: string | undefined) => Promise<void>;
}) {
  const { t } = useLang();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
    }
  }, [open]);

  async function confirm() {
    if (reasonRequired && !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim() || undefined);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Action impossible.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="action-reason">
            {reasonRequired ? t("Motif (obligatoire, transmis au chauffeur)") : t("Motif (facultatif)")}
          </Label>
          <Textarea id="action-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Retour")}</Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy || (reasonRequired && !reason.trim())}
            onClick={() => void confirm()}
          >
            {busy ? t("Patientez…") : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
