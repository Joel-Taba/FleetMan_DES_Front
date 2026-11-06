"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  Gauge,
  Info,
  MapPin,
  Navigation,
  PackageMinus,
  PackagePlus,
  Phone,
  Route,
  Send,
  XCircle,
} from "lucide-react";
import { DataGate } from "../DataGate";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassEmpty,
  GlassIconButton,
  GlassNotice,
  GlassStepper,
  ScreenTitle,
  SectionTitle,
  StatRow,
  glassInputClass,
  glassLabelClass,
  glassSelectClass,
  glassTextareaClass,
  toneFromVariant,
} from "@/components/driver/glass";
import { useDriverActiveTrip } from "@/lib/offline/hooks/useDriverResources";
import { fetchTripSubmissions, submitTripComplement } from "@/lib/api/manager";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import { stopActionOfflineAware } from "@/lib/offline/mutations/trip-mutations";
import type { MissionSubmission, TripDetailLine, TripStop } from "@/lib/api/types/manager";
import { tripStatusLabel } from "@/lib/api/mappers/manager";
import { codeLabel } from "@/lib/labels";
import { useLang } from "@/lib/i18n";
import {
  SHORTAGE_REASONS,
  STOP_FAILURE_REASONS,
  isStopClosed,
  localIsoNow,
  nextStop,
  stopBadgeVariant,
  stopTime,
} from "@/lib/trips/stops";
import { cn } from "@/lib/utils";
import { useAutoRefresh } from "@/lib/trips/useAutoRefresh";
import { TripInterruptionNotice } from "../TripInterruptionNotice";

const SELECT = glassSelectClass;

function expected(line: TripDetailLine) {
  return Math.min(line.departureQuantity ?? line.quantity ?? 0, line.quantity ?? line.departureQuantity ?? 0);
}

/**
 * Tournée côté chauffeur : arrêt par arrêt (arrivée, livraison avec réceptionnaire et
 * preuve, échec motivé). Une fois tous les arrêts clos, le retour à la base est enregistré au
 * dépôt par le gestionnaire. En route, les changements de chargement lui sont signalés.
 */
