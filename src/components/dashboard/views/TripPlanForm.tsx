"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronDown, Info, Plus, Save, Trash2 } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Label } from "@/components/ui/label";
import { LocationPicker, type PlaceResult } from "../LocationPicker";
import { EMPTY_STOP_FORM, StopFields, stopFormToInput, type StopForm } from "../TripStopsPanel";
import { DEFAULT_MAP_CENTER } from "@/lib/geocoding";
import { useLang } from "@/lib/i18n";
import { createTripOfflineAware } from "@/lib/offline/mutations/trip-mutations";
import { isOfflineModeEnabled } from "@/lib/offline/api-client";
import { readBrowserOnline } from "@/lib/offline/network/online";
import { conflictMessage, findTripConflict, slotFromLocal } from "@/lib/scheduling/slots";
import {
  useManagerDrivers,
  useManagerFleets,
  useManagerTrips,
  useManagerAssignments,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { fetchTripAvailability, type TripAvailability } from "@/lib/api/manager";
import type { TripDetailInput } from "@/lib/api/types/manager";
import { codeLabel } from "@/lib/labels";
import { driverLabel, isVehicleDispatchable } from "@/lib/api/mappers/manager";
import { isDriverEmployed, overlappingAbsence } from "@/lib/drivers/status";
import { localDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { parseDecimalInput, parseIntegerInput, validateDecimalInput } from "@/lib/numeric-input";
import { useFleetScope } from "@/lib/fleets/scope";
import { prefillDeparture, prefillManifest, prefillSchedule, prefillStops, useTripPrefill } from "../useTripPrefill";
import { TripCrewPicker } from "../crew/TripCrewPicker";
import { addCrewAfterCreate } from "@/lib/api/trip-crew";
import { crewFromBlueprint, type CrewDraft } from "@/lib/trips/crew";
import { trailerFromBlueprint, type TrailerDraft } from "@/lib/trips/coupling";
import { attachTrailer } from "@/lib/api/trip-coupling";

const STEPS = [
  { id: 1, label: "Créneau" },
  { id: 2, label: "Ressources" },
  { id: 3, label: "Arrêts" },
  { id: 4, label: "Relevés & mission" },
  { id: 5, label: "Manifeste" },
] as const;

type ManifestRow = { itemType: TripDetailInput["itemType"]; description: string; quantity: number; stopIndex: number };

type VehicleChoice = { id: string; label: string; reservedForDriverId: string | null; fleetId?: string | null };
type DriverChoice = { id: string; label: string; reservedForVehicleId: string | null };

const SELECT = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

const DEFAULT_DEPARTURE: PlaceResult = {
  label: "Yaoundé, Cameroun",
  lat: DEFAULT_MAP_CENTER[0],
  lng: DEFAULT_MAP_CENTER[1],
};

function StepIndicator({ current }: { current: number }) {
  const { t } = useLang();
  return (
    <ol className="flex flex-wrap gap-2">
      {STEPS.map((step) => {
        const done = step.id < current;
        const active = step.id === current;
        return (
          <li
            key={step.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
              done && "border-emerald-500/40 bg-emerald-500/10 text-emerald-700",
              active && "border-primary bg-primary text-primary-foreground",
              !done && !active && "border-border text-muted-foreground"
            )}
          >
            <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10px]", active ? "bg-primary-foreground/20" : "bg-muted")}>
              {done ? <Check className="h-3 w-3" /> : step.id}
            </span>
            {t(step.label)}
          </li>
        );
      })}
    </ol>
  );
}

