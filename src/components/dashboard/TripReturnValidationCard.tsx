"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCheck, History, MessageSquareWarning, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SecureImage } from "@/components/ui/secure-image";
import { InfoRow, SectionCard } from "./DashboardKit";
import { useApiQuery } from "@/hooks/use-api-query";
import type { ApiTrip } from "@/lib/api/types/manager";
import { stopTime } from "@/lib/trips/stops";
import { fetchTripClosure, requestTripReturnCorrection, validateTripReturn } from "@/lib/trips/closure-api";
import {
  buildCorrections,
  correctionFormOf,
  declarationStatusLabel,
  ratePer100,
  retainedValues,
  signalLabel,
  type CorrectionForm,
  type DeclarationStatus,
  type ReturnDeclaration,
  type TripClosure,
} from "@/lib/trips/closure";
import { useLang } from "@/lib/i18n";

const STATUS_VARIANT: Record<DeclarationStatus, "default" | "success" | "warning" | "destructive"> = {
  PENDING: "warning",
  VALIDATED: "success",
  CORRECTED: "success",
  CORRECTION_REQUESTED: "destructive",
};

const fmt = (v: number | null | undefined, unit: string) => (v == null ? "-" : `${Number(v).toLocaleString()} ${unit}`);

/** Colonne de valeurs (déclarées ou corrigées). */
function Figures({ title, values, t }: { title: string; values: ReturnType<typeof retainedValues>; t: (k: string) => string }) {
  return (
    <div className="space-y-3 rounded-xl border border-border/60 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <InfoRow label={t("Heure de retour")} value={stopTime(values.returnedAt)} />
        <InfoRow label={t("Lieu de retour")} value={values.returnLocation} />
        <InfoRow label={t("Index kilométrage")} value={fmt(values.returnKmIndex, "km")} />
        <InfoRow label={t("Index carburant (L)")} value={fmt(values.returnFuelIndex, "L")} />
        <InfoRow label={t("Distance")} value={fmt(values.computedDistanceKm, "km")} />
        <InfoRow label={t("Carburant consommé")} value={fmt(values.computedFuelConsumed, "L")} />
        <InfoRow
          label={t("Consommation")}
          value={fmt(ratePer100(values.computedDistanceKm, values.computedFuelConsumed), "L/100 km")}
        />
      </dl>
    </div>
  );
}

/**
 * Clôture en deux temps, côté gestionnaire : retour déclaré par le chauffeur (valeurs, photo du
 * tableau de bord, distance et consommation calculées, signaux), puis validation telle quelle,
 * correction motivée (valeurs déclarées gardées) ou demande de correction au chauffeur.
 */
