"use client";

import { Route, Truck } from "lucide-react";
import { SectionCard } from "./DashboardKit";
import { MapView, type LatLng, type LiveLayer, type MapPoint } from "./MapView";
import type { ApiTrip, TripPositions, TripStop } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { CAMEROON_VIEW } from "@/lib/geocoding";
import { isStalePosition, positionSummary } from "@/lib/trips/live-positions";

const STOP_COLORS: Record<TripStop["status"], string> = {
  PENDING: "#2696e4",
  ARRIVED: "#f59e0b",
  COMPLETED: "#10b981",
  FAILED: "#ef4444",
  SKIPPED: "#94a3b8",
};

const LEGEND: TripStop["status"][] = ["PENDING", "ARRIVED", "COMPLETED", "FAILED", "SKIPPED"];

/**
 * Itinéraire de la tournée : départ, arrêts numérotés colorés selon leur état, tracé dans l'ordre de passage.
 * Avec `positions` : position partagée par le chauffeur (camion) et parcours réel récent (trait plein vert).
 */
export function TripRouteMap({ trip, positions }: { trip: ApiTrip; positions?: TripPositions | null }) {
  const { t } = useLang();
  const stops = (trip.stops ?? []).filter((s) => s.latitude != null && s.longitude != null);
  const start: LatLng | null =
    trip.departureLat != null && trip.departureLng != null ? [Number(trip.departureLat), Number(trip.departureLng)] : null;
  const inProgress = trip.status === "DEPARTED" || trip.status === "ARRIVED";
  const last = positions?.last ?? null;
  const track: LatLng[] = (positions?.track ?? []).map((p) => [p.lat, p.lng] as LatLng);
  if (stops.length === 0 && !start && !last && track.length < 2 && !inProgress) return null;

  const plate = positions?.licensePlate ?? undefined;
  const summary = last ? positionSummary(last, t) : "";
  const live: LiveLayer | undefined =
    last || track.length > 1
      ? {
          vehicles: last
            ? [
                {
                  position: [last.lat, last.lng] as LatLng,
                  plate,
                  label: [plate, summary].filter(Boolean).join(" · "),
                  stale: !inProgress || isStalePosition(last),
                },
              ]
            : [],
          tracks: track.length > 1 ? [track] : [],
        }
      : undefined;

  const points: MapPoint[] = [
    ...(start ? [{ position: start, kind: "start" as const, badge: "D", color: "#0f3552", label: `${t("Départ")} · ${trip.departureLocation ?? ""}` }] : []),
    ...stops.map((s) => ({
      position: [Number(s.latitude), Number(s.longitude)] as LatLng,
      kind: "stop" as const,
      badge: String(s.sequence),
      color: STOP_COLORS[s.status],
      label: `${s.sequence}. ${s.location} · ${codeLabel(s.status, "stopStatus")}`,
    })),
  ];
  const route: LatLng[] = [...(start ? [start] : []), ...stops.map((s) => [Number(s.latitude), Number(s.longitude)] as LatLng)];
  const used = LEGEND.filter((status) => stops.some((s) => s.status === status));

  return (
    <SectionCard title={t("Itinéraire")} description={t("Ordre de passage prévu, du départ au dernier arrêt.")} icon={Route} flush>
      <div className="h-[340px] overflow-hidden border-t border-border/60">
        <MapView
          center={route[0] ?? (last ? ([last.lat, last.lng] as LatLng) : CAMEROON_VIEW.center)}
          zoom={route.length > 0 || last ? 12 : CAMEROON_VIEW.zoom}
          points={points}
          route={route}
          routeStyle="planned"
          live={live}
          className="h-full"
        />
      </div>
      {(inProgress || last) && (
        <p className="flex items-center gap-2 px-5 pt-3 text-sm">
          <Truck className={last && inProgress && !isStalePosition(last) ? "h-4 w-4 text-emerald-600" : "h-4 w-4 text-muted-foreground"} aria-hidden="true" />
          {last ? (
            <span>
              <span className="font-medium">{inProgress ? t("Position du véhicule") : t("Dernière position connue")}</span>
              <span className="text-muted-foreground"> : {summary}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{t("Position non partagée par le chauffeur")}</span>
          )}
        </p>
      )}
      <ul className="flex flex-wrap gap-x-5 gap-y-2 px-5 pt-3 text-xs text-muted-foreground">
        {start && (
          <li className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: "#0f3552" }} aria-hidden="true" />
            {t("Départ")}
          </li>
        )}
        {track.length > 1 && (
          <li className="flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full" style={{ background: "#16a34a" }} aria-hidden="true" />
            {t("Parcours réel")}
          </li>
        )}
        {used.map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: STOP_COLORS[status] }} aria-hidden="true" />
            {codeLabel(status, "stopStatus")}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
