"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { duplicateSchedule } from "@/lib/api/manager";
import type { ApiDriver, DuplicateScheduleResult, ScheduleResponse } from "@/lib/api/types/manager";
import { driverLabel, formatDateTime } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";
import { addDays, errorMessage } from "./planning-utils";

function dayCount(s: ScheduleResponse): number {
  return Math.round((new Date(`${s.endDate}T12:00:00`).getTime() - new Date(`${s.startDate}T12:00:00`).getTime()) / 86400000) + 1;
}

/** Copie un planning sur une nouvelle période ; les postes refusés (absence, temps de travail…) sont listés. */
export function DuplicateScheduleDialog({
  open,
  onOpenChange,
  schedule,
  drivers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule: ScheduleResponse;
  drivers: ApiDriver[];
}) {
  const { t } = useLang();
  const router = useRouter();
  const [startDate, setStartDate] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DuplicateScheduleResult | null>(null);

  useEffect(() => {
    if (!open) return;
    // Par défaut, la période suivante immédiatement.
    setStartDate(addDays(schedule.endDate, 1));
    setTitle("");
    setError(null);
    setResult(null);
  }, [open, schedule.endDate]);

  const driverName = (id: string) => {
    const d = drivers.find((x) => x.userId === id);
    return d ? driverLabel(d) : id.slice(0, 8);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!startDate) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await duplicateSchedule(schedule.id, { startDate, title: title.trim() || undefined }));
    } catch (err) {
      setError(errorMessage(err, t("Duplication impossible.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Dupliquer le planning")}</DialogTitle>
          <DialogDescription>
            {t("Crée un brouillon avec les mêmes postes décalés sur la nouvelle période. Chaque poste est revérifié (absences, conflits, temps de travail).")}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4">
            <p className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
              <CheckCircle2 className="h-4 w-4" />
              {result.copied} {t("poste(s) copiés dans")} « {result.schedule.title} »
            </p>
            {result.skipped.length > 0 && (
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
                <p className="mb-2 flex items-center gap-2 font-semibold text-warning">
                  <AlertTriangle className="h-4 w-4" /> {result.skipped.length} {t("poste(s) non copiés")}
                </p>
                <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                  {result.skipped.map((s, i) => (
                    <li key={`${s.driverId}-${s.start}-${i}`}>
                      <span className="font-medium">{formatDateTime(s.start)} · {driverName(s.driverId)}</span> : {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Fermer")}</Button>
              <Button onClick={() => router.push(`/dashboard/manager/schedules/${result.schedule.id}`)}>
                {t("Ouvrir le nouveau planning")}
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            {error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("Nouvelle date de début")}</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>{t("Fin calculée")}</Label>
                <Input
                  value={startDate ? new Date(`${addDays(startDate, dayCount(schedule) - 1)}T12:00:00`).toLocaleDateString(appLocale()) : ""}
                  disabled
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("Titre (facultatif)")}</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${schedule.title} (${t("copie")})`} />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>{t("Annuler")}</Button>
              <Button type="submit" disabled={busy || !startDate}>
                <Copy className="h-4 w-4" /> {busy ? t("Duplication…") : t("Dupliquer")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