export function TripPlanForm() {
  const { t } = useLang();
  const router = useRouter();
  const { data: vehicles } = useManagerVehicles();
  const { data: drivers } = useManagerDrivers();
  const { data: fleets } = useManagerFleets();
  const { data: trips } = useManagerTrips();
  const { data: assignments } = useManagerAssignments();

  const [step, setStep] = useState(1);
  const [fleetId, setFleetId] = useState("");
  const [date, setDate] = useState(localDay());
  const [time, setTime] = useState(new Date().toTimeString().slice(0, 5));
  // Retour prévu par défaut : quatre heures après le départ (18 h tombait avant un départ du soir).
  const [returnDate, setReturnDate] = useState(() => localDay(new Date(Date.now() + 4 * 3600_000)));
  const [returnTime, setReturnTime] = useState(() => new Date(Date.now() + 4 * 3600_000).toTimeString().slice(0, 5));
  const [departurePlace, setDeparturePlace] = useState<PlaceResult | null>(DEFAULT_DEPARTURE);
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [stops, setStops] = useState<StopForm[]>([{ ...EMPTY_STOP_FORM }]);
  const [openStop, setOpenStop] = useState(0);
  const [kmIndex, setKmIndex] = useState("");
  const [fuelIndex, setFuelIndex] = useState("");
  const [missionObject, setMissionObject] = useState("");
  const [manifest, setManifest] = useState<ManifestRow[]>([{ itemType: "CARGO", description: "", quantity: 0, stopIndex: 0 }]);

  const [availability, setAvailability] = useState<TripAvailability | null>(null);
  const [driverOptions, setDriverOptions] = useState<TripAvailability["drivers"] | null>(null);
  const [loadingResources, setLoadingResources] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [crew, setCrew] = useState<CrewDraft[]>([]);
  const [crewWarning, setCrewWarning] = useState<string | null>(null);
  // Remorque de la trame (duplication) : attelée après la création, refus signalé.
  const [trailerDraft, setTrailerDraft] = useState<TrailerDraft | null>(null);
  const [trailerWarning, setTrailerWarning] = useState<string | null>(null);

  const { fleetId: scopeFleet } = useFleetScope((fleets ?? []).map((f) => f.id));
  const effectiveFleetId = fleetId || scopeFleet || fleets?.[0]?.id || "";
  const slotParams = useMemo(
    () => ({
      startDate: date,
      startTime: `${time}:00`,
      scheduledReturn: `${returnDate}T${returnTime}:00`,
      fleetId: effectiveFleetId || undefined,
    }),
    [date, time, returnDate, returnTime, effectiveFleetId]
  );
  const offline = isOfflineModeEnabled() && !readBrowserOnline();

  // Trajets répétés : formulaire pré-rempli depuis un trajet (Dupliquer) ou un modèle.
  const { prefill, error: prefillError } = useTripPrefill();
  const [proposed, setProposed] = useState<{ vehicleId: string; driverId: string } | null>(null);
  const [resourceNotice, setResourceNotice] = useState<string[]>([]);
  useEffect(() => {
    if (prefillError) setError(prefillError);
  }, [prefillError]);
  useEffect(() => {
    if (!prefill) return;
    const bp = prefill.blueprint;
    if (prefill.fleetId) setFleetId(prefill.fleetId);
    const nextDate = localDay(new Date(Date.now() + 86_400_000));
    const nextTime = (bp.startTime ?? "08:00").slice(0, 5);
    const schedule = prefillSchedule(bp, nextDate, nextTime);
    setDate(nextDate);
    setTime(nextTime);
    setReturnDate(schedule.returnDate);
    setReturnTime(schedule.returnTime);
    setDeparturePlace(prefillDeparture(bp) ?? DEFAULT_DEPARTURE);
    setMissionObject(bp.missionObject ?? "");
    if (bp.stops.length) setStops(prefillStops(bp, schedule.arrivals));
    const lines = prefillManifest(bp);
    if (lines.length) setManifest(lines);
    setVehicleId(bp.vehicleId ?? "");
    setDriverId(bp.driverId ?? "");
    setProposed({ vehicleId: bp.vehicleId ?? "", driverId: bp.driverId ?? "" });
    // Équipage de la trame : chaque équipier est revérifié à l'ajout, un refus est signalé après création.
    setCrew(crewFromBlueprint(bp.extensions));
    setTrailerDraft(trailerFromBlueprint(bp.extensions));
  }, [prefill]);
  // Nouvelle date ou heure : le retour prévu et les heures des arrêts suivent (durée et écarts conservés).
  useEffect(() => {
    if (!prefill || step !== 1) return;
    const schedule = prefillSchedule(prefill.blueprint, date, time);
    setReturnDate(schedule.returnDate);
    setReturnTime(schedule.returnTime);
    setStops((list) => list.map((st, i) => ({ ...st, plannedArrival: schedule.arrivals[i] ?? st.plannedArrival })));
  }, [prefill, date, time, step]);
  // Ressources proposées re-vérifiées sur le créneau choisi : indisponible = champ vidé avec explication.
  useEffect(() => {
    if (!proposed || step !== 2 || offline) return;
    let cancelled = false;
    fetchTripAvailability(slotParams)
      .then((result) => {
        if (cancelled) return;
        const notes: string[] = [];
        if (proposed.vehicleId && !result.vehicles.some((v) => v.id === proposed.vehicleId)) {
          setVehicleId((current) => (current === proposed.vehicleId ? "" : current));
          notes.push(t("Le véhicule du trajet d'origine n'est pas libre sur ce créneau (déjà engagé, en maintenance, immobilisé ou non conforme) : choisissez-en un autre."));
        }
        if (proposed.driverId && !result.drivers.some((d) => d.id === proposed.driverId)) {
          setDriverId((current) => (current === proposed.driverId ? "" : current));
          notes.push(t("Le chauffeur du trajet d'origine n'est pas libre sur ce créneau (déjà engagé, absent, permis ou dossier non conforme) : choisissez-en un autre."));
        }
        setResourceNotice(notes);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [proposed, step, slotParams, offline, t]);

  // Ressources libres sur le créneau, calculées par le serveur (mêmes règles qu'à l'enregistrement).
  useEffect(() => {
    if (step !== 2 || offline) return;
    let cancelled = false;
    setLoadingResources(true);
    fetchTripAvailability(slotParams)
      .then((result) => {
        if (!cancelled) setAvailability(result);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : t("Impossible de charger les ressources disponibles."));
      })
      .finally(() => {
        if (!cancelled) setLoadingResources(false);
      });
    return () => {
      cancelled = true;
    };
  }, [step, slotParams, offline, t]);

  // Un véhicule choisi restreint les chauffeurs à ceux qui peuvent le conduire sur ce créneau.
  useEffect(() => {
    if (step !== 2 || offline || !vehicleId) {
      setDriverOptions(null);
      return;
    }
    let cancelled = false;
    fetchTripAvailability({ ...slotParams, vehicleId })
      .then((result) => {
        if (cancelled) return;
        setDriverOptions(result.drivers);
        if (driverId && !result.drivers.some((d) => d.id === driverId)) setDriverId("");
      })
      .catch(() => {
        if (!cancelled) setDriverOptions(null);
      });
    return () => {
      cancelled = true;
    };
    // driverId volontairement absent : seul un changement de véhicule recalcule la liste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, slotParams, offline, vehicleId]);

  // Hors réseau : filtre local (état, absences, chevauchements connus du cache).
  const localVehicles: VehicleChoice[] = useMemo(() => {
    const start = slotFromLocal(date, time);
    const end = slotFromLocal(returnDate, returnTime);
    return (vehicles ?? [])
      .filter((v) => v.fleetId === effectiveFleetId)
      .filter((v) => isVehicleDispatchable(v.status))
      .filter((v) => !findTripConflict(trips ?? [], assignments ?? [], { vehicleId: v.id, driverId: "", slot: { start, end } }))
      .map((v) => ({ id: v.id, label: `${v.licensePlate} · ${v.brand ?? ""} ${v.model ?? ""}`.trim(), reservedForDriverId: null, fleetId: v.fleetId }));
  }, [vehicles, trips, assignments, date, time, returnDate, returnTime, effectiveFleetId]);

  const localDrivers: DriverChoice[] = useMemo(
    () =>
      (drivers ?? [])
        .filter((d) => d.fleetId === effectiveFleetId)
        .filter((d) => isDriverEmployed(d) && d.status === "ACTIVE")
        .filter((d) => !overlappingAbsence([d.currentAbsence, d.nextAbsence].filter((a): a is NonNullable<typeof a> => !!a), date, returnDate))
        .map((d) => ({ id: d.userId, label: driverLabel(d), reservedForVehicleId: null })),
    [drivers, date, returnDate, effectiveFleetId]
  );

  const vehicleChoices: VehicleChoice[] = offline
    ? localVehicles
    : (availability?.vehicles ?? []).map((v) => ({
        id: v.id,
        label: `${v.licensePlate} · ${v.brand ?? ""} ${v.model ?? ""}`.trim(),
        reservedForDriverId: v.reservedForDriverId,
        fleetId: v.fleetId,
      }));
  const driverSource = driverOptions ?? availability?.drivers ?? [];
  const driverChoices: DriverChoice[] = offline
    ? localDrivers
    : driverSource.map((d) => ({
        id: d.id,
        label: [d.firstName, d.lastName].filter(Boolean).join(" ") || d.id,
        reservedForVehicleId: d.reservedForVehicleId,
      }));
  const nameOfDriver = (id: string | null) =>
    id ? (availability?.drivers.find((d) => d.id === id) ? [availability.drivers.find((d) => d.id === id)!.firstName, availability.drivers.find((d) => d.id === id)!.lastName].filter(Boolean).join(" ") : "") : "";

  function selectVehicle(id: string) {
    setVehicleId(id);
    const choice = vehicleChoices.find((v) => v.id === id);
    if (choice?.reservedForDriverId) setDriverId(choice.reservedForDriverId);
    else if (!driverId) {
      const regular = (drivers ?? []).find((d) => d.assignedVehicleId === id)?.userId;
      if (regular && driverChoices.some((d) => d.id === regular)) setDriverId(regular);
    }
  }

  const selectedVehicle = (vehicles ?? []).find((v) => v.id === vehicleId);
  const tankCapacity = selectedVehicle?.tankCapacity ?? null;
  const odometerHint = String(selectedVehicle?.operationalParameters?.odometerReading ?? selectedVehicle?.operationalParameters?.mileage ?? "");
  const fuelHint = useMemo(() => {
    const level = parseFloat(selectedVehicle?.operationalParameters?.fuelLevel ?? "");
    if (!tankCapacity || !Number.isFinite(level)) return "";
    return `≈ ${Math.round((tankCapacity * Math.min(level, 100)) / 100)} L`;
  }, [selectedVehicle, tankCapacity]);

  function updateStop(index: number, form: StopForm) {
    setStops((list) => list.map((s, i) => (i === index ? form : s)));
  }

  function moveStop(index: number, delta: number) {
    const target = index + delta;
    setStops((list) => {
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setManifest((rows) => rows.map((r) => ({ ...r, stopIndex: r.stopIndex === index ? target : r.stopIndex === target ? index : r.stopIndex })));
    setOpenStop(target);
  }

  function removeStop(index: number) {
    setStops((list) => list.filter((_, i) => i !== index));
    setManifest((rows) => rows.map((r) => ({ ...r, stopIndex: r.stopIndex === index ? 0 : r.stopIndex > index ? r.stopIndex - 1 : r.stopIndex })));
    setOpenStop(0);
  }

  function validateStep(target: number): string | null {
    if (target >= 2) {
      if (!effectiveFleetId) return t("La flotte est obligatoire.");
      if (!departurePlace) return t("Le lieu de départ est obligatoire.");
      if (!date || !time || !returnDate || !returnTime) return t("La date et l'heure de retour prévues sont obligatoires.");
      if (!(slotFromLocal(returnDate, returnTime) > slotFromLocal(date, time))) return t("Le retour prévu doit être postérieur au départ prévu.");
    }
    if (target >= 3) {
      if (!vehicleId || !driverId) return t("Véhicule, conducteur et flotte sont obligatoires.");
      if (offline) {
        const conflict = conflictMessage(
          findTripConflict(trips ?? [], assignments ?? [], { vehicleId, driverId, slot: { start: slotFromLocal(date, time), end: slotFromLocal(returnDate, returnTime) } }),
          "trajet"
        );
        if (conflict) return conflict;
      }
    }
    if (target >= 4) {
      if (stops.some((s) => !s.place)) return t("Le lieu de chaque arrêt est obligatoire.");
      const start = `${date}T${time}`;
      const end = `${returnDate}T${returnTime}`;
      let previous = "";
      for (const s of stops) {
        if (!s.plannedArrival) continue;
        if (s.plannedArrival < start || s.plannedArrival > end) return t("L'heure prévue d'un arrêt doit être comprise entre le départ et le retour prévus.");
        if (previous && s.plannedArrival < previous) return t("Les heures prévues des arrêts doivent suivre l'ordre de passage.");
        previous = s.plannedArrival;
      }
    }
    if (target >= 5) {
      const kmErr = validateDecimalInput(kmIndex, { required: true, min: 0, label: t("Index kilométrage") });
      if (kmErr) return kmErr;
      const fuelErr = validateDecimalInput(fuelIndex, { required: true, min: 0, max: tankCapacity ?? undefined, label: t("Index carburant (L)") });
      if (fuelErr) return fuelErr;
    }
    return null;
  }

  function goNext() {
    const message = validateStep(step + 1);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setStep((s) => Math.min(s + 1, STEPS.length));
  }

  async function submit() {
    const message = validateStep(STEPS.length);
    if (message) {
      setError(message);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const stopInputs = stops.map(stopFormToInput);
      const last = stops[stops.length - 1].place!;
      const trip = await createTripOfflineAware({
        vehicleId,
        driverId,
        fleetId: (vehicleChoices.find((v) => v.id === vehicleId)?.fleetId as string | undefined) || effectiveFleetId,
        startDate: date,
        startTime: `${time}:00`,
        scheduledReturnDatetime: `${returnDate}T${returnTime}:00`,
        departureLocation: departurePlace!.label,
        departureLat: departurePlace!.lat,
        departureLng: departurePlace!.lng,
        departureKmIndex: parseDecimalInput(kmIndex) ?? undefined,
        departureFuelIndex: parseDecimalInput(fuelIndex) ?? undefined,
        missionObject: missionObject || undefined,
        destinationLocation: last.label,
        destinationLat: last.lat,
        destinationLng: last.lng,
        stops: stopInputs,
        details: manifest
          .filter((r) => r.quantity > 0 && (r.itemType === "PASSENGER" || r.description.trim()))
          .map((r) => ({
            itemType: r.itemType,
            description: r.itemType === "PASSENGER" && !r.description.trim() ? "Passagers" : r.description.trim(),
            quantity: r.quantity,
            departureQuantity: r.quantity,
            stopIndex: r.stopIndex,
          })),
      });
      setCreatedCode(trip.tripCode ?? null);
      // Équipage : ajouté après la création (chaque équipier est revérifié par le serveur).
      const crewFailures = crew.length > 0 && trip.id && !offline ? await addCrewAfterCreate(trip.id, crew) : [];
      // Remorque du trajet d'origine : attelée après la création (contrôles du serveur).
      let trailerFailure: string | null = null;
      if (trailerDraft && trip.id && !offline) {
        trailerFailure = await attachTrailer(trip.id, trailerDraft.trailerId)
          .then(() => null)
          .catch((err: unknown) => `${trailerDraft.plate} : ${err instanceof Error ? err.message : t("Action impossible.")}`);
      }
      if (crewFailures.length > 0 || trailerFailure) {
        if (crewFailures.length > 0) setCrewWarning(crewFailures.map((f) => `${f.name} : ${f.message}`).join(" "));
        if (trailerFailure) setTrailerWarning(trailerFailure);
        setTimeout(() => router.push(`/dashboard/manager/trips/${trip.id}`), 6000);
        return;
      }
      setTimeout(() => router.push("/dashboard/manager/trips"), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Erreur lors de la création du trajet"));
      setSubmitting(false);
    }
  }

  const hiddenVehicles = availability?.unavailableVehicles ?? 0;
  const hiddenDrivers = availability?.unavailableDrivers ?? 0;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/dashboard/manager/trips" className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> {t("Trajets")}
      </Link>

      <PageHeader title={t("Planifier une tournée")} description={t("Créneau, ressources libres, arrêts et manifeste : le trajet est prêt à partir.")} />

      {prefill && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            {prefill.source.kind === "trip"
              ? `${t("Copie du trajet")} ${prefill.source.code ?? ""}`
              : `${t("Depuis le modèle")} « ${prefill.source.name} »`}
            {" : "}
            {t("choisissez la nouvelle date et l'heure ; la durée et les heures des arrêts suivent. Les relevés (km, carburant) ne sont jamais copiés.")}
          </span>
        </p>
      )}

      {createdCode && (
        <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
          {t("Trajet planifié. Code trajet :")} <strong className="font-mono">{createdCode}</strong>
          {trailerWarning && (
            <p className="mt-2 text-warning">{t("Remorque non attelée, à faire depuis la fiche du trajet :")} {trailerWarning}</p>
          )}
          {crewWarning && (
            <p className="mt-2 text-warning">{t("Équipier(s) non ajouté(s), à compléter depuis la fiche du trajet :")} {crewWarning}</p>
          )}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="border-b bg-muted/30 px-4 py-4 sm:px-6">
          <StepIndicator current={step} />
        </div>

        <CardContent className="space-y-4 p-4 sm:p-6">
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("Flotte")} *</Label>
                <select className={SELECT} value={effectiveFleetId} onChange={(e) => { setFleetId(e.target.value); setVehicleId(""); setDriverId(""); }}>
                  {(fleets ?? []).map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("Date départ *")}</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Heure départ *")}</Label>
                  <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Date retour prévue *")}</Label>
                  <Input type="date" value={returnDate} min={date} onChange={(e) => setReturnDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Heure retour prévue *")}</Label>
                  <Input type="time" value={returnTime} onChange={(e) => setReturnTime(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("Lieu de départ *")}</Label>
                <LocationPicker value={departurePlace} onChange={setDeparturePlace} placeholder={t("Gare routière, dépôt, adresse…")} mapHeightClassName="h-[220px]" required />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {resourceNotice.map((note) => (
                <p key={note} className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">{note}</p>
              ))}
              <p className="flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                {offline
                  ? t("Hors ligne : la liste est filtrée avec les données en cache ; le serveur confirmera à la synchronisation.")
                  : t("Seuls les véhicules et chauffeurs libres sur ce créneau sont proposés.")}
              </p>
              <div className="space-y-2">
                <Label>{t("Véhicule")} *</Label>
                <select className={SELECT} value={vehicleId} disabled={loadingResources} onChange={(e) => selectVehicle(e.target.value)}>
                  <option value="">{loadingResources ? t("Chargement…") : "-"}</option>
                  {vehicleChoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                      {v.reservedForDriverId ? ` · ${t("en poste avec")} ${nameOfDriver(v.reservedForDriverId) || t("son chauffeur")}` : ""}
                    </option>
                  ))}
                </select>
                {!loadingResources && vehicleChoices.length === 0 && (
                  <p className="text-xs text-destructive">{t("Aucun véhicule libre sur ce créneau : changez l'horaire ou la flotte.")}</p>
                )}
                {!offline && hiddenVehicles > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {hiddenVehicles} {t("véhicule(s) indisponible(s) sur ce créneau (déjà engagé, en maintenance ou non conforme)")}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("Chauffeur")} *</Label>
                <select className={SELECT} value={driverId} disabled={loadingResources} onChange={(e) => setDriverId(e.target.value)}>
                  <option value="">{loadingResources ? t("Chargement…") : "-"}</option>
                  {driverChoices
                    .filter((d) => {
                      const reserved = vehicleChoices.find((v) => v.id === vehicleId)?.reservedForDriverId;
                      return !reserved || d.id === reserved;
                    })
                    .map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                </select>
                {!loadingResources && driverChoices.length === 0 && (
                  <p className="text-xs text-destructive">
                    {vehicleId ? t("Aucun chauffeur libre ne peut conduire ce véhicule sur ce créneau.") : t("Aucun chauffeur libre sur ce créneau.")}
                  </p>
                )}
                {!offline && hiddenDrivers > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {hiddenDrivers} {t("chauffeur(s) indisponible(s) sur ce créneau (déjà engagé, absent, permis ou dossier non conforme)")}
                  </p>
                )}
              </div>
              <TripCrewPicker
                slot={slotParams}
                vehicleId={vehicleId}
                driverId={driverId}
                offline={offline}
                value={crew}
                onChange={setCrew}
              />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {stops.map((stop, index) => (
                <div key={index} className="rounded-xl border">
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpenStop(openStop === index ? -1 : index)}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{stop.place?.label || t("Arrêt à compléter")}</span>
                        <span className="text-xs text-muted-foreground">
                          {codeLabel(stop.stopType, "stopType")}
                          {stop.plannedArrival ? ` · ${stop.plannedArrival.replace("T", " ")}` : ""}
                        </span>
                      </span>
                      <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", openStop === index && "rotate-180")} />
                    </button>
                    <Button type="button" size="icon" variant="ghost" aria-label={t("Monter")} disabled={index === 0} onClick={() => moveStop(index, -1)}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={t("Descendre")} disabled={index === stops.length - 1} onClick={() => moveStop(index, 1)}>
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={t("Supprimer")} disabled={stops.length === 1} onClick={() => removeStop(index)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {openStop === index && (
                    <div className="border-t p-3">
                      <StopFields form={stop} onChange={(form) => updateStop(index, form)} />
                    </div>
                  )}
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                className="w-full gap-2"
                disabled={stops.length >= 20}
                onClick={() => {
                  setStops((list) => [...list, { ...EMPTY_STOP_FORM }]);
                  setOpenStop(stops.length);
                }}
              >
                <Plus className="h-4 w-4" />
                {t("Ajouter un arrêt")}
              </Button>
              <p className="text-xs text-muted-foreground">{t("Le dernier arrêt devient la destination du trajet. Une tournée compte au plus 20 arrêts.")}</p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("Index kilométrage *")}</Label>
                  <NumericInput mode="decimal" placeholder={odometerHint || "Ex: 87200"} value={kmIndex} onValueChange={setKmIndex} />
                </div>
                <div className="space-y-2">
                  <Label>{t("Index carburant (L) *")}</Label>
                  <NumericInput mode="decimal" placeholder={fuelHint || "Ex: 68"} value={fuelIndex} onValueChange={setFuelIndex} />
                  {tankCapacity != null && <p className="text-xs text-muted-foreground">{t("Réservoir")} : {tankCapacity} L</p>}
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("Objet de la mission")}</Label>
                <Input value={missionObject} onChange={(e) => setMissionObject(e.target.value)} placeholder={t("Livraison, excursion, transport personnel…")} />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("Chaque ligne est livrée ou ramassée à l'arrêt choisi.")}</p>
              {manifest.map((row, i) => (
                <div key={i} className="grid gap-2 rounded-lg border bg-muted/20 p-3 sm:grid-cols-12">
                  <select
                    className={cn(SELECT, "sm:col-span-3")}
                    value={row.itemType}
                    onChange={(e) => setManifest((rows) => rows.map((r, j) => (j === i ? { ...r, itemType: e.target.value as ManifestRow["itemType"] } : r)))}
                  >
                    <option value="CARGO">{codeLabel("CARGO")}</option>
                    <option value="PASSENGER">{codeLabel("PASSENGER")}</option>
                    <option value="OTHER">{codeLabel("OTHER")}</option>
                  </select>
                  <Input
                    className="sm:col-span-4"
                    placeholder={row.itemType === "PASSENGER" ? t("Passagers") : t("Description (ex: sacs de riz, cartons…)")}
                    value={row.description}
                    onChange={(e) => setManifest((rows) => rows.map((r, j) => (j === i ? { ...r, description: e.target.value } : r)))}
                  />
                  <NumericInput
                    className="sm:col-span-2"
                    mode="integer"
                    placeholder="0"
                    value={row.quantity ? String(row.quantity) : ""}
                    onValueChange={(v) => setManifest((rows) => rows.map((r, j) => (j === i ? { ...r, quantity: parseIntegerInput(v) ?? 0 } : r)))}
                  />
                  <select
                    className={cn(SELECT, "sm:col-span-2")}
                    aria-label={t("Arrêt")}
                    value={row.stopIndex}
                    onChange={(e) => setManifest((rows) => rows.map((r, j) => (j === i ? { ...r, stopIndex: Number(e.target.value) } : r)))}
                  >
                    {stops.map((s, k) => (
                      <option key={k} value={k}>{k + 1}. {s.place?.label?.split(",")[0] || t("Arrêt")}</option>
                    ))}
                  </select>
                  <Button type="button" variant="ghost" size="icon" className="sm:col-span-1" disabled={manifest.length === 1}
                    onClick={() => setManifest((rows) => rows.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                className="gap-2"
                onClick={() => setManifest((rows) => [...rows, { itemType: "CARGO", description: "", quantity: 0, stopIndex: stops.length - 1 }])}
              >
                <Plus className="h-4 w-4" />
                {t("Ligne")}
              </Button>
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>

        <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t bg-card px-4 py-3 sm:px-6">
          <Button type="button" variant="secondary" asChild>
            <Link href="/dashboard/manager/trips">{t("Annuler")}</Link>
          </Button>
          <div className="flex gap-2">
            {step > 1 && (
              <Button type="button" variant="secondary" onClick={() => { setError(null); setStep((s) => s - 1); }}>
                <ArrowLeft className="h-4 w-4" />
                {t("Précédent")}
              </Button>
            )}
            {step < STEPS.length ? (
              <Button type="button" onClick={goNext}>
                {t("Suivant")}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" onClick={() => void submit()} disabled={submitting}>
                <Save className="h-4 w-4" />
                {submitting ? t("Enregistrement…") : t("Planifier le trajet")}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
