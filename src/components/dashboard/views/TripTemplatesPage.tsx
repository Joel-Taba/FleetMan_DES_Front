"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Check, MapPin, Pencil, Play, Trash2, X } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useApiQuery } from "@/hooks/use-api-query";
import { deleteTripTemplate, fetchTripTemplates, renameTripTemplate } from "@/lib/api/trip-repeat";
import { cleanTemplateName, type TemplateView } from "@/lib/trips/repeat";
import { useFleetScope } from "@/lib/fleets/scope";
import { useLang } from "@/lib/i18n";

export function templatePlanHref(templateId: string) {
  return `/dashboard/manager/trips/plan?fromTemplate=${encodeURIComponent(templateId)}`;
}

const durationLabel = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}` : `${m} min`;
};

/** Modèles de trajet des flottes visibles : créer un trajet, renommer, supprimer. */
export function TripTemplatesPage() {
  const { t } = useLang();
  const { fleetId } = useFleetScope();
  const { data, loading, error, refetch } = useApiQuery(() => fetchTripTemplates(fleetId ?? undefined), [fleetId]);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const templates = data ?? [];

  async function rename(tpl: TemplateView) {
    const clean = cleanTemplateName(name);
    if (!clean) {
      setActionError(t("Le nom du modèle est obligatoire (80 caractères au plus)."));
      return;
    }
    try {
      await renameTripTemplate(tpl.id, clean);
      setEditing(null);
      setActionError(null);
      await refetch();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t("Action impossible."));
    }
  }

  async function remove(tpl: TemplateView) {
    if (!window.confirm(`${t("Supprimer le modèle")} « ${tpl.name} » ?`)) return;
    try {
      await deleteTripTemplate(tpl.id);
      setActionError(null);
      await refetch();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : t("Action impossible."));
    }
  }

  return (
    <div>
      <Link href="/dashboard/manager/trips" className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> {t("Trajets")}
      </Link>
      <PageHeader
        title={t("Modèles de trajet")}
        description={t("Trajets habituels enregistrés : planifiez-en un nouveau sans tout ressaisir. Pour créer un modèle, ouvrez un trajet puis « Enregistrer comme modèle ».")}
      />
      {actionError && <p className="mb-4 text-sm text-destructive">{actionError}</p>}
      <DataGate loading={loading} error={error} empty={templates.length === 0} emptyMessage={t("Aucun modèle de trajet pour l'instant.")}>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((tpl) => {
            const first = tpl.content.stops[0]?.location;
            const last = tpl.content.stops[tpl.content.stops.length - 1]?.location;
            return (
              <li key={tpl.id} className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-dashboard">
                {editing === tpl.id ? (
                  <div className="flex gap-2">
                    <Input value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} />
                    <Button size="icon" aria-label={t("Enregistrer")} onClick={() => void rename(tpl)}>
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={t("Annuler")} onClick={() => setEditing(null)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{tpl.name}</p>
                      {tpl.fleetName && <Badge variant="outline" className="mt-1">{tpl.fleetName}</Badge>}
                    </div>
                    {tpl.canEdit && (
                      <div className="flex shrink-0">
                        <Button size="icon" variant="ghost" aria-label={t("Renommer")} onClick={() => { setEditing(tpl.id); setName(tpl.name); }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="text-destructive" aria-label={t("Supprimer")} onClick={() => void remove(tpl)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0">
                    {tpl.content.departureLocation ?? t("Départ")} → {last ?? "-"}
                    {tpl.content.stops.length > 1 && first ? ` (${tpl.content.stops.length} ${t("arrêts")})` : ""}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {(tpl.content.startTime ?? "").slice(0, 5)} · {durationLabel(tpl.content.durationMinutes)}
                  {tpl.content.details.length ? ` · ${tpl.content.details.length} ${t("ligne(s) de manifeste")}` : ""}
                  {tpl.content.missionObject ? ` · ${tpl.content.missionObject}` : ""}
                </p>
                <Button size="sm" className="mt-auto gap-1.5 self-start" asChild>
                  <Link href={templatePlanHref(tpl.id)}>
                    <Play className="h-4 w-4" />
                    {t("Créer un trajet depuis ce modèle")}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      </DataGate>
    </div>
  );
}