export function DriverActiveTrip() {
  const { t } = useLang();
  const { data: trip, loading, error, refetch } = useDriverActiveTrip();
  const stops = useMemo(() => trip?.stops ?? [], [trip]);
  const current = nextStop(stops);
  const [mode, setMode] = useState<"deliver" | "fail" | null>(null);
  const [handled, setHandled] = useState<Record<string, { qty: string; reason: string }>>({});
  const [recipient, setRecipient] = useState("");
  const [notes, setNotes] = useState("");
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [failure, setFailure] = useState<string>("ABSENT");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [submissions, setSubmissions] = useState<MissionSubmission[]>([]);
  const [complement, setComplement] = useState({ changeType: "ADD" as "ADD" | "REMOVE", detailId: "", stopId: "", itemType: "CARGO", description: "", quantity: "" });
  const [complementMsg, setComplementMsg] = useState<string | null>(null);

  const tripId = trip?.id;
  const details = (trip?.details ?? []).filter((d) => d.id);
  const lines = current ? details.filter((d) => d.stopId === current.id) : [];

  useEffect(() => {
    if (!tripId) return;
    fetchTripSubmissions(tripId).then(setSubmissions).catch(() => setSubmissions([]));
  }, [tripId]);

  // Les décisions du gestionnaire (arrêt ajouté ou passé, changement validé ou refusé, retour
  // enregistré) apparaissent sans recharger la page.
  useAutoRefresh(() => {
    void refetch();
    if (tripId) fetchTripSubmissions(tripId).then(setSubmissions).catch(() => undefined);
  }, !busy, 30_000);

  useEffect(() => {
    setMode(null);
    setHandled({});
    setRecipient("");
    setNotes("");
    setProofUrl(null);
    setMessage(null);
  }, [current?.id]);

  async function act(stop: TripStop, action: "arrive" | "complete" | "fail", body: Record<string, unknown>) {
    if (!trip) return;
    setBusy(true);
    setMessage(null);
    try {
      await stopActionOfflineAware(trip, stop.id, action, body);
      await refetch();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : t("Action impossible.") });
    } finally {
      setBusy(false);
    }
  }

  function deliver(stop: TripStop) {
    const payload = lines.map((line) => {
      const entry = handled[line.id as string];
      const qty = entry?.qty !== undefined && entry.qty !== "" ? Number(entry.qty) : expected(line);
      return { detailId: line.id as string, quantity: qty, shortageReason: qty < expected(line) ? entry?.reason || undefined : undefined };
    });
    if (payload.some((p, i) => p.quantity < expected(lines[i]) && !p.shortageReason)) {
      setMessage({ ok: false, text: t("Indiquez le motif de l'écart (refus, avarie, manquant…).") });
      return;
    }
    if (stop.stopType === "DELIVERY" && !recipient.trim()) {
      setMessage({ ok: false, text: t("Le nom du réceptionnaire est obligatoire pour une livraison.") });
      return;
    }
    void act(stop, "complete", {
      arrivedAt: stop.arrivedAt ?? localIsoNow(),
      completedAt: localIsoNow(),
      recipientName: recipient.trim() || undefined,
      notes: notes.trim() || undefined,
      proofUrl: proofUrl ?? undefined,
      lines: payload,
    });
  }

  async function uploadProof(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await apiUploadFile(file, "delivery-proof");
      setProofUrl(uploaded.fileUrl);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : t("Échec de l'upload photo.") });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function sendComplement() {
    if (!trip) return;
    setComplementMsg(null);
    if (complement.changeType === "REMOVE" && !complement.detailId) {
      setComplementMsg(t("Choisissez la ligne du manifeste concernée."));
      return;
    }
    try {
      const line = details.find((d) => d.id === complement.detailId);
      await submitTripComplement(trip.id, {
        changeType: complement.changeType,
        detailId: complement.changeType === "REMOVE" ? complement.detailId : undefined,
        stopId: complement.changeType === "ADD" && complement.stopId ? complement.stopId : undefined,
        itemType: complement.changeType === "REMOVE" ? (line?.itemType ?? "CARGO") : complement.itemType,
        description: complement.description.trim() || undefined,
        quantity: complement.quantity ? Number(complement.quantity) : undefined,
      });
      setComplement({ changeType: "ADD", detailId: "", stopId: "", itemType: "CARGO", description: "", quantity: "" });
      setComplementMsg(t("Signalement envoyé au gestionnaire."));
      setSubmissions(await fetchTripSubmissions(trip.id));
    } catch (err) {
      setComplementMsg(err instanceof Error ? err.message : t("Envoi impossible."));
    }
  }

  const done = stops.filter(isStopClosed).length;
  const distance = trip?.distanceKm ?? trip?.computedDistanceKm ?? null;
  const returnTime = trip?.scheduledReturnDatetime ? trip.scheduledReturnDatetime.slice(11, 16) : null;
  /** Action principale de l'arrêt courant, posée en bas d'écran comme un « checkout ». */
  const dock = Boolean(trip && trip.status === "DEPARTED" && current && mode === null && (current.status === "PENDING" || current.status === "ARRIVED"));

  return (
    <div className="flex min-h-[70vh] flex-col gap-5">
      <ScreenTitle
        title={t("Course active")}
        subtitle={trip?.tripCode ?? undefined}
        backHref="/dashboard/driver/trips"
        right={
          trip && trip.status === "DEPARTED" && current?.latitude && current?.longitude ? (
            <GlassIconButton
              icon={Navigation}
              label={t("Itinéraire")}
              external
              href={`https://www.google.com/maps/dir/?api=1&destination=${current.latitude},${current.longitude}`}
            />
          ) : undefined
        }
      />
      <DataGate loading={loading} error={error}>
        {trip ? (
          <>
            {/* Héros : tournée et progression. */}
            <GlassCard className="overflow-hidden p-5">
              <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#5BB4F0]/25 blur-3xl" />
              <div className="relative flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <GlassBadge tone={trip.status === "DEPARTED" ? "success" : "info"}>
                    {trip.status === "DEPARTED" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" /> : null}
                    {tripStatusLabel(trip.status)}
                  </GlassBadge>
                  <p className="mt-3 text-sm text-[#8CCBF5]">{trip.missionObject || t("Tournée")}</p>
                  <p className="font-display text-2xl font-semibold text-[#F5F9FC]">
                    {done} / {stops.length} <span className="text-base font-medium text-white/70">{t("arrêt(s) clos")}</span>
                  </p>
                  {trip.destinationLocation ? <p className="mt-1 truncate text-sm text-white/60">→ {trip.destinationLocation}</p> : null}
                </div>
                <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[22px] border border-white/15 bg-gradient-to-br from-[#2696E4]/50 to-[#0A2334]/40 text-[#BFE3FB] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                  <Route className="h-9 w-9" aria-hidden="true" />
                </span>
              </div>
              <div className="relative mt-4 flex h-2 gap-1 overflow-hidden rounded-full">
                {stops.map((s) => (
                  <div
                    key={s.id}
                    className={cn(
                      "flex-1 rounded-full",
                      s.status === "COMPLETED" ? "bg-[#34D399]" : s.status === "FAILED" ? "bg-[#F87171]" : s.status === "SKIPPED" ? "bg-white/40" : current?.id === s.id ? "bg-[#5BB4F0]/70" : "bg-white/10"
                    )}
                  />
                ))}
              </div>
            </GlassCard>

            <StatRow
              items={[
                { icon: MapPin, label: t("Arrêts"), value: `${done}/${stops.length}` },
                { icon: Gauge, label: t("Distance"), value: distance != null ? `${distance} km` : "-" },
                { icon: Clock, label: t("Départ"), value: trip.startTime?.slice(0, 5) || "-" },
                { icon: Flag, label: t("Retour prévu"), value: returnTime || "-" },
              ]}
            />

            <TripInterruptionNotice trip={trip} role="driver" />

            {trip.status === "DEPARTED" && current ? (
              <GlassCard className="p-5">
                <div className="flex items-start gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-[#A9DBFB] to-[#5BB4F0] font-display text-lg font-bold text-[#0A2334]">
                    {current.sequence}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8CCBF5]">
                      {t("Arrêt")} {current.sequence} · {codeLabel(current.stopType, "stopType")}
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-semibold leading-snug text-[#F5F9FC]">{current.location}</h2>
                    {current.plannedArrival && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-white/60">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("Prévu")} {stopTime(current.plannedArrival)}
                      </p>
                    )}
                  </div>
                  <GlassBadge tone={toneFromVariant(stopBadgeVariant(current.status))}>{codeLabel(current.status, "stopStatus")}</GlassBadge>
                </div>
                {(current.contactName || current.contactPhone) && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate text-white/80">{current.contactName}</span>
                    {current.contactPhone && (
                      <a href={`tel:${current.contactPhone}`} className="inline-flex items-center gap-1.5 rounded-full bg-[#2696E4]/25 px-3 py-1.5 text-xs font-semibold text-[#BFE3FB] hover:bg-[#2696E4]/35">
                        <Phone className="h-3.5 w-3.5" />
                        {current.contactPhone}
                      </a>
                    )}
                  </div>
                )}
                {current.instructions && (
                  <p className="mt-3 flex gap-2 rounded-2xl border border-white/10 bg-white/[0.05] p-3 text-sm text-white/80">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8CCBF5]" aria-hidden="true" />
                    {current.instructions}
                  </p>
                )}

                {mode === null && lines.length > 0 && (
                  <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.05] p-3 text-sm">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8CCBF5]">
                      {t(current.stopType === "PICKUP" ? "À ramasser ici" : "À livrer ici")}
                    </p>
                    <ul className="space-y-1">
                      {lines.map((line) => (
                        <li key={line.id} className="flex justify-between gap-2 text-white/85">
                          <span className="min-w-0 truncate">{line.description || codeLabel(line.itemType ?? "")}</span>
                          <span className="tabular-nums text-white/60">× {expected(line)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {current.status === "ARRIVED" && mode === null && (
                  <GlassButton variant="danger" icon={XCircle} className="mt-4 w-full" onClick={() => setMode("fail")}>
                    {t("Impossible de servir")}
                  </GlassButton>
                )}

                {mode === "deliver" && (
                  <div className="mt-5 space-y-4">
                    {lines.length > 0 && (
                      <div className="space-y-3">
                        <p className="text-sm font-semibold text-[#F5F9FC]">{t(current.stopType === "PICKUP" ? "Quantités ramassées" : "Quantités livrées")}</p>
                        {lines.map((line) => {
                          const entry = handled[line.id as string] ?? { qty: "", reason: "" };
                          const qty = entry.qty !== "" ? Number(entry.qty) : expected(line);
                          return (
                            <div key={line.id} className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                              <div className="flex items-center justify-between gap-3">
                                <span className="min-w-0 text-sm text-[#F5F9FC]">
                                  {line.description || codeLabel(line.itemType ?? "")}
                                  <span className="block text-xs text-white/55">{t("prévu")} {expected(line)}</span>
                                </span>
                                <GlassStepper
                                  value={entry.qty}
                                  placeholder={expected(line)}
                                  min={0}
                                  max={current.stopType === "DELIVERY" ? expected(line) : undefined}
                                  ariaLabel={line.description || codeLabel(line.itemType ?? "")}
                                  onChange={(next) => setHandled((m) => ({ ...m, [line.id as string]: { ...entry, qty: next } }))}
                                />
                              </div>
                              {qty < expected(line) && (
                                <select
                                  className={cn(SELECT, "mt-3")}
                                  value={entry.reason}
                                  onChange={(e) => setHandled((m) => ({ ...m, [line.id as string]: { ...entry, reason: e.target.value } }))}
                                >
                                  <option value="">{t("Motif de l'écart…")}</option>
                                  {SHORTAGE_REASONS.map((r) => (
                                    <option key={r} value={r}>{codeLabel(r, "shortage")}</option>
                                  ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div>
                      <label htmlFor="recipient" className={glassLabelClass}>
                        {t("Réceptionnaire")}
                        {current.stopType === "DELIVERY" ? " *" : ""}
                      </label>
                      <input id="recipient" className={glassInputClass} value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder={t("Nom de la personne qui réceptionne")} />
                    </div>
                    <div>
                      <label htmlFor="stop-notes" className={glassLabelClass}>{t("Remarques")}</label>
                      <textarea id="stop-notes" rows={2} className={glassTextareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Réserves, état de la marchandise…")} />
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void uploadProof(e.target.files?.[0])} />
                    <GlassButton
                      variant="secondary"
                      icon={proofUrl ? CheckCircle2 : Camera}
                      className={cn("w-full", proofUrl && "border-[#34D399]/40 text-[#A7F3D0]")}
                      disabled={busy}
                      onClick={() => fileRef.current?.click()}
                    >
                      {proofUrl ? t("Preuve jointe : remplacer") : t("Photo de preuve (facultatif)")}
                    </GlassButton>
                    <div className="flex gap-2 pt-1">
                      <GlassButton variant="ghost" size="lg" className="flex-1 px-3" onClick={() => setMode(null)}>{t("Annuler")}</GlassButton>
                      <GlassButton className="flex-[2]" size="lg" arrow disabled={busy} onClick={() => deliver(current)}>
                        {busy ? t("Enregistrement…") : t("Valider l'arrêt")}
                      </GlassButton>
                    </div>
                  </div>
                )}

                {mode === "fail" && (
                  <div className="mt-5 space-y-4">
                    <div>
                      <label htmlFor="failure" className={glassLabelClass}>{t("Motif")} *</label>
                      <select id="failure" className={SELECT} value={failure} onChange={(e) => setFailure(e.target.value)}>
                        {STOP_FAILURE_REASONS.map((r) => (
                          <option key={r} value={r}>{codeLabel(r, "stopFailure")}</option>
                        ))}
                      </select>
                    </div>
                    <textarea rows={2} className={glassTextareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Précisions pour le gestionnaire")} />
                    <div className="flex gap-2">
                      <GlassButton variant="ghost" size="lg" className="flex-1 px-3" onClick={() => setMode(null)}>{t("Annuler")}</GlassButton>
                      <GlassButton variant="danger" icon={XCircle} className="flex-[2]" size="lg" disabled={busy}
                        onClick={() => void act(current, "fail", { reason: failure, notes: notes.trim() || undefined })}>
                        {t("Confirmer l'échec")}
                      </GlassButton>
                    </div>
                  </div>
                )}
                {message && <GlassNotice tone={message.ok ? "success" : "danger"} className="mt-4">{message.text}</GlassNotice>}
              </GlassCard>
            ) : (
              <GlassCard className="p-5 text-sm">
                <p className="flex items-center gap-2 font-display text-base font-semibold text-[#F5F9FC]">
                  <Flag className="h-4 w-4 text-[#8CCBF5]" />
                  {t("Tous les arrêts sont clos : retour à la base")}
                </p>
                <p className="mt-1 text-white/60">
                  {t("Le retour (relevés kilométrage et carburant) est enregistré au dépôt par votre gestionnaire.")}
                </p>
              </GlassCard>
            )}

            <section>
              <SectionTitle title={t("Arrêts de la tournée")} />
              <ol className="relative space-y-2.5">
                <span aria-hidden="true" className="absolute bottom-6 left-[27px] top-6 w-px bg-white/15" />
                {stops.map((s) => (
                  <li
                    key={s.id}
                    className={cn(
                      "relative flex items-center gap-3 rounded-[20px] border px-3 py-3 backdrop-blur-xl",
                      current?.id === s.id ? "border-[#8CCBF5]/45 bg-[#2696E4]/[0.16]" : "border-white/10 bg-white/[0.06]"
                    )}
                  >
                    <span
                      className={cn(
                        "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        current?.id === s.id ? "bg-gradient-to-b from-[#A9DBFB] to-[#5BB4F0] text-[#0A2334]" : "bg-[#0F3552] text-white/80 ring-1 ring-white/15"
                      )}
                    >
                      {s.sequence}
                    </span>
                    {s.stopType === "PICKUP" ? <PackagePlus className="h-4 w-4 shrink-0 text-[#8CCBF5]" /> : <PackageMinus className="h-4 w-4 shrink-0 text-[#8CCBF5]" />}
                    <span className="min-w-0 flex-1 text-sm text-[#F5F9FC]">
                      <span className="block truncate">{s.location}</span>
                      {(s.status === "SKIPPED" || s.status === "FAILED") && (s.failureReason || s.failureNotes) ? (
                        <span className="block truncate text-xs text-white/55">
                          {s.failureReason ? codeLabel(s.failureReason, "stopFailure") : ""}
                          {s.failureReason && s.failureNotes ? " · " : ""}
                          {s.failureNotes ?? ""}
                        </span>
                      ) : null}
                    </span>
                    <GlassBadge tone={toneFromVariant(stopBadgeVariant(s.status))}>{codeLabel(s.status, "stopStatus")}</GlassBadge>
                  </li>
                ))}
              </ol>
            </section>

            {trip.status === "DEPARTED" && (
              <GlassCard className="p-5">
                <h2 className="mb-1 font-display text-lg font-semibold text-[#F5F9FC]">{t("Changement de chargement")}</h2>
                <p className="mb-4 text-xs text-white/55">{t("Signalez au gestionnaire tout chargement ajouté ou retiré en route.")}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select className={SELECT} value={complement.changeType}
                    onChange={(e) => setComplement((c) => ({ ...c, changeType: e.target.value as "ADD" | "REMOVE" }))}>
                    <option value="ADD">{t("Chargement ajouté")}</option>
                    <option value="REMOVE">{t("Chargement retiré / refusé")}</option>
                  </select>
                  {complement.changeType === "REMOVE" ? (
                    <select className={SELECT} value={complement.detailId} onChange={(e) => setComplement((c) => ({ ...c, detailId: e.target.value }))}>
                      <option value="">{t("Ligne du manifeste…")}</option>
                      {details.map((d) => (
                        <option key={d.id} value={d.id}>{codeLabel(d.itemType ?? "")} · {d.description || "-"} ({d.quantity})</option>
                      ))}
                    </select>
                  ) : (
                    <select className={SELECT} value={complement.stopId} onChange={(e) => setComplement((c) => ({ ...c, stopId: e.target.value }))}>
                      <option value="">{t("À livrer au prochain arrêt")}</option>
                      {stops.filter((s) => !isStopClosed(s)).map((s) => (
                        <option key={s.id} value={s.id}>{s.sequence}. {s.location}</option>
                      ))}
                    </select>
                  )}
                  {complement.changeType === "ADD" && (
                    <select className={SELECT} value={complement.itemType} onChange={(e) => setComplement((c) => ({ ...c, itemType: e.target.value }))}>
                      <option value="CARGO">{codeLabel("CARGO")}</option>
                      <option value="PASSENGER">{codeLabel("PASSENGER")}</option>
                      <option value="OTHER">{codeLabel("OTHER")}</option>
                    </select>
                  )}
                  <input className={glassInputClass} placeholder={t("Description")} value={complement.description} onChange={(e) => setComplement((c) => ({ ...c, description: e.target.value }))} />
                  <input className={glassInputClass} type="number" min={1} placeholder={t("Quantité")} value={complement.quantity} onChange={(e) => setComplement((c) => ({ ...c, quantity: e.target.value }))} />
                </div>
                {complementMsg ? <p className="mt-3 text-sm text-white/70">{complementMsg}</p> : null}
                <GlassButton className="mt-4 w-full" variant="secondary" icon={Send} onClick={() => void sendComplement()}>{t("Signaler au gestionnaire")}</GlassButton>
                {submissions.length > 0 ? (
                  <ul className="mt-4 space-y-2 text-sm">
                    {submissions.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2">
                        <span className="min-w-0 text-white/85">
                          <span className="block truncate">{s.changeType === "REMOVE" ? "−" : "+"} {s.description || codeLabel(s.itemType)} {s.quantity ? `× ${s.quantity}` : ""}</span>
                          {s.status === "REJECTED" && s.rejectionReason ? (
                            <span className="block text-xs text-[#FCA5A5]">{t("Motif du refus")} : {s.rejectionReason}</span>
                          ) : null}
                          {s.status === "PENDING" ? <span className="block text-xs text-white/50">{t("En attente de validation par le gestionnaire")}</span> : null}
                        </span>
                        <GlassBadge tone={s.status === "APPROVED" ? "success" : s.status === "REJECTED" ? "danger" : "neutral"}>{codeLabel(s.status)}</GlassBadge>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </GlassCard>
            )}

            {dock && current ? (
              <>
                <div aria-hidden="true" className="h-16" />
                <div className="fixed inset-x-0 bottom-[96px] z-20 px-4">
                  <div className="mx-auto max-w-xl">
                    {current.status === "PENDING" ? (
                      <GlassButton size="lg" icon={MapPin} arrow className="w-full" disabled={busy} onClick={() => void act(current, "arrive", { arrivedAt: localIsoNow() })}>
                        {t("JE SUIS ARRIVÉ")}
                      </GlassButton>
                    ) : (
                      <GlassButton size="lg" icon={CheckCircle2} arrow className="w-full" onClick={() => setMode("deliver")}>
                        {t(current.stopType === "PICKUP" ? "Ramassage effectué" : "Livraison effectuée")}
                      </GlassButton>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </>
        ) : (
          <GlassEmpty
            icon={Route}
            title={t("Aucun trajet actif pour le moment.")}
            text={t("Vos tournées démarrent depuis vos postes planifiés.")}
            action={
              <GlassButton href="/dashboard/driver/assignments" arrow className="w-full">
                {t("Voir mes postes")}
              </GlassButton>
            }
          />
        )}
      </DataGate>
    </div>
  );
}
