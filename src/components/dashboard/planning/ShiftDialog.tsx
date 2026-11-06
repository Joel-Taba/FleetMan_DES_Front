"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, CalendarRange, CheckCircle2, Loader2, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useApiQuery } from "@/hooks/use-api-query";
import { checkWorkRules, createAssignmentSeries, fetchShiftTemplates } from "@/lib/api/manager";
import type {
  ApiDriver,
  ApiVehicle,
  AssignmentResponse,
  FleetResponse,
  ScheduleResponse,
  WorkRuleViolation,
} from "@/lib/api/types/manager";
import { driverLabel, isVehicleDispatchable } from "@/lib/api/mappers/manager";
import { isDriverEmployed } from "@/lib/drivers/status";
import {
  createAssignmentOfflineAware,
  updateAssignmentOfflineAware,
} from "@/lib/offline/mutations/assignment-mutations";
import { isOfflineModeEnabled } from "@/lib/offline/api-client";
import { checkAssignmentOverlap } from "@/lib/offline/validators/heuristics";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { appLocale } from "@/lib/i18n-messages";
import { cn } from "@/lib/utils";
import {
  MAX_SERIES_DAYS,
  WEEKDAYS,
  durationHours,
  errorCode,
  errorMessage,
  formatHours,
  hhmm,
  isPublishedStatus,
  localDate,
  seriesDates,
  shiftBounds,
} from "./planning-utils";
import { readFleetScope } from "@/lib/fleets/scope";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Poste à modifier ; absent = création. */
  assignment?: AssignmentResponse | null;
  defaultScheduleId?: string;
  defaultFleetId?: string;
  schedules: ScheduleResponse[];
  fleets: FleetResponse[];
  vehicles: ApiVehicle[];
  drivers: ApiDriver[];
  onSaved: () => void;
};

type Form = {
  fleetId: string;
  scheduleId: string;
  vehicleId: string;
  driverId: string;
  mode: "single" | "series";
  date: string;
  fromDate: string;
  toDate: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  notes: string;
  override: string;
  reason: string;
};

type DatedViolation = WorkRuleViolation & { date: string };

const selectClass = "h-11 w-full rounded-lg border bg-background px-3 text-sm";

function initialForm(props: Props): Form {
  const a = props.assignment;
  const today = localDate(new Date());
  if (a) {
    return {
      fleetId: a.fleetId,
      scheduleId: a.scheduleId ?? "",
      vehicleId: a.vehicleId,
      driverId: a.driverId,
      mode: "single",
      date: a.startDatetime.slice(0, 10),
      fromDate: a.startDatetime.slice(0, 10),
      toDate: a.startDatetime.slice(0, 10),
      weekdays: [1, 2, 3, 4, 5],
      startTime: hhmm(a.startDatetime.slice(11)),
      endTime: hhmm(a.endDatetime.slice(11)),
      notes: a.notes ?? "",
      override: "",
      reason: "",
    };
  }
  const schedule = props.schedules.find((s) => s.id === props.defaultScheduleId);
  const scopeFleet = readFleetScope(props.fleets.map((f) => f.id));
  const fleetId = schedule?.fleetId ?? props.defaultFleetId ?? scopeFleet ?? props.fleets[0]?.id ?? "";
  const first = schedule && schedule.startDate > today ? schedule.startDate : today;
  const last = schedule ? schedule.endDate : first;
  return {
    fleetId,
    scheduleId: schedule?.id ?? "",
    vehicleId: "",
    driverId: "",
    mode: "single",
    date: first,
    fromDate: first,
    toDate: last < first ? first : last,
    weekdays: [1, 2, 3, 4, 5],
    startTime: "08:00",
    endTime: "17:00",
    notes: "",
    override: "",
    reason: "",
  };
}

