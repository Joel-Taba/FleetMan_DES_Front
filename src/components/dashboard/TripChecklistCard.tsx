"use client";

import { useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, ClipboardCheck, ShieldOff, ShieldCheck, Wrench } from "lucide-react";
import { SectionCard } from "./DashboardKit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useApiQuery } from "@/hooks/use-api-query";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import { decideTripChecklist, fetchTripChecklist, submitTripChecklist, waiveTripChecklist } from "@/lib/api/trip-checklist";
import type { ApiTrip } from "@/lib/api/types/manager";
import { openSecureFile, useSecureFile } from "@/lib/files/secure-file";
import { useLang } from "@/lib/i18n";
import {
  CHECKLIST_STATE_LABELS,
  checklistItemsFor,
  checklistStateVariant,
  emptyAnswers,
  evaluateChecklist,
  type ChecklistAnswer,
  type ChecklistDecision,
  type TripChecklistView,
} from "@/lib/trips/checklist";
import { stopTime } from "@/lib/trips/stops";
import { cn } from "@/lib/utils";

function PhotoThumb({ url }: { url: string }) {
  const { t } = useLang();
  const { src, loading } = useSecureFile(url);
  return (
    <button
      type="button"
      className="mt-1 flex items-center gap-2 rounded-lg border border-border/60 p-1 pr-3 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary"
      onClick={() => void openSecureFile(url).catch(() => undefined)}
      aria-label={t("Voir la photo du défaut")}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={t("Photo du défaut")} className="h-12 w-12 rounded-md object-cover" />
      ) : (
        <span className="flex h-12 w-12 items-center justify-center rounded-md bg-muted">{loading ? "…" : "-"}</span>
      )}
      {t("Photo du défaut")}
    </button>
  );
}

type ReasonAction = { kind: "waiver" } | { kind: "decision"; decision: ChecklistDecision };

