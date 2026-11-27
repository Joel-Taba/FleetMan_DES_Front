"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, CalendarX, Copy, Plus, Repeat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { ApiTrip } from "@/lib/api/types/manager";
import {
  cancelUpcomingSeries,
  createTripTemplate,
  fetchTripSeries,
  repeatTrip,
} from "@/lib/api/trip-repeat";
import {
  cleanTemplateName,
  DAY_CODES,
  expandRepeatDates,
  MAX_OCCURRENCES,
  MAX_SPAN_DAYS,
  type CancelReport,
  type DayCode,
  type RepeatReport,
  type RepeatRequest,
  type RepeatRule,
  type SeriesView,
} from "@/lib/trips/repeat";
import { localDay } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const SELECT = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";
const DAY_SHORT: Record<DayCode, string> = {
  MONDAY: "Lun",
  TUESDAY: "Mar",
  WEDNESDAY: "Mer",
  THURSDAY: "Jeu",
  FRIDAY: "Ven",
  SATURDAY: "Sam",
  SUNDAY: "Dim",
};

const tomorrow = () => localDay(new Date(Date.now() + 86_400_000));
const formatDay = (d: string) => d.split("-").reverse().join("/");

/** Lien vers le formulaire de planification pré-rempli avec la trame d'un trajet. */
export function duplicateTripHref(tripId: string) {
  return `/dashboard/manager/trips/plan?fromTrip=${encodeURIComponent(tripId)}`;
}

/**
 * Trajets répétés dans la fiche du trajet : dupliquer, répéter sur plusieurs dates, enregistrer
 * comme modèle, et (trajet d'une série) annuler les trajets à venir de la série.
 */
export function TripRepeatActions({ trip, onChanged }: { trip: ApiTrip; onChanged?: () => void }) {
  const { t } = useLang();
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [series, setSeries] = useState<SeriesView | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchTripSeries(trip.id)
      .then((s) => {
        if (!cancelled) setSeries(s ?? null);
      })
      .catch(() => {
        if (!cancelled) setSeries(null);
      });
    return () => {
      cancelled = true;
    };
  }, [trip.id, trip.status, version]);

  const refresh = () => {
    setVersion((v) => v + 1);
    onChanged?.();
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-dashboard">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-2 text-sm font-medium">{t("Trajet habituel")}</span>
        <Button size="sm" variant="secondary" className="gap-1.5" asChild>
          <Link href={duplicateTripHref(trip.id)}>
            <Copy className="h-4 w-4" />
            {t("Dupliquer")}
          </Link>
        </Button>
        <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => setRepeatOpen(true)}>
          <Repeat className="h-4 w-4" />
          {t("Répéter")}
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setTemplateOpen(true)}>
          <BookmarkPlus className="h-4 w-4" />
          {t("Enregistrer comme modèle")}
        </Button>
        <Link href="/dashboard/manager/trips/templates" className="ml-auto text-xs text-muted-foreground hover:text-primary">
          {t("Modèles de trajet")}
        </Link>
      </div>
      {series?.seriesId && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3 text-sm">
          <Badge variant="outline">{t("Série")}</Badge>
          <span className="text-muted-foreground">
            {series.trips.length} {t("trajet(s) dans la série")} · {series.upcoming} {t("à venir")}
          </span>
          {series.upcoming > 0 && (
            <Button size="sm" variant="outline" className="ml-auto gap-1.5 text-destructive" onClick={() => setCancelOpen(true)}>
              <CalendarX className="h-4 w-4" />
              {t("Annuler les trajets à venir de la série")}
            </Button>
          )}
        </div>
      )}
      <TripRepeatDialog trip={trip} open={repeatOpen} onOpenChange={setRepeatOpen} onDone={refresh} />
      <SaveTemplateDialog trip={trip} open={templateOpen} onOpenChange={setTemplateOpen} />
      {series?.seriesId && (
        <CancelSeriesDialog seriesId={series.seriesId} upcoming={series.upcoming} open={cancelOpen} onOpenChange={setCancelOpen} onDone={refresh} />
      )}
    </div>
  );
}

type Mode = "RULE" | "DATES";

