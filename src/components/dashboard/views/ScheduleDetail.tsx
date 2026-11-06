"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckCheck,
  Clock,
  Copy,
  Moon,
  Pencil,
  Plus,
  Send,
  Trash2,
  UserX,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { MetricTile, ProgressMeter, SectionCard } from "../DashboardKit";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  archiveSchedule,
  fetchSchedule,
  fetchScheduleAssignments,
  fetchWorkRules,
  publishSchedule,
} from "@/lib/api/manager";
import type { AssignmentResponse } from "@/lib/api/types/manager";
import { driverLabel, vehiclePlateById } from "@/lib/api/mappers/manager";
import {
  useManagerDrivers,
  useManagerFleets,
  useManagerSchedules,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { appLocale } from "@/lib/i18n-messages";
import { ShiftAckBadge, ShiftTrace, useShiftActions } from "../planning/useShiftActions";
import { DuplicateScheduleDialog } from "../planning/DuplicateScheduleDialog";
import { errorMessage, formatHours, hoursBetween, isPublishedStatus } from "../planning/planning-utils";

const statusVariant: Record<string, "muted" | "success" | "default" | "outline"> = {
  DRAFT: "muted",
  PUBLISHED: "success",
  ACTIVE: "default",
  ARCHIVED: "outline",
};

/** Postes qui occupent réellement le chauffeur (hors annulés et absences). */
const ACTIVE_STATUSES = new Set(["PENDING", "IN_PROGRESS", "COMPLETED"]);

function time(iso: string): string {
  return iso.slice(11, 16);
}

export function ScheduleDetail({ id }: { id: string }) {
  const { t } = useLang();
  const { data: schedule, loading, error, refetch } = useApiQuery(() => fetchSchedule(id), [id]);
  const { data: shiftsPage, refetch: refetchShifts } = useApiQuery(() => fetchScheduleAssignments(id), [id]);
  const { data: rules } = useApiQuery(fetchWorkRules, []);
  const { data: vehicles } = useManagerVehicles();
  const { data: drivers } = useManagerDrivers();
  const { data: fleets } = useManagerFleets();
  const { data: schedules } = useManagerSchedules();
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [duplicateOpen, setDuplicateOpen] = useState(false);

  const allSchedules = useMemo(() => {
    const list = schedules ?? [];
    return schedule ? [schedule, ...list.filter((s) => s.id !== schedule.id)] : list;
  }, [schedules, schedule]);

  const actions = useShiftActions({
    schedules: allSchedules,
    fleets: fleets ?? [],
    vehicles: vehicles ?? [],
    drivers: drivers ?? [],
    onChanged: () => {
      void refetchShifts();
      void refetch();
    },
  });

  const shifts = useMemo(
    () => [...(shiftsPage?.content ?? [])].sort((a, b) => a.startDatetime.localeCompare(b.startDatetime)),
    [shiftsPage]
  );
  const active = useMemo(() => shifts.filter((s) => ACTIVE_STATUSES.has(s.status)), [shifts]);
  const published = isPublishedStatus(schedule?.status);
  const upcoming = active.filter((s) => s.status === "PENDING" || s.status === "IN_PROGRESS");
  const acknowledged = upcoming.filter((s) => s.acknowledgedAt).length;
  const totalHours = active.reduce((sum, s) => sum + hoursBetween(s.startDatetime, s.endDatetime), 0);
  const changed = shifts.filter((s) => s.changeReason).length;

  const byDay = useMemo(() => {
    const map = new Map<string, AssignmentResponse[]>();
    for (const s of shifts) {
      const day = s.startDatetime.slice(0, 10);
      map.set(day, [...(map.get(day) ?? []), s]);
    }
    return [...map.entries()];
  }, [shifts]);

  // Charge par chauffeur rapportée au plafond hebdomadaire sur la durée du planning.
  const weeks = schedule
    ? Math.max(1, (new Date(`${schedule.endDate}T12:00:00`).getTime() - new Date(`${schedule.startDate}T12:00:00`).getTime()) / (7 * 86400000) + 1 / 7)
    : 1;
  const load = useMemo(() => {
    const map = new Map<string, { shifts: number; hours: number }>();
    for (const s of active) {
      const cur = map.get(s.driverId) ?? { shifts: 0, hours: 0 };
      map.set(s.driverId, { shifts: cur.shifts + 1, hours: cur.hours + hoursBetween(s.startDatetime, s.endDatetime) });
    }
    return [...map.entries()].sort((a, b) => b[1].hours - a[1].hours);
  }, [active]);

  const driverName = (driverId: string) => {
    const d = (drivers ?? []).find((x) => x.userId === driverId);
    return d ? driverLabel(d) : driverId.slice(0, 8);
  };
  const fleetName = (fleets ?? []).find((f) => f.id === schedule?.fleetId)?.name;

  async function run(action: () => Promise<unknown>) {
    setActing(true);
    setActionError(null);
    try {
      await action();
      await refetch();
    } catch (err) {
      setActionError(errorMessage(err, t("Action impossible.")));
    } finally {
      setActing(false);
    }
  }

  function handlePublish() {
    if (!window.confirm(t("Publier ce programme ? Chaque chauffeur concerné sera notifié de ses postes."))) return;
    void run(() => publishSchedule(id));
  }

  const fmtDay = (day: string) =>
    new Date(`${day}T12:00:00`).toLocaleDateString(appLocale(), { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <Link
        href="/dashboard/manager/schedules"
        className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("Retour aux plannings")}
      </Link>

      <DataGate loading={loading} error={error}>
        {schedule && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-gradient-to-r from-primary to-primary/80 p-6 text-white shadow-dashboard">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Badge variant={statusVariant[schedule.status] ?? "outline"} className="mb-2 bg-white/90 dark:bg-card/90">
                    {codeLabel(schedule.status)}
                  </Badge>
                  <h1 className="font-display text-2xl font-bold sm:text-3xl">{schedule.title}</h1>
                  <p className="mt-2 text-white/80">
                    {new Date(`${schedule.startDate}T12:00:00`).toLocaleDateString(appLocale())} →{" "}
                    {new Date(`${schedule.endDate}T12:00:00`).toLocaleDateString(appLocale())}
                  </p>
                  <p className="mt-1 text-sm text-white/70">
                    {codeLabel(schedule.periodType)}{fleetName ? ` · ${fleetName}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {schedule.status === "DRAFT" && (
                    <Button variant="secondary" size="sm" disabled={acting} onClick={handlePublish}>
                      <Send className="h-4 w-4" /> {t("Publier")}
                    </Button>
                  )}
                  {schedule.status === "PUBLISHED" && (
                    <Button variant="secondary" size="sm" disabled={acting} onClick={() => void run(() => archiveSchedule(id))}>
                      <Archive className="h-4 w-4" /> {t("Archiver")}
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setDuplicateOpen(true)}>
                    <Copy className="h-4 w-4" /> {t("Dupliquer")}
                  </Button>
                  {schedule.status !== "ARCHIVED" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => actions.openCreate({ scheduleId: schedule.id, fleetId: schedule.fleetId })}
                    >
                      <Plus className="h-4 w-4" /> {t("Ajouter un poste")}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {actionError && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{actionError}</p>
            )}
            {published && (
              <p className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-muted-foreground">
                {t("Planning publié : chaque changement doit être motivé ; le chauffeur est notifié et doit accuser réception.")}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricTile icon={CalendarDays} label={t("Postes")} value={active.length} hint={`${shifts.length - active.length} ${t("annulé(s) ou absence(s)")}`} />
              <MetricTile icon={Users} label={t("Chauffeurs mobilisés")} value={load.length} tone="success" />
              <MetricTile icon={Clock} label={t("Heures planifiées")} value={formatHours(totalHours)} tone="muted" />
              {published ? (
                <MetricTile
                  icon={CheckCheck}
                  label={t("Accusés de réception")}
                  value={`${acknowledged}/${upcoming.length}`}
                  hint={changed ? `${changed} ${t("poste(s) modifié(s) après publication")}` : undefined}
                  tone={acknowledged === upcoming.length ? "success" : "warning"}
                />
              ) : (
                <MetricTile icon={Send} label={t("Statut")} value={codeLabel(schedule.status)} hint={t("Les chauffeurs voient leurs postes à la publication.")} tone="muted" />
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-4 xl:col-span-2">
                {byDay.length === 0 ? (
                  <SectionCard title={t("Postes")} icon={CalendarDays}>
                    <p className="text-sm text-muted-foreground">{t("Aucun poste dans ce planning pour l'instant.")}</p>
                  </SectionCard>
                ) : (
                  byDay.map(([day, list]) => (
                    <SectionCard key={day} title={fmtDay(day)} description={`${list.length} ${t("poste(s)")}`} icon={CalendarDays} flush>
                      <ul className="divide-y">
                        {list.map((s) => {
                          const night = s.endDatetime.slice(0, 10) !== s.startDatetime.slice(0, 10);
                          const inactive = !ACTIVE_STATUSES.has(s.status);
                          return (
                            <li
                              key={s.id}
                              className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 px-5 py-3 md:grid-cols-[6rem_minmax(0,1fr)_6.5rem_11.5rem_8rem] ${inactive ? "opacity-60" : ""}`}
                            >
                              <div className="font-semibold tabular-nums">
                                {time(s.startDatetime)}–{time(s.endDatetime)}
                                {night && <Moon className="ml-1 inline h-3.5 w-3.5 text-primary" aria-label={t("Poste de nuit")} />}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-medium">{driverName(s.driverId)}</p>
                                <ShiftTrace assignment={s} />
                              </div>
                              <div><LicensePlate plate={vehiclePlateById(vehicles ?? [], s.vehicleId) ?? "-"} /></div>
                              <div className="flex items-center gap-1.5">
                                <Badge variant="outline">{codeLabel(s.status)}</Badge>
                                <ShiftAckBadge assignment={s} published={published} />
                              </div>
                              {schedule.status !== "ARCHIVED" && (
                                <div className="flex justify-end">
                                  {s.status === "PENDING" && (
                                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title={t("Modifier le poste")} onClick={() => actions.openEdit(s)}>
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {s.status === "PENDING" && (
                                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title={t("Chauffeur absent")} onClick={() => actions.openNoShow(s)}>
                                      <UserX className="h-4 w-4" />
                                    </Button>
                                  )}
                                  {(s.status === "PENDING" || s.status === "IN_PROGRESS") && (
                                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title={t("Annuler le poste")} onClick={() => actions.openCancel(s)}>
                                      <XCircle className="h-4 w-4 text-destructive" />
                                    </Button>
                                  )}
                                  {(s.status === "PENDING" || s.status === "CANCELLED" || s.status === "NO_SHOW") && (
                                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title={t("Supprimer le poste")} onClick={() => actions.openDelete(s)}>
                                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                                    </Button>
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </SectionCard>
                  ))
                )}
              </div>

              <div className="space-y-4">
                <SectionCard
                  title={t("Charge par chauffeur")}
                  description={rules ? `${t("Plafond")} : ${rules.maxWeeklyHours} h / ${t("semaine")}` : undefined}
                  icon={Users}
                >
                  {load.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("Aucun chauffeur affecté.")}</p>
                  ) : (
                    <div className="space-y-4">
                      {load.map(([driverId, l]) => {
                        const max = (rules?.maxWeeklyHours ?? 60) * weeks;
                        const ratio = l.hours / max;
                        return (
                          <ProgressMeter
                            key={driverId}
                            label={`${driverName(driverId)} · ${l.shifts} ${t("poste(s)")}`}
                            value={l.hours}
                            max={max}
                            display={formatHours(l.hours)}
                            tone={ratio > 1 ? "destructive" : ratio > 0.85 ? "warning" : "success"}
                          />
                        );
                      })}
                    </div>
                  )}
                </SectionCard>

                {rules && (
                  <SectionCard title={t("Règles de temps de travail")} icon={Clock}>
                    <ul className="space-y-1.5 text-sm text-muted-foreground">
                      <li>{t("Poste maximum")} : <span className="font-medium text-foreground">{rules.maxShiftHours} h</span></li>
                      <li>{t("Repos minimum entre deux postes")} : <span className="font-medium text-foreground">{rules.minRestHours} h</span></li>
                      <li>{t("Plafond hebdomadaire")} : <span className="font-medium text-foreground">{rules.maxWeeklyHours} h</span></li>
                      <li>{t("Jours consécutifs maximum")} : <span className="font-medium text-foreground">{rules.maxConsecutiveDays}</span></li>
                    </ul>
                  </SectionCard>
                )}

                <SectionCard title={t("Notes")}>
                  <p className="text-sm text-muted-foreground">{schedule.notes ?? t("Aucune note pour ce planning.")}</p>
                  <p className="mt-4 text-xs text-muted-foreground">
                    {t("Créé le")} {new Date(schedule.createdAt).toLocaleString(appLocale())}
                  </p>
                </SectionCard>
              </div>
            </div>

            <DuplicateScheduleDialog open={duplicateOpen} onOpenChange={setDuplicateOpen} schedule={schedule} drivers={drivers ?? []} />
            {actions.dialogs}
          </div>
        )}
      </DataGate>
    </div>
  );
}