export function TripReturnValidationCard({ trip, onChanged }: { trip: ApiTrip; onChanged?: () => void }) {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(
    () => fetchTripClosure(trip.id).catch(() => null as TripClosure | null),
    [trip.id, trip.status]
  );
  const [mode, setMode] = useState<"none" | "correct" | "request">("none");
  const [form, setForm] = useState<CorrectionForm | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const closure = data ?? null;
  const current: ReturnDeclaration | null = closure?.current ?? null;
  if (!closure || !current) return null;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setMode("none");
      setReason("");
      await refetch();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  function openCorrection() {
    setForm(correctionFormOf(current as ReturnDeclaration));
    setReason("");
    setError(null);
    setMode("correct");
  }

  function submitCorrection() {
    if (!form || !current) return;
    const built = buildCorrections(form, current, closure?.departureKmIndex ?? null, closure?.tankCapacity ?? null);
    if (built.error) return setError(built.error);
    if (!built.corrections) return setError(t("Aucune valeur corrigée : validez le retour tel quel ou modifiez au moins une valeur."));
    if (!reason.trim()) return setError(t("Le motif est obligatoire."));
    void run(() => validateTripReturn(trip.id, built.corrections ?? undefined, reason.trim()));
  }

  function submitRequest() {
    if (!reason.trim()) return setError(t("Le motif est obligatoire."));
    void run(() => requestTripReturnCorrection(trip.id, reason.trim()));
  }

  const declared = retainedValues({ ...current, correctedValues: null });
  const corrected = current.correctedValues ? retainedValues(current) : null;
  const field = (key: keyof CorrectionForm, value: string) => setForm((f) => (f ? { ...f, [key]: value } : f));

  return (
    <SectionCard
      title={t("Retour déclaré par le chauffeur")}
      description={`${t("Déclaration")} ${current.version} · ${stopTime(current.declaredAt)}`}
      icon={ClipboardCheck}
      action={<Badge variant={STATUS_VARIANT[current.status]}>{declarationStatusLabel(current.status)}</Badge>}
    >
      <div className="space-y-4">
        {current.signals.length > 0 && (
          <ul className="space-y-1 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
            {current.signals.map((s) => (
              <li key={s.code} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <span>
                  <span className="font-medium">{signalLabel(s)}</span>
                  <span className="block text-xs text-muted-foreground">{s.message}</span>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Figures title={t("Valeurs déclarées")} values={declared} t={t} />
          {corrected ? (
            <Figures title={t("Valeurs retenues (corrigées)")} values={corrected} t={t} />
          ) : (
            <div className="space-y-2 rounded-xl border border-border/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Photo du tableau de bord")}</p>
              {current.dashboardPhotoUrl ? (
                <a href={current.dashboardPhotoUrl} target="_blank" rel="noreferrer">
                  <SecureImage
                    src={current.dashboardPhotoUrl}
                    alt={t("Photo du tableau de bord")}
                    className="max-h-64 w-full rounded-lg object-contain"
                    fallback={<p className="text-sm text-muted-foreground">{t("Photo indisponible")}</p>}
                  />
                </a>
              ) : (
                <p className="text-sm text-muted-foreground">{t("Photo indisponible")}</p>
              )}
            </div>
          )}
        </div>

        <dl className="grid gap-3 sm:grid-cols-3">
          <InfoRow label={t("Tracé GPS")} value={fmt(current.gpsDistanceKm, "km")} />
          <InfoRow label={t("Pleins pendant le trajet")} value={fmt(closure.refueledLiters, "L")} />
          <InfoRow label={t("Consommation moyenne du véhicule")} value={fmt(closure.averageFuelConsumption, "L/100 km")} />
          {current.notes ? (
            <div className="sm:col-span-3"><InfoRow label={t("Remarques du chauffeur")} value={current.notes} /></div>
          ) : null}
          {current.reviewReason ? (
            <div className="sm:col-span-3"><InfoRow label={t("Motif du gestionnaire")} value={current.reviewReason} /></div>
          ) : null}
        </dl>

        {closure.correctionRequested && (
          <p className="flex items-center gap-2 rounded-xl bg-muted/60 p-3 text-sm">
            <MessageSquareWarning className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t("Correction demandée au chauffeur : en attente de sa nouvelle déclaration.")}
          </p>
        )}

        {closure.awaitingValidation && mode === "none" && (
          <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
            <Button size="sm" className="gap-1.5" disabled={busy} onClick={() => void run(() => validateTripReturn(trip.id))}>
              <CheckCircle2 className="h-4 w-4" />
              {t("Valider tel quel")}
            </Button>
            <Button size="sm" variant="secondary" className="gap-1.5" disabled={busy} onClick={openCorrection}>
              <Pencil className="h-4 w-4" />
              {t("Corriger puis valider")}
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={busy} onClick={() => { setReason(""); setError(null); setMode("request"); }}>
              <MessageSquareWarning className="h-4 w-4" />
              {t("Demander une correction au chauffeur")}
            </Button>
          </div>
        )}

        {mode === "correct" && form && (
          <div className="space-y-3 border-t border-border/60 pt-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1"><Label>{t("Date de retour")}</Label><Input type="date" value={form.returnDate} onChange={(e) => field("returnDate", e.target.value)} /></div>
              <div className="space-y-1"><Label>{t("Heure de retour")}</Label><Input type="time" value={form.returnTime} onChange={(e) => field("returnTime", e.target.value)} /></div>
              <div className="space-y-1"><Label>{t("Lieu de retour")}</Label><Input value={form.returnLocation} onChange={(e) => field("returnLocation", e.target.value)} /></div>
              <div className="space-y-1"><Label>{t("Index kilométrage")}</Label><Input inputMode="decimal" value={form.returnKmIndex} onChange={(e) => field("returnKmIndex", e.target.value)} /></div>
              <div className="space-y-1"><Label>{t("Index carburant (L)")}</Label><Input inputMode="decimal" value={form.returnFuelIndex} onChange={(e) => field("returnFuelIndex", e.target.value)} /></div>
            </div>
            <div className="space-y-1">
              <Label>{t("Motif de la correction")}</Label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Ex. : index lu sur la photo du tableau de bord")} />
            </div>
            <p className="text-xs text-muted-foreground">{t("Les valeurs déclarées par le chauffeur restent dans l'historique.")}</p>
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={submitCorrection}>{t("Corriger et valider")}</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("none")}>{t("Annuler")}</Button>
            </div>
          </div>
        )}

        {mode === "request" && (
          <div className="space-y-3 border-t border-border/60 pt-4">
            <div className="space-y-1">
              <Label>{t("Motif de la demande")}</Label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Ex. : photo illisible, index carburant à vérifier")} />
            </div>
            <p className="text-xs text-muted-foreground">{t("Le chauffeur est prévenu et redéclare son retour ; le trajet reste à valider.")}</p>
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={submitRequest}>{t("Envoyer la demande")}</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("none")}>{t("Annuler")}</Button>
            </div>
          </div>
        )}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        {closure.history.length > 1 && (
          <details className="rounded-xl border border-border/60 p-3 text-sm">
            <summary className="flex cursor-pointer items-center gap-2 font-medium">
              <History className="h-4 w-4" aria-hidden="true" />
              {t("Déclarations précédentes")} ({closure.history.length - 1})
            </summary>
            <ul className="mt-2 divide-y divide-border/60">
              {closure.history.slice(1).map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {t("Déclaration")} {d.version} · {stopTime(d.declaredAt)} · {fmt(d.returnKmIndex, "km")} · {fmt(d.returnFuelIndex, "L")}
                    {d.reviewReason ? <span className="block text-xs text-muted-foreground">{t("Motif")} : {d.reviewReason}</span> : null}
                  </span>
                  <Badge variant={STATUS_VARIANT[d.status]}>{declarationStatusLabel(d.status)}</Badge>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </SectionCard>
  );
}
