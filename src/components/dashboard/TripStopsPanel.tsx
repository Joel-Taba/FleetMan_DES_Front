"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  MapPin,
  PackageMinus,
  PackagePlus,
  Pencil,
  Phone,
  Plus,
  SkipForward,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { SectionCard } from "./DashboardKit";
import { LocationPicker, type PlaceResult } from "./LocationPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  addTripStop,
  deleteTripStop,
  reorderTripStops,
  skipTripStop,
  updateTripStop,
  type TripStopInput,
} from "@/lib/api/manager";
import type { ApiTrip, TripStop } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { isStopClosed, stopBadgeVariant, stopTime } from "@/lib/trips/stops";
import { cn } from "@/lib/utils";
import { hasCoordinates } from "@/lib/geocoding";
import { openSecureFile, useSecureFile } from "@/lib/files/secure-file";

/** Photo de preuve déposée par le chauffeur (fichier protégé, chargé avec le jeton). */
function ProofThumb({ url }: { url: string }) {
  const { t } = useLang();
  const { src, loading } = useSecureFile(url);
  return (
    <button
      type="button"
      className="mt-1 flex items-center gap-2 rounded-lg border border-border/60 p-1 pr-3 text-xs text-muted-foreground hover:border-primary/40 hover:text-primary"
      onClick={() => void openSecureFile(url).catch(() => undefined)}
      aria-label={t("Voir la preuve de livraison")}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={t("Preuve de livraison")} className="h-12 w-12 rounded-md object-cover" />
      ) : (
        <span className="flex h-12 w-12 items-center justify-center rounded-md bg-muted">{loading ? "…" : "-"}</span>
      )}
      {t("Preuve de livraison")}
    </button>
  );
}

type StopForm = {
  stopType: "DELIVERY" | "PICKUP";
  place: PlaceResult | null;
  contactName: string;
  contactPhone: string;
  instructions: string;
  plannedArrival: string;
};

const EMPTY: StopForm = { stopType: "DELIVERY", place: null, contactName: "", contactPhone: "", instructions: "", plannedArrival: "" };

function toForm(stop: TripStop): StopForm {
  return {
    stopType: stop.stopType,
    // Sans coordonnées, le lieu garde son libellé et la carte reste centrée sur le Cameroun.
    place: { label: stop.location, lat: stop.latitude ?? Number.NaN, lng: stop.longitude ?? Number.NaN },
    contactName: stop.contactName ?? "",
    contactPhone: stop.contactPhone ?? "",
    instructions: stop.instructions ?? "",
    plannedArrival: stop.plannedArrival ? stop.plannedArrival.slice(0, 16) : "",
  };
}

function toInput(form: StopForm): TripStopInput {
  return {
    stopType: form.stopType,
    location: form.place?.label ?? "",
    latitude: form.place && hasCoordinates(form.place.lat, form.place.lng) ? form.place.lat : undefined,
    longitude: form.place && hasCoordinates(form.place.lat, form.place.lng) ? form.place.lng : undefined,
    contactName: form.contactName || undefined,
    contactPhone: form.contactPhone || undefined,
    instructions: form.instructions || undefined,
    plannedArrival: form.plannedArrival ? `${form.plannedArrival}:00` : undefined,
  };
}

