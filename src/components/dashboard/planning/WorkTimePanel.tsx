"use client";

import { useEffect, useState } from "react";
import { Clock, Moon, Pencil, Plus, Save, Trash2, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard } from "../DashboardKit";
import { DataGate } from "../DataGate";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  createShiftTemplate,
  deleteShiftTemplate,
  fetchShiftTemplates,
  fetchWorkRules,
  updateShiftTemplate,
  updateWorkRules,
} from "@/lib/api/manager";
import type { ShiftTemplate, WorkRules } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { durationHours, errorMessage, formatHours, hhmm } from "./planning-utils";

const RULE_FIELDS: { key: keyof WorkRules; label: string; hint: string; unit: string; min: number; max: number; step: number }[] = [
  { key: "maxShiftHours", label: "Durée maximale d'un poste", hint: "Au-delà, un motif est exigé à la création du poste.", unit: "h", min: 1, max: 24, step: 0.5 },
  { key: "minRestHours", label: "Repos minimum entre deux postes", hint: "Temps libre entre la fin d'un poste et le début du suivant.", unit: "h", min: 0, max: 24, step: 0.5 },
  { key: "maxWeeklyHours", label: "Plafond hebdomadaire", hint: "Total des postes sur 7 jours glissants.", unit: "h", min: 1, max: 168, step: 1 },
  { key: "maxConsecutiveDays", label: "Jours consécutifs maximum", hint: "Nombre de jours travaillés d'affilée avant un jour de repos.", unit: "j", min: 1, max: 31, step: 1 },
];

/** Règles de temps de travail (réglées par l'administrateur) et modèles de postes de l'entreprise. */
export function WorkTimePanel({ readOnly }: { readOnly: boolean }) {
  const { t } = useLang();
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <WorkRulesCard readOnly={readOnly} />
      <ShiftTemplatesCard />
      <p className="text-xs text-muted-foreground xl:col-span-2">
        {t("Ces règles s'appliquent à chaque poste créé ou modifié. Un dépassement reste possible avec un motif écrit, conservé sur le poste.")}
      </p>
    </div>
  );
}

function WorkRulesCard({ readOnly }: { readOnly: boolean }) {
  const { t } = useLang();
  const { data, loading, error, refetch } = useApiQuery(fetchWorkRules, []);
  const [form, setForm] = useState<WorkRules | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const dirty = !!form && !!data && RULE_FIELDS.some((f) => form[f.key] !== data[f.key]);

  async function save() {
    if (!form) return;
    setSaving(true);
    setMessage(null);
    try {
      await updateWorkRules(form);
      setMessage({ ok: true, text: t("Règles enregistrées.") });
      await refetch();
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err, t("Enregistrement impossible.")) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard
      title={t("Règles de temps de travail")}
      description={readOnly ? t("Fixées par l'administrateur de l'entreprise.") : t("Appliquées à toutes vos flottes.")}
      icon={Timer}
    >
      <DataGate loading={loading} error={error}>
        {form && (
          <div className="space-y-4">
            {RULE_FIELDS.map((f) => (
              <div key={f.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t(f.label)}</p>
                  <p className="text-xs text-muted-foreground">{t(f.hint)}</p>
                </div>
                {readOnly ? (
                  <span className="text-lg font-semibold tabular-nums">{form[f.key]} {f.unit}</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      className="h-10 w-24 text-right"
                      min={f.min}
                      max={f.max}
                      step={f.step}
                      value={form[f.key]}
                      onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                    />
                    <span className="w-4 text-sm text-muted-foreground">{f.unit}</span>
                  </div>
                )}
              </div>
            ))}
            {message && (
              <p role="status" className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>{message.text}</p>
            )}
            {!readOnly && (
              <div className="flex justify-end gap-2">
                <Button variant="secondary" disabled={!dirty || saving} onClick={() => data && setForm(data)}>{t("Annuler")}</Button>
                <Button disabled={!dirty || saving} onClick={() => void save()}>
                  <Save className="h-4 w-4" /> {saving ? t("Enregistrement…") : t("Enregistrer")}
                </Button>
              </div>
            )}
          </div>
        )}
      </DataGate>
    </SectionCard>
  );
}

type TemplateForm = { id?: string; name: string; startTime: string; endTime: string };

function ShiftTemplatesCard() {
  const { t } = useLang();
  const { data, loading, error, refetch } = useApiQuery(fetchShiftTemplates, []);
  const [form, setForm] = useState<TemplateForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    if (!form || !form.name.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const body = { name: form.name.trim(), startTime: form.startTime, endTime: form.endTime };
      if (form.id) await updateShiftTemplate(form.id, body);
      else await createShiftTemplate(body);
      setForm(null);
      await refetch();
    } catch (err) {
      setMessage(errorMessage(err, t("Enregistrement impossible.")));
    } finally {
      setBusy(false);
    }
  }

  async function remove(tpl: ShiftTemplate) {
    if (!window.confirm(`${t("Supprimer le modèle")} « ${tpl.name} » ?`)) return;
    setMessage(null);
    try {
      await deleteShiftTemplate(tpl.id);
      await refetch();
    } catch (err) {
      setMessage(errorMessage(err, t("Suppression impossible.")));
    }
  }

  return (
    <SectionCard
      title={t("Modèles de postes")}
      description={t("Créneaux proposés en un clic lors de la planification.")}
      icon={Clock}
      action={
        !form && (
          <Button size="sm" variant="secondary" onClick={() => setForm({ name: "", startTime: "08:00", endTime: "17:00" })}>
            <Plus className="h-4 w-4" /> {t("Ajouter")}
          </Button>
        )
      }
    >
      <DataGate loading={loading} error={error}>
        <div className="space-y-2">
          {form && (
            <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-3">
                  <Label>{t("Nom")}</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("Ex. : Matin")} />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("Début")}</Label>
                  <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("Fin")}</Label>
                  <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
                </div>
                <div className="flex items-end text-xs text-muted-foreground">
                  {form.startTime && form.endTime && form.startTime !== form.endTime
                    ? `${formatHours(durationHours(form.startTime, form.endTime))}${form.endTime < form.startTime ? ` · ${t("nuit")}` : ""}`
                    : null}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setForm(null)}>{t("Annuler")}</Button>
                <Button size="sm" disabled={busy || !form.name.trim() || form.startTime === form.endTime} onClick={() => void save()}>
                  {busy ? t("Enregistrement…") : t("Enregistrer")}
                </Button>
              </div>
            </div>
          )}
          {message && <p className="text-sm text-destructive">{message}</p>}
          {(data ?? []).map((tpl) => {
            const night = hhmm(tpl.endTime) < hhmm(tpl.startTime);
            return (
              <div key={tpl.id} className="flex items-center gap-3 rounded-xl border px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {night ? <Moon className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{tpl.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {hhmm(tpl.startTime)}–{hhmm(tpl.endTime)} · {formatHours(durationHours(tpl.startTime, tpl.endTime))}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  title={t("Modifier")}
                  onClick={() => setForm({ id: tpl.id, name: tpl.name, startTime: hhmm(tpl.startTime), endTime: hhmm(tpl.endTime) })}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" title={t("Supprimer")} onClick={() => void remove(tpl)}>
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            );
          })}
        </div>
      </DataGate>
    </SectionCard>
  );
}
