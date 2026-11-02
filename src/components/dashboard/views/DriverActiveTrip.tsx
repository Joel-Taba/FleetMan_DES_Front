"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataGate } from "../DataGate";
import { Badge } from "@/components/ui/badge";
import { useDriverActiveTrip } from "@/lib/offline/hooks/useDriverResources";
import {
  fetchTripSubmissions,
  submitTripComplement,
} from "@/lib/api/manager";
import { registerTripArrivalOfflineAware } from "@/lib/offline/mutations/trip-mutations";
import type { MissionSubmission, TripDetailLine } from "@/lib/api/types/manager";
import { tripStatusLabel } from "@/lib/api/mappers/manager";
import { codeLabel } from "@/lib/labels";
import { useLang } from "@/lib/i18n";

function loadedQuantity(d: TripDetailLine) {
  return d.departureQuantity ?? d.quantity ?? 0;
}

/**
 * Trajet en cours côté chauffeur : arrivée à destination (quantités livrées), puis retour à la
 * base, enregistré au dépôt par le gestionnaire (relevés km et carburant). En route, le
 * chauffeur signale les changements de chargement, que le gestionnaire valide.
 */
export function DriverActiveTrip() {
  const { t } = useLang();
  const { data: trip, loading, error, refetch } = useDriverActiveTrip();
  const [delivered, setDelivered] = useState<Record<string, string>>({});
  const [arrivalNotes, setArrivalNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<MissionSubmission[]>([]);
  const [complement, setComplement] = useState({
    changeType: "ADD" as "ADD" | "REMOVE",
    detailId: "",
    itemType: "CARGO",
    description: "",
    quantity: "",
  });
  const [complementMsg, setComplementMsg] = useState<string | null>(null);

  const details = (trip?.details ?? []).filter((d) => d.id);
  const tripId = trip?.id;

  useEffect(() => {
    if (!tripId) return;
    fetchTripSubmissions(tripId).then(setSubmissions).catch(() => setSubmissions([]));
  }, [tripId]);

  async function declareArrival() {
    if (!trip) return;
    setSaving(true);
    setSaveError(null);
    try {
      const now = new Date();
      await registerTripArrivalOfflineAware(trip, {
        arrivedAt: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19),
        arrivalLocation: trip.destinationLocation ?? undefined,
        arrivalLat: trip.destinationLat ?? undefined,
        arrivalLng: trip.destinationLng ?? undefined,
        notes: arrivalNotes.trim() || undefined,
        delivered: details.map((d) => ({
          detailId: d.id as string,
          deliveredQuantity: delivered[d.id as string] !== undefined && delivered[d.id as string] !== ""
            ? Number(delivered[d.id as string])
            : loadedQuantity(d),
        })),
      });
      await refetch();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t("Impossible d'enregistrer l'arrivée."));
    } finally {
      setSaving(false);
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
        itemType: complement.changeType === "REMOVE" ? (line?.itemType ?? "CARGO") : complement.itemType,
        description: complement.description.trim() || undefined,
        quantity: complement.quantity ? Number(complement.quantity) : undefined,
      });
      setComplement({ changeType: "ADD", detailId: "", itemType: "CARGO", description: "", quantity: "" });
      setComplementMsg(t("Signalement envoyé au gestionnaire."));
      setSubmissions(await fetchTripSubmissions(trip.id));
    } catch (err) {
      setComplementMsg(err instanceof Error ? err.message : t("Envoi impossible."));
    }
  }

  return (
    <div className="flex min-h-[70vh] flex-col gap-4">
      <DataGate loading={loading} error={error}>
        {trip ? (
          <>
            <div className="rounded-xl bg-gradient-to-br from-primary/30 to-fleet-dark/80 p-6 text-white">
              <div className="flex items-center justify-between">
                <Badge variant="muted">{tripStatusLabel(trip.status)}</Badge>
                <span className="font-mono text-sm">{trip.tripCode}</span>
              </div>
              <p className="mt-6 text-sm text-white/80">{trip.departureLocation ?? t("Départ")}</p>
              <p className="text-lg font-semibold">→ {trip.destinationLocation ?? t("Destination non précisée")}</p>
              <p className="mt-2 text-sm text-white/80">
                {t("Départ")} {trip.startDate} {t("à")} {trip.startTime?.slice(0, 5)}
              </p>
              {trip.missionObject ? <p className="mt-1 text-sm text-white/80">{trip.missionObject}</p> : null}
            </div>

            {trip.status === "DEPARTED" ? (
              <div className="rounded-2xl border bg-card p-6 shadow-sm">
                <h2 className="mb-3 font-semibold">{t("Arrivée à destination")}</h2>
                {details.length > 0 ? (
                  <div className="mb-4 space-y-2">
                    <p className="text-sm text-muted-foreground">{t("Quantités livrées (par défaut : tout le chargement)")}</p>
                    {details.map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3">
                        <span className="text-sm">
                          {codeLabel(d.itemType ?? "")} — {d.description || "—"} ({t("chargé")} : {loadedQuantity(d)})
                        </span>
                        <Input
                          className="w-24"
                          type="number"
                          min={0}
                          max={loadedQuantity(d)}
                          placeholder={String(loadedQuantity(d))}
                          value={delivered[d.id as string] ?? ""}
                          onChange={(e) => setDelivered((m) => ({ ...m, [d.id as string]: e.target.value }))}
                        />
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="mb-4 space-y-2">
                  <Label>{t("Remarques de livraison")}</Label>
                  <Input value={arrivalNotes} onChange={(e) => setArrivalNotes(e.target.value)} placeholder={t("Réceptionnaire, réserves…")} />
                </div>
                {saveError ? <p className="mb-3 text-sm text-destructive">{saveError}</p> : null}
                <Button size="lg" className="w-full" disabled={saving} onClick={() => void declareArrival()}>
                  {saving ? t("Enregistrement…") : t("ARRIVÉ À DESTINATION")}
                </Button>
              </div>
            ) : (
              <div className="rounded-2xl border bg-card p-6 text-sm shadow-sm">
                <p className="font-semibold">{t("Livraison enregistrée — retour à la base")}</p>
                <p className="mt-1 text-muted-foreground">
                  {t("Le retour (relevés kilométrage et carburant) est enregistré au dépôt par votre gestionnaire.")}
                </p>
              </div>
            )}

            <div className="rounded-2xl border bg-card p-6 shadow-sm">
              <h2 className="mb-3 font-semibold">{t("Changement de chargement")}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  className="h-11 rounded-lg border px-3 text-sm"
                  value={complement.changeType}
                  onChange={(e) => setComplement((c) => ({ ...c, changeType: e.target.value as "ADD" | "REMOVE" }))}
                >
                  <option value="ADD">{t("Chargement ajouté")}</option>
                  <option value="REMOVE">{t("Chargement retiré / refusé")}</option>
                </select>
                {complement.changeType === "REMOVE" ? (
                  <select
                    className="h-11 rounded-lg border px-3 text-sm"
                    value={complement.detailId}
                    onChange={(e) => setComplement((c) => ({ ...c, detailId: e.target.value }))}
                  >
                    <option value="">{t("Ligne du manifeste…")}</option>
                    {details.map((d) => (
                      <option key={d.id} value={d.id}>{codeLabel(d.itemType ?? "")} — {d.description || "—"} ({d.quantity})</option>
                    ))}
                  </select>
                ) : (
                  <select
                    className="h-11 rounded-lg border px-3 text-sm"
                    value={complement.itemType}
                    onChange={(e) => setComplement((c) => ({ ...c, itemType: e.target.value }))}
                  >
                    <option value="CARGO">{codeLabel("CARGO")}</option>
                    <option value="PASSENGER">{codeLabel("PASSENGER")}</option>
                    <option value="OTHER">{codeLabel("OTHER")}</option>
                  </select>
                )}
                <Input
                  placeholder={t("Description")}
                  value={complement.description}
                  onChange={(e) => setComplement((c) => ({ ...c, description: e.target.value }))}
                />
                <Input
                  type="number"
                  min={1}
                  placeholder={t("Quantité")}
                  value={complement.quantity}
                  onChange={(e) => setComplement((c) => ({ ...c, quantity: e.target.value }))}
                />
              </div>
              {complementMsg ? <p className="mt-3 text-sm text-muted-foreground">{complementMsg}</p> : null}
              <Button className="mt-3" variant="outline" onClick={() => void sendComplement()}>
                {t("Signaler au gestionnaire")}
              </Button>
              {submissions.length > 0 ? (
                <ul className="mt-4 space-y-1 text-sm">
                  {submissions.map((s) => (
                    <li key={s.id} className="flex justify-between gap-2">
                      <span>
                        {s.changeType === "REMOVE" ? "−" : "+"} {s.description || codeLabel(s.itemType)} {s.quantity ? `× ${s.quantity}` : ""}
                      </span>
                      <Badge variant={s.status === "APPROVED" ? "success" : s.status === "REJECTED" ? "destructive" : "muted"}>
                        {codeLabel(s.status)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border bg-card p-8 text-center">
            <p className="text-muted-foreground">{t("Aucun trajet actif pour le moment.")}</p>
            <Button className="mt-4" asChild>
              <Link href="/dashboard/driver/assignments">{t("Voir mes postes")}</Link>
            </Button>
          </div>
        )}
      </DataGate>
    </div>
  );
}
