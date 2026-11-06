"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  cancelTrip,
  fetchTripAvailability,
  updateTrip,
  type CreateTripBody,
  type TripAvailability,
} from "@/lib/api/manager";
import type { ApiDriver, ApiTrip, ApiVehicle } from "@/lib/api/types/manager";
import { driverLabel } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";

const SELECT = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

type EditForm = {
  date: string;
  time: string;
  returnDate: string;
  returnTime: string;
  vehicleId: string;
  driverId: string;
  missionObject: string;
};

function initialForm(trip: ApiTrip): EditForm {
  const ret = trip.scheduledReturnDatetime ?? "";
  return {
    date: trip.startDate ?? "",
    time: (trip.startTime ?? "").slice(0, 5),
    returnDate: ret.slice(0, 10),
    returnTime: ret.slice(11, 16),
    vehicleId: trip.vehicleId,
    driverId: trip.driverId,
    missionObject: trip.missionObject ?? "",
  };
}

/**
 * Modification d'un trajet par le gestionnaire : horaire et retour prévu (avant le départ),
 * véhicule, chauffeur et mission. Le serveur contrôle le créneau et prévient le chauffeur
 * (trajet modifié, ou retiré à l'ancien chauffeur et assigné au nouveau).
 */
export function TripEditDialog({
  trip,
  open,
  onOpenChange,
  vehicles,
  drivers,
  onSaved,
}: {
  trip: ApiTrip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicles: ApiVehicle[];
  drivers: ApiDriver[];
  onSaved: () => void;
}) {
  const { t } = useLang();
  const planned = trip.status === "SCHEDULED";
  const [form, setForm] = useState<EditForm>(() => initialForm(trip));
  const [availability, setAvailability] = useState<TripAvailability | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(initialForm(trip));
      setError(null);
    }
  }, [open, trip]);

  const slot = useMemo(
    () =>
      form.date && form.time && form.returnDate && form.returnTime
        ? { startDate: form.date, startTime: `${form.time}:00`, scheduledReturn: `${form.returnDate}T${form.returnTime}:00` }
        : null,
    [form.date, form.time, form.returnDate, form.returnTime]
  );

  useEffect(() => {
    if (!open || !slot) return;
    let cancelled = false;
    fetchTripAvailability({ ...slot, fleetId: trip.fleetId ?? undefined, excludeTripId: trip.id })
      .then((result) => !cancelled && setAvailability(result))
      .catch(() => !cancelled && setAvailability(null));
    return () => {
      cancelled = true;
    };
  }, [open, slot, trip.fleetId, trip.id]);

  // Ressources libres sur le créneau ; les ressources actuelles du trajet restent proposées.
  const vehicleOptions = useMemo(() => {
    const free = availability?.vehicles.map((v) => ({ id: v.id, label: `${v.licensePlate}${v.brand ? ` · ${v.brand} ${v.model ?? ""}` : ""}` }));
    const current = vehicles.find((v) => v.id === trip.vehicleId);
    const list = free ?? vehicles.filter((v) => v.fleetId === trip.fleetId).map((v) => ({ id: v.id, label: `${v.licensePlate} · ${v.brand} ${v.model}` }));
    return list.some((v) => v.id === trip.vehicleId) || !current
      ? list
      : [{ id: current.id, label: `${current.licensePlate} · ${current.brand} ${current.model}` }, ...list];
  }, [availability, vehicles, trip.vehicleId, trip.fleetId]);

  const driverOptions = useMemo(() => {
    const free = availability?.drivers.map((d) => ({ id: d.id, label: [d.firstName, d.lastName].filter(Boolean).join(" ") || d.id.slice(0, 8) }));
    const list = free ?? drivers.filter((d) => d.fleetId === trip.fleetId).map((d) => ({ id: d.userId, label: driverLabel(d) }));
    const current = drivers.find((d) => d.userId === trip.driverId);
    return list.some((d) => d.id === trip.driverId)
      ? list
      : [{ id: trip.driverId, label: current ? driverLabel(current) : trip.driverId.slice(0, 8) }, ...list];
  }, [availability, drivers, trip.driverId, trip.fleetId]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body: Partial<CreateTripBody> = {};
      if (planned && form.date !== trip.startDate) body.startDate = form.date;
      if (planned && form.time !== (trip.startTime ?? "").slice(0, 5)) body.startTime = `${form.time}:00`;
      const ret = form.returnDate && form.returnTime ? `${form.returnDate}T${form.returnTime}:00` : null;
      if (ret && ret.slice(0, 16) !== (trip.scheduledReturnDatetime ?? "").slice(0, 16)) body.scheduledReturnDatetime = ret;
      if (form.vehicleId !== trip.vehicleId) body.vehicleId = form.vehicleId;
      if (form.driverId !== trip.driverId) body.driverId = form.driverId;
      if (form.missionObject.trim() !== (trip.missionObject ?? "")) body.missionObject = form.missionObject.trim();
      if (Object.keys(body).length > 0) await updateTrip(trip.id, body);
      onOpenChange(false);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] sm:max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Modifier le trajet")}</DialogTitle>
          <DialogDescription>{t("Le chauffeur est prévenu de chaque modification.")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {planned && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="edit-date">{t("Date de départ")}</Label>
                <Input id="edit-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-time">{t("Heure de départ")}</Label>
                <Input id="edit-time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="edit-return-date">{t("Date de retour prévue")}</Label>
            <Input id="edit-return-date" type="date" value={form.returnDate} onChange={(e) => setForm({ ...form, returnDate: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-return-time">{t("Heure de retour prévue")}</Label>
            <Input id="edit-return-time" type="time" value={form.returnTime} onChange={(e) => setForm({ ...form, returnTime: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="edit-vehicle">{t("Véhicule")}</Label>
            <select id="edit-vehicle" className={SELECT} value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
              {vehicleOptions.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="edit-driver">{t("Chauffeur")}</Label>
            <select id="edit-driver" className={SELECT} value={form.driverId} onChange={(e) => setForm({ ...form, driverId: e.target.value })}>
              {driverOptions.map((d) => (
                <option key={d.id} value={d.id}>{d.label}</option>
              ))}
            </select>
            {form.driverId !== trip.driverId && (
              <p className="text-xs text-muted-foreground">{t("L'ancien chauffeur est prévenu que le trajet lui est retiré.")}</p>
            )}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="edit-mission">{t("Objet de la mission")}</Label>
            <Input id="edit-mission" value={form.missionObject} onChange={(e) => setForm({ ...form, missionObject: e.target.value })} />
          </div>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Annuler")}</Button>
          <Button disabled={busy} onClick={() => void save()}>{busy ? t("Enregistrement…") : t("Enregistrer")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Annulation motivée d'un trajet : le chauffeur reçoit le motif. */
export function TripCancelDialog({
  trip,
  open,
  onOpenChange,
  onCancelled,
}: {
  trip: ApiTrip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelled: () => void;
}) {
  const { t } = useLang();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await cancelTrip(trip.id, reason.trim() || undefined);
      onOpenChange(false);
      setReason("");
      onCancelled();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Annuler le trajet")}</DialogTitle>
          <DialogDescription>
            {trip.tripCode ?? trip.id} · {t("Le chauffeur est prévenu de l'annulation et de son motif.")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="cancel-reason">{t("Motif")}</Label>
          <Textarea id="cancel-reason" rows={3} value={reason} placeholder={t("Client annulé, réorganisation…")} onChange={(e) => setReason(e.target.value)} />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("Retour")}</Button>
          <Button variant="destructive" disabled={busy} onClick={() => void confirm()}>{t("Annuler le trajet")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