/** Carte « Check-list avant départ » de la fiche du trajet (gestionnaire). */
export function TripChecklistCard({ trip, onChanged }: { trip: ApiTrip; onChanged?: () => void }) {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(
    () => fetchTripChecklist(trip.id).catch(() => null as TripChecklistView | null),
    [trip.id, trip.status, trip.vehicleId]
  );
  const [reasonAction, setReasonAction] = useState<ReasonAction | null>(null);
  const [reason, setReason] = useState("");
  const [fillOpen, setFillOpen] = useState(false);
  const [answers, setAnswers] = useState<ChecklistAnswer[]>(emptyAnswers());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  if (!data) return null;
  const scheduled = data.tripStatus === "SCHEDULED";
  // Après le départ, la carte ne reste que s'il y a une check-list ou un contournement à garder en mémoire.
  if (!scheduled && !data.checklist && !data.waiver) return null;
  const c = data.checklist;
  // Points de ce trajet : selon le type du véhicule (moto, bus, poids lourd…) et la remorque attelée.
  const checkItems = data.expectedItems?.length
    ? data.expectedItems
    : checklistItemsFor(data.vehicleTypeCode, Boolean(data.tripTrailerId));

  async function run(action: () => Promise<unknown>, close: () => void) {
    setBusy(true);
    setError(null);
    try {
      await action();
      close();
      await refetch();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  function submitReason() {
    if (!reasonAction) return;
    const r = reason.trim();
    if (r.length < 3) {
      setError(t("Un motif est obligatoire (3 à 500 caractères)."));
      return;
    }
    void run(
      () => (reasonAction.kind === "waiver" ? waiveTripChecklist(trip.id, r) : decideTripChecklist(trip.id, reasonAction.decision, r)),
      () => {
        setReasonAction(null);
        setReason("");
      }
    );
  }

  function openFill() {
    setAnswers(
      c && c.valid
        ? checkItems.map((i) => {
            const prev = c.items.find((x) => x.itemCode === i.code);
            return prev
              ? { itemCode: i.code, status: prev.status, severity: prev.severity ?? null, comment: prev.comment ?? "", photoUrl: prev.photoUrl ?? null }
              : { itemCode: i.code, status: "OK" as const, severity: null, comment: "", photoUrl: null };
          })
        : emptyAnswers(checkItems)
    );
    setError(null);
    setFillOpen(true);
  }

  function patch(code: string, change: Partial<ChecklistAnswer>) {
    setAnswers((prev) => prev.map((a) => (a.itemCode === code ? { ...a, ...change } : a)));
  }

  async function upload(code: string, file: File | undefined) {
    if (!file) return;
    setUploading(code);
    setError(null);
    try {
      const uploaded = await apiUploadFile(file, "trip-checklist");
      patch(code, { photoUrl: uploaded.fileUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Envoi de la photo impossible."));
    } finally {
      setUploading(null);
    }
  }

  function submitFill() {
    const evaluation = evaluateChecklist(answers, checkItems);
    if ("error" in evaluation) {
      setError(t(evaluation.error));
      return;
    }
    const items = answers.map((a) => ({
      itemCode: a.itemCode,
      status: a.status,
      severity: a.status === "DEFECT" ? a.severity : null,
      comment: a.comment?.trim() || null,
      photoUrl: a.photoUrl || null,
    }));
    void run(() => submitTripChecklist(trip.id, items), () => setFillOpen(false));
  }

  const defects = c?.items.filter((i) => i.status === "DEFECT") ?? [];

  return (
    <SectionCard
      title={t("Check-list avant départ")}
      icon={ClipboardCheck}
      action={<Badge variant={checklistStateVariant(data.state)}>{t(CHECKLIST_STATE_LABELS[data.state])}</Badge>}
    >
      <div className="space-y-4 text-sm">
        {scheduled && data.blockReason ? (
          <div className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <span className="font-medium">{t("Bouton « Enregistrer le départ » bloqué.")}</span> {t(data.blockReason)}
            </p>
          </div>
        ) : null}

        {scheduled && !data.canFill && !c ? (
          <p className="text-muted-foreground">
            {t("La check-list s'ouvre 12 h avant le départ prévu, le")} {stopTime(data.opensAt)}.
          </p>
        ) : null}

        {c ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">
              {c.filledByRole === "DRIVER" ? t("Remplie par le chauffeur") : t("Saisie par le gestionnaire")} · {stopTime(c.filledAt)}
              {!c.valid ? ` · ${t("faite sur un autre véhicule, plus valable")}` : ""}
            </p>
            {defects.length === 0 ? (
              <p className="flex items-center gap-2 text-success">
                <CheckCircle2 className="h-4 w-4" /> {t("Tous les points sont conformes.")}
              </p>
            ) : (
              <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
                {defects.map((d) => (
                  <li key={d.itemCode} className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{t(d.label ?? d.itemCode)}</span>
                      <Badge variant={d.severity === "MAJOR" ? "destructive" : "warning"}>
                        {d.severity === "MAJOR" ? t("Défaut grave") : t("Défaut mineur")}
                      </Badge>
                    </div>
                    {d.comment ? <p className="mt-0.5 text-muted-foreground">{d.comment}</p> : null}
                    {d.photoUrl ? <PhotoThumb url={d.photoUrl} /> : null}
                  </li>
                ))}
              </ul>
            )}
            {c.decision ? (
              <p className="text-muted-foreground">
                {c.decision === "AUTHORIZED" ? t("Départ autorisé malgré le défaut grave") : t("Véhicule immobilisé")}
                {c.decidedAt ? ` · ${stopTime(c.decidedAt)}` : ""}
                {c.decisionReason ? ` · ${t("Motif")} : ${c.decisionReason}` : ""}
              </p>
            ) : null}
          </div>
        ) : null}

        {data.waiver ? (
          <p className="text-muted-foreground">
            {t("Départ sans check-list accordé")} · {stopTime(data.waiver.waivedAt)} · {t("Motif")} : {data.waiver.reason}
          </p>
        ) : null}

        {scheduled ? (
          <div className="flex flex-wrap gap-2">
            {data.state === "MAJOR_PENDING" ? (
              <>
                <Button size="sm" className="gap-1.5" onClick={() => { setError(null); setReasonAction({ kind: "decision", decision: "AUTHORIZED" }); }}>
                  <ShieldCheck className="h-4 w-4" /> {t("Autoriser le départ")}
                </Button>
                <Button size="sm" variant="outline" className="gap-1.5 text-destructive" onClick={() => { setError(null); setReasonAction({ kind: "decision", decision: "VEHICLE_IMMOBILIZED" }); }}>
                  <Wrench className="h-4 w-4" /> {t("Immobiliser le véhicule")}
                </Button>
              </>
            ) : null}
            {data.canFill ? (
              <Button size="sm" variant="secondary" className="gap-1.5" onClick={openFill}>
                <ClipboardCheck className="h-4 w-4" /> {c ? t("Refaire à la place du chauffeur") : t("Saisir à la place du chauffeur")}
              </Button>
            ) : null}
            {data.state === "MISSING" || data.state === "OUTDATED" ? (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { setError(null); setReasonAction({ kind: "waiver" }); }}>
                <ShieldOff className="h-4 w-4" /> {t("Autoriser le départ sans check-list")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {error && !fillOpen && !reasonAction ? <p className="text-destructive">{error}</p> : null}
      </div>

      <Dialog open={reasonAction !== null} onOpenChange={(open) => { if (!open) setReasonAction(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reasonAction?.kind === "waiver"
                ? t("Départ sans check-list")
                : reasonAction?.kind === "decision" && reasonAction.decision === "AUTHORIZED"
                  ? t("Autoriser le départ")
                  : t("Immobiliser le véhicule")}
            </DialogTitle>
            <DialogDescription>
              {reasonAction?.kind === "decision" && reasonAction.decision === "VEHICLE_IMMOBILIZED"
                ? t("Le véhicule passe « immobilisé » avec ce motif ; changez ensuite le véhicule du trajet. Le chauffeur est prévenu.")
                : t("Le motif est obligatoire et conservé. Le chauffeur est prévenu.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="checklist-reason">{t("Motif")}</Label>
            <Textarea id="checklist-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonAction(null)}>{t("Fermer")}</Button>
            <Button disabled={busy} onClick={submitReason}>{t("Confirmer")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={fillOpen} onOpenChange={setFillOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("Check-list avant départ")}</DialogTitle>
            <DialogDescription>
              {t("Saisie à la place du chauffeur. Un défaut exige un commentaire, un défaut grave une photo et bloque le départ jusqu'à votre décision.")}
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-3">
            {checkItems.map((item, index) => {
              const a = answers.find((x) => x.itemCode === item.code);
              if (!a) return null;
              const firstTrailerItem = item.target === "TRAILER" && checkItems[index - 1]?.target !== "TRAILER";
              const choices: { status: ChecklistAnswer["status"]; label: string }[] = [
                { status: "OK", label: t("OK") },
                { status: "DEFECT", label: t("Défaut") },
                ...(item.notApplicableAllowed ? [{ status: "NOT_APPLICABLE" as const, label: t("Sans objet") }] : []),
              ];
              return (
                <li key={item.code} className="rounded-xl border border-border/60 p-3">
                  {firstTrailerItem ? (
                    <p className="-mt-1 mb-2 text-xs font-semibold uppercase tracking-wide text-primary">{t("Remorque attelée")}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">{t(item.label)}</span>
                    <div className="flex gap-1">
                      {choices.map((ch) => (
                        <Button
                          key={ch.status}
                          type="button"
                          size="sm"
                          variant={a.status === ch.status ? (ch.status === "DEFECT" ? "destructive" : "default") : "outline"}
                          onClick={() => patch(item.code, { status: ch.status, severity: ch.status === "DEFECT" ? a.severity ?? "MINOR" : null })}
                        >
                          {ch.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  {a.status === "DEFECT" ? (
                    <div className="mt-3 space-y-2">
                      <div className="flex gap-1">
                        {(["MINOR", "MAJOR"] as const).map((sev) => (
                          <Button
                            key={sev}
                            type="button"
                            size="sm"
                            variant={a.severity === sev ? "secondary" : "outline"}
                            className={cn(a.severity === sev && sev === "MAJOR" && "text-destructive")}
                            onClick={() => patch(item.code, { severity: sev })}
                          >
                            {sev === "MAJOR" ? t("Grave") : t("Mineur")}
                          </Button>
                        ))}
                      </div>
                      <Textarea
                        placeholder={t("Décrivez le défaut")}
                        value={a.comment ?? ""}
                        maxLength={500}
                        onChange={(e) => patch(item.code, { comment: e.target.value })}
                      />
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-primary">
                        <Camera className="h-4 w-4" />
                        {uploading === item.code ? t("Envoi…") : a.photoUrl ? t("Photo ajoutée, la remplacer") : a.severity === "MAJOR" ? t("Ajouter une photo (obligatoire)") : t("Ajouter une photo")}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => void upload(item.code, e.target.files?.[0])} />
                      </label>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFillOpen(false)}>{t("Fermer")}</Button>
            <Button disabled={busy || uploading !== null} onClick={submitFill}>{t("Enregistrer la check-list")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}
