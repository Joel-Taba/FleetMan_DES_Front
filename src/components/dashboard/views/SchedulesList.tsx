"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Plus, Send, Archive, Pencil, Eye } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  archiveScheduleOfflineAware,
  createScheduleOfflineAware,
  publishScheduleOfflineAware,
} from "@/lib/offline/mutations/schedule-mutations";
import { useManagerFleets, useManagerSchedules } from "@/lib/offline/hooks/useManagerResources";
import { ScheduleSyncBadge } from "@/components/offline/EntitySyncBadges";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { appLocale } from "@/lib/i18n-messages";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";

const statusVariant: Record<string, "muted" | "success" | "default" | "outline"> = {
  DRAFT: "muted",
  PUBLISHED: "success",
  ACTIVE: "default",
  ARCHIVED: "outline",
};

export function SchedulesList() {
  const { t } = useLang();
  const { data: schedules, loading, error, refetch } = useManagerSchedules();
  const { fleetId: scopeFleet } = useFleetScope();
  const { data: fleets } = useManagerFleets();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "archived" ? "archived" : "current";
  const scopedSchedules = schedules.filter((s) => !scopeFleet || s.fleetId === scopeFleet);
  const archived = scopedSchedules.filter((s) => s.status === "ARCHIVED");
  const current = scopedSchedules.filter((s) => s.status !== "ARCHIVED");
  const visible = tab === "archived" ? archived : current;
  const [form, setForm] = useState({
    title: "",
    fleetId: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.fleetId) return;
    setSubmitting(true);
    try {
      await createScheduleOfflineAware({
        fleetId: form.fleetId,
        title: form.title.trim(),
        periodType: "WEEKLY",
        startDate: form.startDate,
        endDate: form.endDate,
      });
      setDialogOpen(false);
      setForm({
        title: "",
        fleetId: fleets?.[0]?.id ?? "",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      });
      refetch();
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublish(id: string) {
    if (typeof window !== "undefined"
        && !window.confirm(t("Publier ce programme ? Chaque chauffeur concerné sera notifié de ses postes."))) return;
    setActionId(id);
    setActionError(null);
    try {
      await publishScheduleOfflineAware(id);
      refetch();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t("Action impossible."));
    } finally {
      setActionId(null);
    }
  }

  async function handleArchive(id: string) {
    setActionId(id);
    setActionError(null);
    try {
      await archiveScheduleOfflineAware(id);
      refetch();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t("Action impossible."));
      refetch();
    } finally {
      setActionId(null);
    }
  }

  return (
    <div>
      <PageHeader title={t("Plannings de service")} description={t("Planifiez et publiez vos plannings.")}>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => setForm((f) => ({ ...f, fleetId: f.fleetId || fleets?.[0]?.id || "" }))}>
              <Plus className="h-4 w-4" /> {t("Nouveau planning")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t("Nouveau planning")}</DialogTitle></DialogHeader>
            <form className="space-y-4" onSubmit={handleCreate}>
              <div className="space-y-2">
                <Label>{t("Titre")}</Label>
                <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
              </div>
              <div className="space-y-2">
                <Label>{t("Flotte")}</Label>
                <select
                  className="h-11 w-full rounded-lg border px-3 text-sm"
                  value={form.fleetId}
                  onChange={(e) => setForm((f) => ({ ...f, fleetId: e.target.value }))}
                  required
                >
                  {(fleets ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("Début")}</Label>
                  <Input type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} required />
                </div>
                <div className="space-y-2">
                  <Label>{t("Fin")}</Label>
                  <Input type="date" value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} required />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>{t("Annuler")}</Button>
                <Button type="submit" disabled={submitting}>{submitting ? t("Création…") : t("Créer")}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>
      <FleetScopeNotice />
      <Tabs value={tab} onValueChange={(v) => router.replace(`/dashboard/manager/schedules${v === "archived" ? "?tab=archived" : ""}`, { scroll: false })}>
        <TabsList className="mb-4">
          <TabsTrigger value="current">{t("En cours et à venir")} ({current.length})</TabsTrigger>
          <TabsTrigger value="archived">{t("Archivés")} ({archived.length})</TabsTrigger>
        </TabsList>
      </Tabs>
      {actionError && <p className="mb-3 text-sm text-destructive">{actionError}</p>}
      <DataGate
        loading={loading}
        error={error}
        empty={visible.length === 0}
        emptyMessage={tab === "archived" ? t("Aucun planning archivé.") : t("Aucun planning en cours ni à venir.")}
      >
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
              <tr>
                <th>{t("Titre")}</th>
                <th>{t("Période")}</th>
                <th>{t("Statut")}</th>
                <th>{t("Type")}</th>
                <th className="text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/dashboard/manager/schedules/${s.id}`} className="hover:text-primary">
                      {s.title}
                      <ScheduleSyncBadge entityId={s.id} />
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {new Date(s.startDate).toLocaleDateString(appLocale())} → {new Date(s.endDate).toLocaleDateString(appLocale())}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={statusVariant[s.status] ?? "outline"}>{codeLabel(s.status)}</Badge>
                    {s.status === "PUBLISHED" && (s.upcomingShifts ?? 0) > 0 && (
                      <Badge
                        variant={(s.acknowledgedShifts ?? 0) >= (s.upcomingShifts ?? 0) ? "success" : "warning"}
                        className="ml-1.5"
                        title={
                          s.changedUnacknowledged
                            ? `${s.changedUnacknowledged} ${t("poste(s) modifié(s) après publication")} · ${t("Non lu")}`
                            : t("Accusés de réception")
                        }
                      >
                        {s.acknowledgedShifts ?? 0}/{s.upcomingShifts} {t("lus")}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">{codeLabel(s.periodType)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {s.status === "DRAFT" && (
                        <>
                          <Tooltip label={t("Modifier")}>
                            <Link href={`/dashboard/manager/schedules/${s.id}`}>
                              <Button size="sm" variant="ghost" aria-label={t("Modifier")}><Pencil className="h-4 w-4" /></Button>
                            </Link>
                          </Tooltip>
                          <Tooltip label={t("Publier")}>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={t("Publier")}
                              disabled={actionId === s.id}
                              onClick={() => handlePublish(s.id)}
                            >
                              <Send className="h-4 w-4" />
                            </Button>
                          </Tooltip>
                        </>
                      )}
                      {s.status === "PUBLISHED" && (
                        <Tooltip label={t("Archiver")}>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t("Archiver")}
                            disabled={actionId === s.id}
                            onClick={() => handleArchive(s.id)}
                          >
                            <Archive className="h-4 w-4" />
                          </Button>
                        </Tooltip>
                      )}
                      <Tooltip label={t("Voir les détails")}>
                        <Link
                          href={`/dashboard/manager/schedules/${s.id}`}
                          className="flex rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                          aria-label={t("Voir les détails")}
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Tooltip>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataGate>
    </div>
  );
}