/** Répéter un trajet : règle ou liste de dates, aperçu, puis rapport par date. */
export function TripRepeatDialog({
  trip,
  open,
  onOpenChange,
  onDone,
}: {
  trip: ApiTrip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}) {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("RULE");
  const [rule, setRule] = useState<RepeatRule>("WEEKDAYS");
  const [days, setDays] = useState<DayCode[]>(["MONDAY"]);
  const [from, setFrom] = useState(tomorrow());
  const [until, setUntil] = useState(() => localDay(new Date(Date.now() + 14 * 86_400_000)));
  const [dates, setDates] = useState<string[]>([]);
  const [newDate, setNewDate] = useState(tomorrow());
  const [time, setTime] = useState((trip.startTime ?? "08:00").slice(0, 5));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<RepeatReport | null>(null);

  useEffect(() => {
    if (open) {
      setReport(null);
      setError(null);
      setTime((trip.startTime ?? "08:00").slice(0, 5));
    }
  }, [open, trip.startTime]);

  const request: RepeatRequest = useMemo(
    () =>
      mode === "DATES"
        ? { dates, startTime: `${time}:00`, keepResources: true }
        : { rule, daysOfWeek: rule === "DAYS_OF_WEEK" ? days : undefined, from, until, startTime: `${time}:00`, keepResources: true },
    [mode, dates, rule, days, from, until, time]
  );

  const preview = useMemo(() => {
    try {
      return { dates: expandRepeatDates(request), error: null as string | null };
    } catch (e) {
      return { dates: [] as string[], error: e instanceof Error ? e.message : String(e) };
    }
  }, [request]);

  async function submit() {
    if (preview.error || preview.dates.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await repeatTrip(trip.id, request);
      setReport(result);
      if (result.created > 0) onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  function toggleDay(day: DayCode) {
    setDays((list) => (list.includes(day) ? list.filter((d) => d !== day) : [...list, day]));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Répéter le trajet")}</DialogTitle>
          <DialogDescription>
            {t("Même trame (départ, arrêts, manifeste, véhicule et chauffeur) sur plusieurs dates. Chaque date est vérifiée séparément.")}
          </DialogDescription>
        </DialogHeader>

        {report ? (
          <div className="space-y-3">
            <p className="text-sm">
              <strong>{report.created}</strong> {t("trajet(s) créé(s)")} · <strong>{report.refused}</strong> {t("date(s) refusée(s)")}
            </p>
            <ul className="divide-y divide-border/60 rounded-lg border text-sm">
              {report.occurrences.map((o) => (
                <li key={`${o.date}-${o.startTime}`} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2">
                  <span className="font-medium">
                    {formatDay(o.date)} {o.startTime.slice(0, 5)}
                  </span>
                  {o.outcome === "CREATED" ? (
                    <>
                      <Link href={`/dashboard/manager/trips/${o.tripId}`} className="font-mono text-xs text-primary hover:underline">
                        {o.tripCode ?? t("Créé")}
                      </Link>
                      {/* Trajet créé mais équipage incomplet (équipier occupé ou non qualifié). */}
                      {o.reason ? <span className="w-full text-xs text-amber-600 dark:text-amber-400">{o.reason}</span> : null}
                    </>
                  ) : (
                    <span className="w-full text-xs text-destructive sm:w-auto sm:max-w-[70%] sm:text-right">{o.reason ?? t("Refusé")}</span>
                  )}
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("Fermer")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(["RULE", "DATES"] as Mode[]).map((m) => (
                <Button key={m} type="button" size="sm" variant={mode === m ? "default" : "secondary"} onClick={() => setMode(m)}>
                  {m === "RULE" ? t("Selon une règle") : t("Dates choisies")}
                </Button>
              ))}
            </div>

            {mode === "RULE" ? (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label>{t("Répétition")}</Label>
                  <select className={SELECT} value={rule} onChange={(e) => setRule(e.target.value as RepeatRule)}>
                    <option value="DAILY">{t("Chaque jour")}</option>
                    <option value="WEEKDAYS">{t("Jours ouvrés (lundi au vendredi)")}</option>
                    <option value="DAYS_OF_WEEK">{t("Jours de la semaine choisis")}</option>
                  </select>
                </div>
                {rule === "DAYS_OF_WEEK" && (
                  <div className="flex flex-wrap gap-1.5">
                    {DAY_CODES.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay(d)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium",
                          days.includes(d) ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"
                        )}
                      >
                        {t(DAY_SHORT[d])}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{t("Du")}</Label>
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("Au (date de fin)")}</Label>
                    <Input type="date" value={until} min={from} onChange={(e) => setUntil(e.target.value)} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>{t("Dates")}</Label>
                <div className="flex gap-2">
                  <Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                  <Button
                    type="button"
                    variant="secondary"
                    className="gap-1.5"
                    disabled={!newDate || dates.includes(newDate)}
                    onClick={() => setDates((list) => [...list, newDate].sort())}
                  >
                    <Plus className="h-4 w-4" />
                    {t("Ajouter")}
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dates.map((d) => (
                    <span key={d} className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs">
                      {formatDay(d)}
                      <button type="button" aria-label={t("Retirer")} onClick={() => setDates((list) => list.filter((x) => x !== d))}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("Heure de départ")}</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              <p className="text-xs text-muted-foreground">{t("La durée du créneau et les heures prévues des arrêts suivent cet horaire.")}</p>
            </div>

            <div className="rounded-lg bg-muted/40 p-3 text-sm">
              {preview.error ? (
                <p className="text-destructive">{t(preview.error)}</p>
              ) : (
                <>
                  <p className="font-medium">
                    {t("Aperçu")} : {preview.dates.length} {t("date(s)")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{preview.dates.map(formatDay).join(", ")}</p>
                </>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                {t("Au plus")} {MAX_OCCURRENCES} {t("dates sur")} {MAX_SPAN_DAYS} {t("jours. Le véhicule et le chauffeur du trajet sont gardés : une date où ils ne sont pas libres est refusée, les autres sont créées.")}
              </p>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Annuler")}</Button>
              <Button disabled={busy || !!preview.error || preview.dates.length === 0} onClick={() => void submit()}>
                <Repeat className="h-4 w-4" />
                {busy ? t("Création…") : `${t("Créer")} ${preview.dates.length} ${t("trajet(s)")}`}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SaveTemplateDialog({ trip, open, onOpenChange }: { trip: ApiTrip; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLang();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setName(trip.missionObject ?? "");
      setError(null);
      setSaved(false);
    }
  }, [open, trip.missionObject]);

  async function submit() {
    const clean = cleanTemplateName(name);
    if (!clean) {
      setError(t("Le nom du modèle est obligatoire (80 caractères au plus)."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createTripTemplate(trip.id, clean);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Enregistrer comme modèle")}</DialogTitle>
          <DialogDescription>{t("Le modèle garde la trame du trajet (départ, arrêts, manifeste, ressources proposées), jamais ses relevés.")}</DialogDescription>
        </DialogHeader>
        {saved ? (
          <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
            {t("Modèle enregistré.")}{" "}
            <Link href="/dashboard/manager/trips/templates" className="text-primary hover:underline">{t("Voir les modèles")}</Link>
          </p>
        ) : (
          <div className="space-y-2">
            <Label>{t("Nom du modèle")}</Label>
            <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t("Ex : tournée du lundi")} />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{saved ? t("Fermer") : t("Annuler")}</Button>
          {!saved && (
            <Button disabled={busy} onClick={() => void submit()}>
              <BookmarkPlus className="h-4 w-4" />
              {t("Enregistrer")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelSeriesDialog({
  seriesId,
  upcoming,
  open,
  onOpenChange,
  onDone,
}: {
  seriesId: string;
  upcoming: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const { t } = useLang();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<CancelReport | null>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
      setReport(null);
    }
  }, [open]);

  async function submit() {
    if (!reason.trim()) {
      setError(t("Le motif de l'annulation est obligatoire."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await cancelUpcomingSeries(seriesId, reason.trim());
      setReport(result);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Annuler les trajets à venir de la série")}</DialogTitle>
          <DialogDescription>
            {upcoming} {t("trajet(s) encore planifié(s) seront annulés ; les trajets partis ou terminés ne changent pas. Chaque chauffeur est prévenu.")}
          </DialogDescription>
        </DialogHeader>
        {report ? (
          <div className="space-y-2 text-sm">
            <p>
              <strong>{report.cancelled}</strong> {t("trajet(s) annulé(s)")}
              {report.failed > 0 ? ` · ${report.failed} ${t("en échec")}` : ""}
            </p>
            {report.trips.filter((x) => x.outcome === "FAILED").map((x) => (
              <p key={x.tripId} className="text-xs text-destructive">{x.tripCode} : {x.reason}</p>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            <Label>{t("Motif")} *</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Fermer")}</Button>
          {!report && (
            <Button variant="destructive" disabled={busy} onClick={() => void submit()}>
              <CalendarX className="h-4 w-4" />
              {t("Annuler les trajets à venir")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Actions « Dupliquer » et « Répéter » d'une ligne de la liste des trajets. */
export function TripRowRepeatButtons({ trip, onDone }: { trip: ApiTrip; onDone?: () => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Link
        href={duplicateTripHref(trip.id)}
        className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
        aria-label={t("Dupliquer")}
        title={t("Dupliquer")}
      >
        <Copy className="h-4 w-4" />
      </Link>
      <button
        type="button"
        className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
        aria-label={t("Répéter")}
        title={t("Répéter")}
        onClick={() => setOpen(true)}
      >
        <Repeat className="h-4 w-4" />
      </button>
      <TripRepeatDialog trip={trip} open={open} onOpenChange={setOpen} onDone={onDone} />
    </>
  );
}
