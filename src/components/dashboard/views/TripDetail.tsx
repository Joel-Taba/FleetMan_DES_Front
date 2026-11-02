"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock, Gauge, User, Flag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  approveTripSubmission,
  fetchDrivers,
  fetchTrip,
  fetchTripSubmissions,
  fetchVehicles,
  rejectTripSubmission,
} from "@/lib/api/manager";
import type { MissionSubmission } from "@/lib/api/types/manager";
import { codeLabel } from "@/lib/labels";
import {
  driverFullName,
  driverLabel,
  formatTripDateTime,
  formatTripDistance,
  tripStatusLabel,
  vehiclePlateById,
} from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";

export function TripDetail({ id }: { id: string }) {
  const { t } = useLang();
  const searchParams = useSearchParams();
  const returnTab = searchParams.get("returnTab");
  const backHref =
    returnTab && ["ongoing", "history", "live"].includes(returnTab)
      ? `/dashboard/manager/trips?tab=${returnTab}`
      : "/dashboard/manager/trips";
  const { data: trip, loading, error, refetch } = useApiQuery(() => fetchTrip(id), [id]);
  const [submissions, setSubmissions] = useState<MissionSubmission[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    fetchTripSubmissions(id).then(setSubmissions).catch(() => setSubmissions([]));
  }, [id]);

  async function review(sub: MissionSubmission, approve: boolean) {
    setActionError(null);
    try {
      if (approve) {
        await approveTripSubmission(sub.id);
      } else {
        const reason = typeof window !== "undefined" ? window.prompt(t("Motif du refus (facultatif)")) : null;
        await rejectTripSubmission(sub.id, reason ?? undefined);
      }
      setSubmissions(await fetchTripSubmissions(id));
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }
  const { data: vehicles } = useApiQuery(() => fetchVehicles(), []);
  const { data: drivers } = useApiQuery(() => fetchDrivers(), []);

  const driver = (drivers ?? []).find((d) => d.userId === trip?.driverId);
  const plate = trip ? vehiclePlateById(vehicles ?? [], trip.vehicleId) : null;

  const facts = trip
    ? [
        { icon: User, label: t("Chauffeur"), value: driver ? (driverFullName(driver) ?? driverLabel(driver)) : "—" },
        { icon: Gauge, label: t("Distance"), value: formatTripDistance(trip) },
        { icon: Clock, label: t("Durée"), value: trip.durationMinutes != null ? `${trip.durationMinutes} min` : "—" },
        { icon: Flag, label: t("Statut"), value: tripStatusLabel(trip.status) },
      ]
    : [];

  return (
    <div className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> {t("Trajets")}
      </Link>

      <DataGate loading={loading} error={error}>
        {trip && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-primary to-primary/80 p-6 text-white shadow-dashboard">
              <div>
                <p className="text-sm text-white/80">{t("Détails du trajet")}</p>
                <h1 className="font-display text-2xl font-bold">
                  {formatTripDateTime(trip.startDate, trip.startTime)}
                </h1>
                {plate && <LicensePlate plate={plate} className="mt-3" />}
              </div>
              <Badge variant="outline">{tripStatusLabel(trip.status)}</Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {facts.map((f) => (
                <Card key={f.label}>
                  <CardContent className="flex items-center gap-3 p-4">
                    <f.icon className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">{f.label}</p>
                      <p className="font-semibold">{f.value}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader><CardTitle>{t("Informations")}</CardTitle></CardHeader>
              <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
                <div><span className="text-muted-foreground">{t("Départ")}</span><p>{formatTripDateTime(trip.startDate, trip.startTime)}</p></div>
                <div><span className="text-muted-foreground">{t("Fin")}</span><p>{trip.endDate ? formatTripDateTime(trip.endDate, trip.endTime) : "—"}</p></div>
                <div><span className="text-muted-foreground">{t("Véhicule")}</span><p>{plate ?? "—"}</p></div>
                <div><span className="text-muted-foreground">{t("Code")}</span><p className="font-mono text-xs">{trip.tripCode ?? trip.id}</p></div>
                <div><span className="text-muted-foreground">{t("Lieu de départ")}</span><p>{trip.departureLocation ?? "—"}</p></div>
                <div><span className="text-muted-foreground">{t("Destination")}</span><p>{trip.destinationLocation ?? "—"}</p></div>
                <div><span className="text-muted-foreground">{t("Arrivée à destination")}</span><p>{trip.arrivedAt ? `${trip.arrivedAt.replace("T", " ").slice(0, 16)} — ${trip.arrivalLocation ?? ""}` : "—"}</p></div>
                <div><span className="text-muted-foreground">{t("Objet de la mission")}</span><p>{trip.missionObject ?? "—"}</p></div>
                {trip.arrivalNotes ? <div className="sm:col-span-2"><span className="text-muted-foreground">{t("Remarques de livraison")}</span><p>{trip.arrivalNotes}</p></div> : null}
                {trip.status === "MISSED" || trip.status === "CANCELLED" ? (
                  <div className="sm:col-span-2"><span className="text-muted-foreground">{t("Motif")}</span><p>{trip.cancelReason ?? "—"}</p></div>
                ) : null}
              </CardContent>
            </Card>

            {(trip.details ?? []).length > 0 && (
              <Card>
                <CardHeader><CardTitle>{t("Manifeste")}</CardTitle></CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-muted-foreground">
                      <tr>
                        <th className="py-2">{t("Type")}</th>
                        <th className="py-2">{t("Description")}</th>
                        <th className="py-2 text-right">{t("Prévu")}</th>
                        <th className="py-2 text-right">{t("Chargé")}</th>
                        <th className="py-2 text-right">{t("Livré")}</th>
                        <th className="py-2 text-right">{t("Revenu à la base")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(trip.details ?? []).map((d, i) => (
                        <tr key={d.id ?? i} className="border-t">
                          <td className="py-2">{codeLabel(d.itemType ?? "")}</td>
                          <td className="py-2">{d.description || "—"}</td>
                          <td className="py-2 text-right">{d.quantity ?? "—"}</td>
                          <td className="py-2 text-right">{d.departureQuantity ?? "—"}</td>
                          <td className="py-2 text-right">{d.deliveredQuantity ?? "—"}</td>
                          <td className="py-2 text-right">{d.returnQuantity ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            {submissions.length > 0 && (
              <Card>
                <CardHeader><CardTitle>{t("Changements de chargement signalés")}</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {actionError ? <p className="text-destructive">{actionError}</p> : null}
                  {submissions.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <span>
                        <Badge variant="outline" className="mr-2">{s.changeType === "REMOVE" ? t("Retrait") : t("Ajout")}</Badge>
                        {s.description || codeLabel(s.itemType)} {s.quantity ? `× ${s.quantity}` : ""}
                        {s.rejectionReason ? <span className="ml-2 text-muted-foreground">({s.rejectionReason})</span> : null}
                      </span>
                      {s.status === "PENDING" ? (
                        <span className="flex gap-2">
                          <Button size="sm" onClick={() => void review(s, true)}>{t("Valider")}</Button>
                          <Button size="sm" variant="outline" onClick={() => void review(s, false)}>{t("Refuser")}</Button>
                        </span>
                      ) : (
                        <Badge variant={s.status === "APPROVED" ? "success" : "destructive"}>{codeLabel(s.status)}</Badge>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </DataGate>
    </div>
  );
}
