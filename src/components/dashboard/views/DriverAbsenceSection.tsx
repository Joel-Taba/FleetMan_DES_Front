"use client";

import { useState } from "react";
import { CalendarOff, Send, Undo2 } from "lucide-react";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassNotice,
  IconTile,
  SectionTitle,
  glassInputClass,
  glassLabelClass,
  glassSelectClass,
  glassTextareaClass,
  type GlassTone,
} from "@/components/driver/glass";
import { useApiQuery } from "@/hooks/use-api-query";
import { createAbsenceRequest, fetchAbsenceRequests, fetchDriverAbsences, withdrawAbsenceRequest } from "@/lib/api/manager";
import type { AbsenceRequest, DriverAbsence } from "@/lib/api/types/manager";
import { localDay } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { formatDay } from "@/lib/subscription";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";

const REQUEST_STATUS: Record<string, { label: string; tone: GlassTone }> = {
  PENDING: { label: "En attente", tone: "warning" },
  APPROVED: { label: "Acceptée", tone: "success" },
  REJECTED: { label: "Refusée", tone: "danger" },
  WITHDRAWN: { label: "Retirée", tone: "neutral" },
};

function period(t: (s: string) => string, start: string, end: string | null) {
  if (!end) return `${t("Depuis le")} ${formatDay(start)} (${t("sans date de fin")})`;
  return start === end ? formatDay(start) : `${t("Du")} ${formatDay(start)} ${t("au")} ${formatDay(end)}`;
}

/**
 * Espace chauffeur : ses absences enregistrées par le gestionnaire (congés, arrêts, suspensions)
 * et ses demandes d'absence (congé, arrêt maladie) avec la décision du gestionnaire.
 */
export function DriverAbsenceSection({ driverId }: { driverId: string }) {
  const { t } = useLang();
  const { data: absences, refetch: refetchAbsences } = useApiQuery(() => fetchDriverAbsences(driverId), [driverId]);
  const { data: requests, refetch: refetchRequests } = useApiQuery(() => fetchAbsenceRequests(driverId), [driverId]);
  useRefetchOnFocus(refetchAbsences, refetchRequests);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [form, setForm] = useState({ type: "LEAVE", startDate: localDay(), endDate: localDay(), reason: "" });
  const today = localDay();

  const upcoming = (absences ?? [])
    .filter((a: DriverAbsence) => !a.cancelledAt && (!a.endDate || a.endDate >= today))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const recentRequests = (requests ?? []).slice(0, 6);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
      setDone(success);
      void refetchRequests();
      void refetchAbsences();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    const ok = await run(
      () =>
        createAbsenceRequest(driverId, {
          type: form.type,
          startDate: form.startDate,
          endDate: form.endDate,
          reason: form.reason.trim() || null,
        }),
      t("Demande envoyée à votre gestionnaire.")
    );
    if (ok) {
      setOpen(false);
      setForm({ type: "LEAVE", startDate: localDay(), endDate: localDay(), reason: "" });
    }
  }

  const invalid = !form.startDate || !form.endDate || form.endDate < form.startDate;

  return (
    <section className="space-y-3">
      <SectionTitle title={t("Mes absences")} />

      {upcoming.length === 0 ? (
        <GlassCard className="p-4 text-sm text-white/60">{t("Aucune absence en cours ou prévue.")}</GlassCard>
      ) : (
        upcoming.map((a) => (
          <GlassCard key={a.id} className="flex items-center gap-3 p-4">
            <IconTile icon={CalendarOff} tone={a.type === "SUSPENSION" ? "danger" : "warning"} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[#F5F9FC]">{codeLabel(a.type)}</p>
              <p className="text-xs text-white/60">
                {period(t, a.startDate, a.endDate)}
                {a.reason ? ` · ${a.reason}` : ""}
              </p>
            </div>
            {a.startDate <= today && <GlassBadge tone="info">{t("En cours")}</GlassBadge>}
          </GlassCard>
        ))
      )}

      {recentRequests.length > 0 && (
        <GlassCard className="space-y-3 p-4">
          <p className="text-sm font-semibold text-[#F5F9FC]">{t("Mes demandes d'absence")}</p>
          {recentRequests.map((r: AbsenceRequest) => {
            const st = REQUEST_STATUS[r.status] ?? REQUEST_STATUS.PENDING;
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                <div className="min-w-0">
                  <p className="text-sm text-white/85">
                    {codeLabel(r.type)} · {period(t, r.startDate, r.endDate)}
                  </p>
                  {r.decisionReason ? (
                    <p className="text-xs text-[#FCA5A5]">{t("Motif du refus")} : {r.decisionReason}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <GlassBadge tone={st.tone}>{t(st.label)}</GlassBadge>
                  {r.status === "PENDING" && (
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      icon={Undo2}
                      disabled={busy}
                      onClick={() => void run(() => withdrawAbsenceRequest(driverId, r.id), t("Demande retirée."))}
                    >
                      {t("Retirer")}
                    </GlassButton>
                  )}
                </div>
              </div>
            );
          })}
        </GlassCard>
      )}

      {error && <GlassNotice tone="danger">{error}</GlassNotice>}
      {done && <GlassNotice tone="success">{done}</GlassNotice>}

      {open ? (
        <GlassCard className="space-y-4 p-4">
          <div>
            <label htmlFor="abs-type" className={glassLabelClass}>{t("Type")}</label>
            <select id="abs-type" className={glassSelectClass} value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              <option value="LEAVE">{codeLabel("LEAVE")}</option>
              <option value="SICK_LEAVE">{codeLabel("SICK_LEAVE")}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="abs-start" className={glassLabelClass}>{t("Début")}</label>
              <input id="abs-start" type="date" className={glassInputClass} value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value, endDate: f.endDate < e.target.value ? e.target.value : f.endDate }))} />
            </div>
            <div>
              <label htmlFor="abs-end" className={glassLabelClass}>{t("Fin")}</label>
              <input id="abs-end" type="date" min={form.startDate} className={glassInputClass} value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
          </div>
          <div>
            <label htmlFor="abs-reason" className={glassLabelClass}>{t("Motif (facultatif)")}</label>
            <textarea id="abs-reason" className={glassTextareaClass} value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
          </div>
          <p className="text-xs text-white/55">
            {t("Votre gestionnaire accepte ou refuse la demande ; vous êtes notifié de sa décision.")}
          </p>
          <div className="flex gap-2">
            <GlassButton variant="ghost" className="flex-1" onClick={() => setOpen(false)}>{t("Annuler")}</GlassButton>
            <GlassButton className="flex-1" icon={Send} disabled={busy || invalid} onClick={() => void submit()}>
              {t("Envoyer la demande")}
            </GlassButton>
          </div>
        </GlassCard>
      ) : (
        <GlassButton variant="secondary" className="w-full" icon={CalendarOff} onClick={() => setOpen(true)}>
          {t("Demander une absence")}
        </GlassButton>
      )}
    </section>
  );
}