export function ShiftDialog(props: Props) {
  const { open, onOpenChange, assignment, schedules, fleets, vehicles, drivers, onSaved } = props;
  const { t } = useLang();
  const editing = !!assignment;
  const [form, setForm] = useState<Form>(() => initialForm(props));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Dépassement signalé par le serveur (ex. cumul hebdomadaire au sein d'une série).
  const [serverWorkError, setServerWorkError] = useState<string | null>(null);
  const [violations, setViolations] = useState<DatedViolation[]>([]);
  const [checking, setChecking] = useState(false);
  const { data: templates } = useApiQuery(fetchShiftTemplates, []);

  useEffect(() => {
    if (!open) return;
    setForm(initialForm(props));
    setError(null);
    setServerWorkError(null);
    setViolations([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assignment?.id]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const fleetSchedules = schedules.filter(
    (s) => s.fleetId === form.fleetId && (s.status === "DRAFT" || s.status === "PUBLISHED" || s.id === form.scheduleId)
  );
  const schedule = schedules.find((s) => s.id === form.scheduleId);
  const published = isPublishedStatus(schedule?.status);

  const dates = useMemo(
    () => (form.mode === "single" ? (form.date ? [form.date] : []) : seriesDates(form.fromDate, form.toDate, form.weekdays)),
    [form.mode, form.date, form.fromDate, form.toDate, form.weekdays]
  );
  const tooManyDays = dates.length > MAX_SERIES_DAYS;
  const timesValid = /^\d{2}:\d{2}$/.test(form.startTime) && /^\d{2}:\d{2}$/.test(form.endTime) && form.startTime !== form.endTime;
  const overnight = timesValid && form.endTime < form.startTime;
  const hours = timesValid ? durationHours(form.startTime, form.endTime) : 0;

  // Contrôle des règles de temps de travail, sans écriture, à chaque changement de chauffeur ou de créneau.
  const checkKey = `${form.fleetId}|${form.driverId}|${form.startTime}|${form.endTime}|${dates.join(",")}`;
  useEffect(() => {
    if (!open || !form.fleetId || !form.driverId || !timesValid || dates.length === 0 || tooManyDays) {
      setViolations([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setChecking(true);
      try {
        const results = await Promise.all(
          dates.slice(0, 31).map(async (date) => {
            const bounds = shiftBounds(date, form.startTime, form.endTime);
            const res = await checkWorkRules({
              fleetId: form.fleetId,
              driverId: form.driverId,
              start: bounds.start,
              end: bounds.end,
              excludeId: assignment?.id,
            });
            return res.violations.map((v) => ({ ...v, date }));
          })
        );
        if (!cancelled) setViolations(results.flat());
      } catch {
        // Contrôle indicatif : le serveur revérifie à l'enregistrement.
        if (!cancelled) setViolations([]);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, checkKey]);

  const needsOverride = violations.length > 0 || !!serverWorkError;
  const missingOverride = needsOverride && !form.override.trim();
  const missingReason = published && !form.reason.trim();
  const canSubmit =
    !!form.fleetId && !!form.vehicleId && !!form.driverId && timesValid && dates.length > 0 && !tooManyDays
    && !missingOverride && !missingReason && !submitting;

  const fleetVehicles = vehicles.filter(
    (v) => v.fleetId === form.fleetId && (isVehicleDispatchable(v.status) || v.id === assignment?.vehicleId)
  );
  const fleetDrivers = drivers.filter(
    (d) => d.fleetId === form.fleetId && (isDriverEmployed(d) || d.userId === assignment?.driverId)
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const override = needsOverride ? form.override.trim() : undefined;
    const reason = form.reason.trim() || undefined;
    try {
      if (editing && assignment) {
        const bounds = shiftBounds(form.date, form.startTime, form.endTime);
        await updateAssignmentOfflineAware(assignment.id, {
          vehicleId: form.vehicleId,
          driverId: form.driverId,
          startDatetime: bounds.start,
          endDatetime: bounds.end,
          reason,
          workRuleOverride: override,
        });
      } else if (form.mode === "series") {
        await createAssignmentSeries({
          scheduleId: form.scheduleId || undefined,
          fleetId: form.fleetId,
          vehicleId: form.vehicleId,
          driverId: form.driverId,
          dates,
          startTime: form.startTime,
          endTime: form.endTime,
          notes: form.notes.trim() || undefined,
          workRuleOverride: override,
          changeReason: reason,
        });
      } else {
        const bounds = shiftBounds(form.date, form.startTime, form.endTime);
        if (isOfflineModeEnabled()) {
          const warning = await checkAssignmentOverlap({
            vehicleId: form.vehicleId,
            driverId: form.driverId,
            startDatetime: bounds.start,
            endDatetime: bounds.end,
          });
          if (warning && !window.confirm(`${warning}\n\n${t("Continuer quand même ?")}`)) return;
        }
        await createAssignmentOfflineAware({
          scheduleId: form.scheduleId || undefined,
          fleetId: form.fleetId,
          vehicleId: form.vehicleId,
          driverId: form.driverId,
          startDatetime: bounds.start,
          endDatetime: bounds.end,
          notes: form.notes.trim() || undefined,
          workRuleOverride: override,
          changeReason: reason,
        });
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const message = errorMessage(err, t("Enregistrement impossible."));
      if (errorCode(err) === "PLN_020") setServerWorkError(message);
      else setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  const fmtDay = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(appLocale(), { weekday: "short", day: "2-digit", month: "2-digit" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? t("Modifier le poste") : t("Nouveau poste")}</DialogTitle>
          <DialogDescription>
            {editing
              ? t("Changez le chauffeur, le véhicule ou les horaires tant que le poste n'a pas commencé.")
              : t("Un poste réserve un chauffeur et un véhicule sur un créneau, sur un ou plusieurs jours.")}
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" onSubmit={submit}>
          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
          )}

          {!editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("Flotte")}</Label>
                <select
                  className={selectClass}
                  value={form.fleetId}
                  onChange={(e) => setForm((f) => ({ ...f, fleetId: e.target.value, scheduleId: "", vehicleId: "", driverId: "" }))}
                  required
                >
                  {fleets.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("Planning")}</Label>
                <select className={selectClass} value={form.scheduleId} onChange={(e) => set("scheduleId", e.target.value)}>
                  <option value="">{t("Hors planning")}</option>
                  {fleetSchedules.map((s) => (
                    <option key={s.id} value={s.id}>{s.title} · {codeLabel(s.status)}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("Conducteur")}</Label>
              <select className={selectClass} value={form.driverId} onChange={(e) => set("driverId", e.target.value)} required>
                <option value="">{t("Sélectionner")}</option>
                {fleetDrivers.map((d) => <option key={d.userId} value={d.userId}>{driverLabel(d)}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>{t("Véhicule")}</Label>
              <select className={selectClass} value={form.vehicleId} onChange={(e) => set("vehicleId", e.target.value)} required>
                <option value="">{t("Sélectionner")}</option>
                {fleetVehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
              </select>
            </div>
          </div>

          {(templates ?? []).length > 0 && (
            <div className="space-y-2">
              <Label>{t("Modèle de poste")}</Label>
              <div className="flex flex-wrap gap-2">
                {(templates ?? []).map((tpl) => {
                  const active = hhmm(tpl.startTime) === form.startTime && hhmm(tpl.endTime) === form.endTime;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, startTime: hhmm(tpl.startTime), endTime: hhmm(tpl.endTime) }))}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        active ? "border-primary bg-primary text-white" : "hover:border-primary/50 hover:bg-primary/5"
                      )}
                    >
                      {tpl.name} <span className={active ? "text-white/80" : "text-muted-foreground"}>{hhmm(tpl.startTime)}–{hhmm(tpl.endTime)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!editing && (
            <div className="inline-flex rounded-lg border p-1 text-sm">
              {([
                ["single", CalendarDays, t("Un jour")],
                ["series", CalendarRange, t("Plusieurs jours")],
              ] as const).map(([mode, Icon, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => set("mode", mode)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium",
                    form.mode === mode ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" /> {label}
                </button>
              ))}
            </div>
          )}

          {form.mode === "single" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>{t("Date")}</Label>
                <Input type="date" value={form.date} min={schedule?.startDate} max={schedule?.endDate} onChange={(e) => set("date", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>{t("Début")}</Label>
                <Input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>{t("Fin")}</Label>
                <Input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} required />
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-2">
                  <Label>{t("Du")}</Label>
                  <Input type="date" value={form.fromDate} min={schedule?.startDate} max={schedule?.endDate} onChange={(e) => set("fromDate", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>{t("Au")}</Label>
                  <Input type="date" value={form.toDate} min={form.fromDate} max={schedule?.endDate} onChange={(e) => set("toDate", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>{t("Début")}</Label>
                  <Input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>{t("Fin")}</Label>
                  <Input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} required />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("Jours travaillés")}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map(({ day, label }) => {
                    const on = form.weekdays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set("weekdays", on ? form.weekdays.filter((d) => d !== day) : [...form.weekdays, day])}
                        className={cn(
                          "h-9 w-12 rounded-lg border text-xs font-semibold",
                          on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"
                        )}
                      >
                        {t(label)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className={cn("text-xs", tooManyDays ? "text-destructive" : "text-muted-foreground")}>
                {tooManyDays
                  ? t("Une série est limitée à 62 jours.")
                  : `${dates.length} ${t("poste(s) seront créés. Si un seul jour est refusé, aucun poste n'est créé.")}`}
              </p>
            </div>
          )}

          {timesValid && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{formatHours(hours)}</span>
              {overnight && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                  <Moon className="h-3 w-3" /> {t("Poste de nuit : fin le lendemain")}
                </span>
              )}
            </p>
          )}

          {form.driverId && timesValid && dates.length > 0 && (
            <div
              className={cn(
                "rounded-xl border p-3 text-sm",
                needsOverride ? "border-warning/40 bg-warning/10" : "border-success/30 bg-success/5"
              )}
            >
              {checking ? (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> {t("Vérification du temps de travail…")}
                </p>
              ) : needsOverride ? (
                <div className="space-y-2">
                  <p className="flex items-center gap-2 font-semibold text-warning">
                    <AlertTriangle className="h-4 w-4" /> {t("Règles de temps de travail dépassées")}
                  </p>
                  <ul className="space-y-1 text-xs">
                    {violations.map((v, i) => (
                      <li key={`${v.date}-${v.code}-${i}`}>
                        {dates.length > 1 && <span className="font-medium">{fmtDay(v.date)} · </span>}
                        <span className="font-medium">{codeLabel(v.code, "workRule")}</span> : {v.message}
                      </li>
                    ))}
                    {serverWorkError && <li>{serverWorkError}</li>}
                  </ul>
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="work-override">{t("Motif du dépassement (obligatoire)")}</Label>
                    <Input
                      id="work-override"
                      value={form.override}
                      onChange={(e) => set("override", e.target.value)}
                      placeholder={t("Ex. : remplacement d'un chauffeur malade, accord du chauffeur")}
                    />
                  </div>
                </div>
              ) : (
                <p className="flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-4 w-4" /> {t("Temps de travail conforme aux règles de l'entreprise.")}
                </p>
              )}
            </div>
          )}

          {published && (
            <div className="space-y-1.5 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <Label htmlFor="change-reason">{t("Motif du changement (planning publié)")}</Label>
              <Input
                id="change-reason"
                value={form.reason}
                onChange={(e) => set("reason", e.target.value)}
                placeholder={t("Ex. : pic d'activité, absence d'un collègue")}
              />
              <p className="text-xs text-muted-foreground">
                {t("Le chauffeur est notifié et devra accuser réception du changement.")}
              </p>
            </div>
          )}

          {!editing && (
            <div className="space-y-2">
              <Label>{t("Notes")}</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>{t("Annuler")}</Button>
            <Button type="submit" disabled={!canSubmit}>
              {submitting ? t("Enregistrement…") : editing ? t("Enregistrer") : form.mode === "series" ? t("Créer la série") : t("Créer")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
