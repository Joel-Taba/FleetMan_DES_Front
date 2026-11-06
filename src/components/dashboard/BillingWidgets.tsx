"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PAYMENT_METHODS,
  cancelOrderAsAdmin,
  recordOrderPayment,
  type BillingOrder,
  type CompanyState,
} from "@/lib/api/billing";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import { codeLabel } from "@/lib/labels";

const STATE_VARIANT: Record<CompanyState, "success" | "warning" | "destructive" | "muted" | "default"> = {
  ACTIVE: "success",
  FREE: "muted",
  PENDING: "default",
  EXPIRING: "warning",
  GRACE: "warning",
  EXPIRED: "destructive",
  SUSPENDED: "destructive",
};

export function CompanyStateBadge({ state }: { state: CompanyState }) {
  return <Badge variant={STATE_VARIANT[state]}>{codeLabel(state, "companyState")}</Badge>;
}

export function formatDate(value: string | null | undefined) {
  return value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(appLocale()) : "-";
}

export function formatDateTimeShort(value: string | null | undefined) {
  return value
    ? new Date(value).toLocaleString(appLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "-";
}

export function orderVariant(status: string): "success" | "warning" | "muted" | "destructive" {
  if (status === "PAID") return "success";
  if (status === "PENDING") return "warning";
  if (status === "FAILED") return "destructive";
  return "muted";
}

/** Fenêtre d'une opération qui exige un motif (tracé dans le journal). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  placeholder,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  placeholder?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { t } = useLang();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      setReason("");
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        <div className="space-y-1.5">
          <Label htmlFor="op-reason">{t("Motif")} *</Label>
          <Textarea id="op-reason" rows={3} value={reason} placeholder={placeholder} onChange={(e) => setReason(e.target.value)} />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Annuler")}</Button>
          <Button variant={destructive ? "destructive" : "default"} disabled={saving || !reason.trim()} onClick={() => void submit()}>
            {saving ? t("Enregistrement…") : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Règlement reçu hors ligne ; l'abonnement est prolongé à la confirmation. */
export function RecordPaymentDialog({
  order,
  onClose,
  onDone,
}: {
  order: BillingOrder | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useLang();
  const [method, setMethod] = useState<string>("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!order) return;
    setSaving(true);
    setError(null);
    try {
      await recordOrderPayment(order.id, { method, reference, note });
      setReference("");
      setNote("");
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={order !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Enregistrer un règlement")}</DialogTitle>
        </DialogHeader>
        {order && (
          <p className="text-sm text-muted-foreground">
            {order.companyName} · {order.planName} · {Math.round(order.amount).toLocaleString(appLocale())} {order.currency}
          </p>
        )}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="pay-method">{t("Mode de règlement")}</Label>
            <select
              id="pay-method"
              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{codeLabel(m, "paymentMethod")}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-ref">
              {t("Référence")}
              {method !== "CASH" ? " *" : ""}
            </Label>
            <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pay-note">{t("Note")}</Label>
            <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>{t("Annuler")}</Button>
          <Button disabled={saving || (method !== "CASH" && !reference.trim())} onClick={() => void submit()}>
            {saving ? t("Enregistrement…") : t("Confirmer le règlement")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Lignes de commandes avec leurs actions, partagées par la fiche entreprise et la page des paiements. */
export function OrdersTable({
  orders,
  showCompany = false,
  onChanged,
}: {
  orders: BillingOrder[];
  showCompany?: boolean;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const [paying, setPaying] = useState<BillingOrder | null>(null);
  const [cancelling, setCancelling] = useState<BillingOrder | null>(null);

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-y border-border/60 bg-muted/30 text-left text-xs text-muted-foreground">
              <th className="px-5 py-2.5 font-medium">{t("Date")}</th>
              {showCompany && <th className="px-3 py-2.5 font-medium">{t("Entreprise")}</th>}
              <th className="px-3 py-2.5 font-medium">{t("Plan")}</th>
              <th className="px-3 py-2.5 text-right font-medium">{t("Montant")}</th>
              <th className="px-3 py-2.5 font-medium">{t("Statut")}</th>
              <th className="px-3 py-2.5 font-medium">{t("Règlement")}</th>
              <th className="px-5 py-2.5 text-right font-medium">{t("Actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">{formatDate(o.createdAt)}</td>
                {showCompany && <td className="px-3 py-3 font-medium">{o.companyName ?? "-"}</td>}
                <td className="px-3 py-3">
                  {o.planName}
                  {o.billingCycle && <span className="ml-1 text-xs text-muted-foreground">({codeLabel(o.billingCycle, "billingCycle")})</span>}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                  {Math.round(o.amount).toLocaleString(appLocale())} {o.currency}
                </td>
                <td className="px-3 py-3">
                  <Badge variant={orderVariant(o.status)}>{codeLabel(o.status, "orderStatus")}</Badge>
                </td>
                <td className="px-3 py-3 text-xs text-muted-foreground">
                  {o.paidAt ? (
                    <>
                      {formatDate(o.paidAt)}
                      {o.paymentMethod ? ` · ${codeLabel(o.paymentMethod, "paymentMethod")}` : ""}
                      {o.paymentReference ? ` · ${o.paymentReference}` : ""}
                    </>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-right">
                  {o.status === "PENDING" && (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setPaying(o)}>{t("Enregistrer le règlement")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setCancelling(o)}>{t("Annuler")}</Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RecordPaymentDialog order={paying} onClose={() => setPaying(null)} onDone={onChanged} />
      <ReasonDialog
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={t("Annuler la commande")}
        confirmLabel={t("Annuler la commande")}
        destructive
        onConfirm={async (reason) => {
          if (cancelling) await cancelOrderAsAdmin(cancelling.id, reason);
          onChanged();
        }}
      />
    </>
  );
}
