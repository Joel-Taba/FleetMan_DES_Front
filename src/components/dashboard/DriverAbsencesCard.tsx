"use client";

import { useState } from "react";
import { AlertTriangle, CalendarOff, Check, Plus, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  approveAbsenceRequest,
  cancelDriverAbsence,
  declareDriverAbsence,
  endDriverAbsence,
  fetchAbsenceRequests,
  fetchDriverAbsences,
  rejectAbsenceRequest,
} from "@/lib/api/manager";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import type { DriverAbsence } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { formatDay } from "@/lib/subscription";
import { localDay } from "@/lib/dates";

const TYPES = ["LEAVE", "SICK_LEAVE", "SUSPENSION"] as const;

/**
 * Absences datées (congé, arrêt maladie, suspension) : le chauffeur n'est pas engageable sur
 * ces jours et redevient disponible de lui-même après la date de fin.
 */
export function DriverAbsencesCard({
  driverId,
  disabled,
  onChanged,
}: {
  driverId: string;
  disabled?: boolean;
  onChanged?: () => void;
}) {
  const { t } = useLang();
  const { data: absences, refetch: refetchAbsences } = useApiQuery(() => fetchDriverAbsences(driverId), [driverId]);
  const { data: requests, refetch: refetchRequests } = useApiQuery(() => fetchAbsenceRequests(driverId), [driverId]);
  const refetch = () => {
    void refetchAbsences();
    void refetchRequests();
  };
  // Demande envoyée par le chauffeur pendant que la fiche reste ouverte.
  useRefetchOnFocus(refetchAbsences, refetchRequests);
  const pendingRequests = (requests ?? []).filter((r) => r.status === "PENDING");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ type: "LEAVE", startDate: localDay(), endDate: "", reason: "" });
  const today = localDay();

  const visible = (absences ?? [])
    .filter((a) => !a.cancelledAt && (!a.endDate || a.endDate >= today))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = (absences ?? []).filter((a) => !a.cancelledAt && a.endDate && a.endDate < today).slice(0, 5);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      refetch();
      onChanged?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Opération impossible."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function declare() {
    const ok = await run(() =>
      declareDriverAbsence(driverId, {
        type: form.type,
        startDate: form.startDate,
        endDate: form.endDate || null,
        reason: form.reason.trim() || null,
      })
    );
    if (ok) {
      setOpen(false);
      setForm({ type: "LEAVE", startDate: localDay(), endDate: "", reason: "" });
    }
  }

  const openEnded = form.type === "SUSPENSION";
  const formInvalid =
    !form.startDate ||
    (!openEnded && !form.endDate) ||
    (!!form.endDate && form.endDate < form.startDate) ||
    (form.type === "SUSPENSION" && !form.reason.trim());

  const row = (a: DriverAbsence, current: boolean) => (
    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
      <div>
        <div className="flex items-center gap-2">
          <Badge variant={a.type === "SUSPENSION" ? "destructive" : "warning"}>{codeLabel(a.type)}</Badge>
          {current && <span className="text-xs font-medium text-primary">{t("En cours")}</span>}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {a.endDate
            ? `${t("Du")} ${formatDay(a.startDate)} ${t("au")} ${formatDay(a.endDate)}`
            : `${t("Depuis le")} ${formatDay(a.startDate)} (${t("sans date de fin")})`}
          {a.reason ? ` · ${a.reason}` : ""}
        </p>
      </div>
      {!disabled && (
        <div className="flex gap-1">
          {current && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => endDriverAbsence(driverId, a.id, today))}>
              {a.type === "SUSPENSION" ? t("Lever aujourd'hui") : t("Reprise aujourd'hui")}
            </Button>
          )}
          {!current && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => cancelDriverAbsence(driverId, a.id))}>
              {t("Annuler")}
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarOff className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">{t("Absences")}</CardTitle>
        </div>
        {!disabled && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {t("Déclarer une absence")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {pendingRequests.map((r) => (
          <div key={r.id} className="space-y-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning">{t("Demande du chauffeur")}</Badge>
                  <span className="font-medium">{codeLabel(r.type)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {`${t("Du")} ${formatDay(r.startDate)} ${t("au")} ${formatDay(r.endDate)}`}
                  {r.reason ? ` · ${r.reason}` : ""}
                </p>
              </div>
              {!disabled && (
                <div className="flex gap-1">
                  <Button size="sm" disabled={busy} onClick={() => void run(() => approveAbsenceRequest(driverId, r.id))}>
                    <Check className="h-4 w-4" /> {t("Accepter")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      const reason = window.prompt(t("Motif du refus (transmis au chauffeur)"));
                      if (reason === null) return;
                      if (!reason.trim()) {
                        setError(t("Indiquez le motif."));
                        return;
                      }
                      void run(() => rejectAbsenceRequest(driverId, r.id, reason.trim()));
                    }}
                  >
                    <X className="h-4 w-4" /> {t("Refuser")}
                  </Button>
                </div>
              )}
            </div>
            {r.conflicts > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-destructive">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {r.conflicts} {t("poste(s) ou trajet(s) prévus sur ces jours : réaffectez-les avant d'accepter.")}
              </p>
            )}
          </div>
        ))}
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Aucune absence en cours ou prévue.")}</p>
        ) : (
          visible.map((a) => row(a, a.startDate <= today))
        )}
        {past.length > 0 && (
          <details className="pt-2 text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground">{t("Absences passées")}</summary>
            <div className="mt-2 space-y-2">{past.map((a) => row(a, false))}</div>
          </details>
        )}
        <p className="pt-1 text-xs text-muted-foreground">
          {t("Pendant une absence, le chauffeur ne peut pas être engagé ; il redevient disponible automatiquement après la date de fin.")}
        </p>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Déclarer une absence")}</DialogTitle></DialogHeader>
          {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>{t("Type")}</Label>
              <select className="h-11 w-full rounded-lg border px-3 text-sm" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                {TYPES.map((type) => <option key={type} value={type}>{codeLabel(type)}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>{t("Début")}</Label>
              <Input type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>{t("Fin")}{openEnded ? ` (${t("facultative")})` : ""}</Label>
              <Input type="date" min={form.startDate} value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{t("Motif")}{form.type === "SUSPENSION" ? " *" : ""}</Label>
              <Textarea value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("Refusée si des trajets ou affectations sont déjà prévus sur ces jours : réaffectez-les d'abord.")}
          </p>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t("Annuler")}</Button>
            <Button disabled={busy || formInvalid} onClick={() => void declare()}>{t("Enregistrer")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