/** Champs d'un arrêt, partagés par la planification et la fiche du trajet. */
export function StopFields({ form, onChange }: { form: StopForm; onChange: (form: StopForm) => void }) {
  const { t } = useLang();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label>{t("Type d'arrêt")}</Label>
        <select
          className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
          value={form.stopType}
          onChange={(e) => onChange({ ...form, stopType: e.target.value as StopForm["stopType"] })}
        >
          <option value="DELIVERY">{codeLabel("DELIVERY", "stopType")}</option>
          <option value="PICKUP">{codeLabel("PICKUP", "stopType")}</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <Label>{t("Heure prévue")}</Label>
        <Input type="datetime-local" value={form.plannedArrival} onChange={(e) => onChange({ ...form, plannedArrival: e.target.value })} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label>{t("Lieu")} *</Label>
        <LocationPicker
          value={form.place}
          onChange={(place) => onChange({ ...form, place })}
          placeholder={t("Client, entrepôt, adresse de livraison…")}
          mapHeightClassName="h-[200px]"
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label>{t("Contact sur place")}</Label>
        <Input value={form.contactName} onChange={(e) => onChange({ ...form, contactName: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>{t("Téléphone")}</Label>
        <Input value={form.contactPhone} placeholder="+237 6XX XX XX XX" onChange={(e) => onChange({ ...form, contactPhone: e.target.value })} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label>{t("Consignes")}</Label>
        <Textarea rows={2} value={form.instructions} onChange={(e) => onChange({ ...form, instructions: e.target.value })} />
      </div>
    </div>
  );
}

export type { StopForm };
export { EMPTY as EMPTY_STOP_FORM, toInput as stopFormToInput };

/**
 * Tournée d'un trajet côté gestionnaire : suivi arrêt par arrêt et, selon l'avancement,
 * modification du plan (avant le départ) ou arrêt passé / ajouté (en route).
 */
export function TripStopsPanel({ trip, onChanged }: { trip: ApiTrip; onChanged: () => void }) {
  const { t } = useLang();
  const stops = trip.stops ?? [];
  const planned = trip.status === "SCHEDULED";
  const enRoute = trip.status === "DEPARTED" || trip.status === "ARRIVED";
  const [editing, setEditing] = useState<TripStop | "new" | null>(null);
  const [form, setForm] = useState<StopForm>(EMPTY);
  const [skipping, setSkipping] = useState<TripStop | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await action();
      after?.();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, delta: number) {
    const order = stops.map((s) => s.id);
    const target = index + delta;
    [order[index], order[target]] = [order[target], order[index]];
    void run(() => reorderTripStops(trip.id, order));
  }

  const linesOf = (stopId: string) => (trip.details ?? []).filter((d) => d.stopId === stopId);

  return (
    <SectionCard
      title={t("Tournée")}
      description={`${stops.filter(isStopClosed).length} / ${stops.length} ${t("arrêt(s) clos")}`}
      icon={MapPin}
      flush
      action={
        planned || enRoute ? (
          <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => { setForm(EMPTY); setError(null); setEditing("new"); }}>
            <Plus className="h-4 w-4" />
            {t("Ajouter un arrêt")}
          </Button>
        ) : undefined
      }
    >
      {error && <p className="px-5 pb-3 text-sm text-destructive">{error}</p>}
      <ol className="relative">
        {stops.map((stop, index) => {
          const lines = linesOf(stop.id);
          return (
            <li key={stop.id} className="relative flex gap-4 border-t border-border/60 px-5 py-4">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                    stop.status === "COMPLETED" ? "bg-emerald-500 text-white"
                      : stop.status === "FAILED" ? "bg-destructive text-white"
                      : stop.status === "SKIPPED" ? "bg-muted text-muted-foreground"
                      : "bg-primary/10 text-primary"
                  )}
                >
                  {stop.status === "COMPLETED" ? <CheckCircle2 className="h-4 w-4" />
                    : stop.status === "FAILED" ? <XCircle className="h-4 w-4" />
                    : stop.sequence}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{stop.location}</p>
                  <Badge variant="outline" className="gap-1">
                    {stop.stopType === "PICKUP" ? <PackagePlus className="h-3 w-3" /> : <PackageMinus className="h-3 w-3" />}
                    {codeLabel(stop.stopType, "stopType")}
                  </Badge>
                  <Badge variant={stopBadgeVariant(stop.status)}>{codeLabel(stop.status, "stopStatus")}</Badge>
                  {stop.punctuality && (
                    <Badge variant={stop.punctuality === "LATE" ? "warning" : "muted"}>
                      {codeLabel(stop.punctuality, "punctuality")}
                      {stop.punctuality === "LATE" && stop.delayMinutes != null ? ` (+${stop.delayMinutes} min)` : ""}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {stop.plannedArrival && (
                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{t("Prévu")} {stopTime(stop.plannedArrival)}</span>
                  )}
                  {stop.arrivedAt && <span>{t("Arrivée")} {stopTime(stop.arrivedAt)}</span>}
                  {stop.completedAt && <span>{t("Clôture")} {stopTime(stop.completedAt)}</span>}
                  {stop.contactName && <span className="flex items-center gap-1"><UserRound className="h-3 w-3" />{stop.contactName}</span>}
                  {stop.contactPhone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{stop.contactPhone}</span>}
                </div>
                {stop.instructions && <p className="text-sm text-muted-foreground">{stop.instructions}</p>}
                {stop.status === "COMPLETED" && stop.recipientName && (
                  <p className="text-sm">
                    {t("Réceptionnaire")} : <span className="font-medium">{stop.recipientName}</span>
                  </p>
                )}
                {stop.notes && (
                  <p className="text-sm text-muted-foreground">
                    {t("Remarques du chauffeur")} : {stop.notes}
                  </p>
                )}
                {stop.proofUrl && <ProofThumb url={stop.proofUrl} />}
                {(stop.status === "FAILED" || stop.status === "SKIPPED") && (
                  <p className="text-sm text-muted-foreground">
                    {stop.failureReason ? codeLabel(stop.failureReason, "stopFailure") : null}
                    {stop.failureReason && stop.failureNotes ? " · " : null}
                    {stop.failureNotes}
                  </p>
                )}
                {lines.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-sm">
                    {lines.map((line) => (
                      <li key={line.id} className="flex flex-wrap gap-x-2 text-muted-foreground">
                        <span className="text-foreground">{line.description || codeLabel(line.itemType ?? "")}</span>
                        <span className="tabular-nums">
                          {line.deliveredQuantity != null ? `${line.deliveredQuantity} / ` : ""}
                          {line.departureQuantity ?? line.quantity}
                        </span>
                        {line.shortageReason && <Badge variant="warning">{codeLabel(line.shortageReason, "shortage")}</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-start">
                {planned && (
                  <>
                    <Button size="icon" variant="ghost" aria-label={t("Monter")} disabled={busy || index === 0} onClick={() => move(index, -1)}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={t("Descendre")} disabled={busy || index === stops.length - 1} onClick={() => move(index, 1)}>
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={t("Supprimer")} disabled={busy || stops.length === 1}
                      onClick={() => void run(() => deleteTripStop(trip.id, stop.id))}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}
                {(planned || enRoute) && stop.status === "PENDING" && (
                  <Button size="icon" variant="ghost" aria-label={t("Modifier")} onClick={() => { setForm(toForm(stop)); setError(null); setEditing(stop); }}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
                {trip.status === "DEPARTED" && !isStopClosed(stop) && (
                  <Button size="sm" variant="ghost" className="gap-1" onClick={() => { setReason(""); setSkipping(stop); }}>
                    <SkipForward className="h-4 w-4" />
                    {t("Passer")}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] sm:max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t(editing === "new" ? "Ajouter un arrêt" : "Modifier l'arrêt")}</DialogTitle>
          </DialogHeader>
          {editing === "new" && enRoute && (
            <p className="text-sm text-muted-foreground">{t("En route, le nouvel arrêt se place après les arrêts déjà servis.")}</p>
          )}
          <StopFields form={form} onChange={setForm} />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("Annuler")}</Button>
            <Button
              disabled={busy || !form.place}
              onClick={() =>
                void run(
                  () => (editing === "new" ? addTripStop(trip.id, toInput(form)) : updateTripStop(trip.id, (editing as TripStop).id, toInput(form))),
                  () => setEditing(null)
                )
              }
            >
              {busy ? t("Enregistrement…") : t("Enregistrer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={skipping !== null} onOpenChange={(o) => !o && setSkipping(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Passer l'arrêt")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{skipping?.location}</p>
          <div className="space-y-1.5">
            <Label htmlFor="skip-reason">{t("Motif")} *</Label>
            <Textarea id="skip-reason" rows={2} value={reason} placeholder={t("Client annulé, réorganisation…")} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setSkipping(null)}>{t("Annuler")}</Button>
            <Button disabled={busy || !reason.trim()} onClick={() => void run(() => skipTripStop(trip.id, skipping!.id, reason.trim()), () => setSkipping(null))}>
              {t("Passer l'arrêt")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}
