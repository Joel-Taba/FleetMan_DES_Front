"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type {
  Map as LeafletMapInstance,
  CircleMarker,
  Marker,
  Polyline,
  Circle,
  LayerGroup,
} from "leaflet";
import { MAP_TILES, markerHtml, type MarkerKind } from "@/lib/map-tiles";

export type LatLng = [number, number];

export type MapPoint = {
  position: LatLng;
  label?: string;
  color?: string;
  /** Pastille numérotée (arrêt), départ, véhicule ; sans valeur : point simple. */
  kind?: MarkerKind;
  /** Texte de la pastille (numéro d'arrêt, initiale…). */
  badge?: string;
};

export type MapZone = {
  center: LatLng;
  /** Rayon en mètres. */
  radius: number;
  color?: string;
  label?: string;
};

/** Véhicule suivi en direct : position partagée par le chauffeur. */
export type LiveVehicleMarker = {
  position: LatLng;
  /** Plaque affichée sous le camion. */
  plate?: string;
  /** Infobulle (plaque, âge de la position, vitesse). */
  label?: string;
  /** Position ancienne : marqueur grisé. */
  stale?: boolean;
};

/** Couche « temps réel » : mise à jour sans reconstruire la carte (zoom et déplacement conservés). */
export type LiveLayer = {
  vehicles: LiveVehicleMarker[];
  /** Parcours réel récent (un tracé par véhicule). */
  tracks: LatLng[][];
};

const LIVE_COLOR = "#16a34a";
const STALE_COLOR = "#64748b";
const TRUCK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

/** Camion dans une pastille (verte si la position est fraîche, grise sinon), plaque en dessous. */
function truckHtml(color: string, plate?: string) {
  const badge = plate
    ? `<span style="position:absolute;top:38px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1px 6px;border-radius:6px;background:#fff;border:1px solid rgba(15,23,42,.15);box-shadow:0 1px 3px rgba(15,23,42,.2);color:#0f172a;font:600 10px/1.4 ui-monospace,monospace">${escapeHtml(plate)}</span>`
    : "";
  return `<span style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 0 0 6px ${color}33,0 2px 8px rgba(15,23,42,.35)">${TRUCK_SVG}${badge}</span>`;
}

type LeafletMapProps = {
  center: LatLng;
  zoom?: number;
  points?: MapPoint[];
  /** Tracé d'itinéraire reliant une liste de points. */
  route?: LatLng[];
  zones?: MapZone[];
  className?: string;
  /** Ajuste automatiquement la vue pour englober tous les éléments. */
  fitToContent?: boolean;
  /** Itinéraire prévu (pointillés) ou parcours réel (trait plein). */
  routeStyle?: "planned" | "actual";
  /** Positions en direct des véhicules et parcours récent, rafraîchis sans recréer la carte. */
  live?: LiveLayer;
};

/**
 * Carte Leaflet rendue uniquement côté client (import dynamique de la lib pour
 * éviter les erreurs SSR liées à `window`). Utilise des `circleMarker` plutôt
 * que les marqueurs par défaut afin d'éviter les soucis d'assets d'icônes avec
 * le bundler.
 */
export function LeafletMap({
  center,
  zoom = 12,
  points = [],
  route = [],
  zones = [],
  className,
  fitToContent = true,
  routeStyle = "actual",
  live,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const baseLayersRef = useRef<(CircleMarker | Marker | Polyline | Circle)[]>([]);
  const liveGroupRef = useRef<LayerGroup | null>(null);
  const liveFittedRef = useRef(false);
  // Incrémenté à chaque (re)création de la carte : la couche temps réel s'y redessine.
  const [mapVersion, setMapVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMapInstance | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      map = L.map(containerRef.current, {
        center,
        zoom,
        scrollWheelZoom: false,
        attributionControl: true,
        zoomControl: false,
      });
      mapRef.current = map;
      L.control.zoom({ position: "bottomright" }).addTo(map);
      map.attributionControl.setPrefix(false);

      L.tileLayer(MAP_TILES.url, MAP_TILES.options).addTo(map);

      const layers: (CircleMarker | Marker | Polyline | Circle)[] = [];

      zones.forEach((z) => {
        const circle = L.circle(z.center, {
          radius: z.radius,
          color: z.color ?? "#2696e4",
          fillColor: z.color ?? "#2696e4",
          fillOpacity: 0.18,
          weight: 2,
        }).addTo(map!);
        if (z.label) circle.bindTooltip(z.label);
        layers.push(circle);
      });

      if (route.length > 1) {
        // Liseré blanc sous le tracé : il reste lisible sur les routes et les zones bâties.
        L.polyline(route, { color: "#ffffff", weight: 7, opacity: 0.9, lineCap: "round", lineJoin: "round" }).addTo(map!);
        const line = L.polyline(route, {
          color: "#2696e4",
          weight: 4,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round",
          dashArray: routeStyle === "planned" ? "2 9" : undefined,
        }).addTo(map!);
        layers.push(line);
      }

      points.forEach((p) => {
        const color = p.color ?? "#2696e4";
        const marker = p.kind
          ? L.marker(p.position, {
              icon: L.divIcon({
                className: "",
                html: markerHtml(p.kind, color, p.badge ?? ""),
                iconSize: [30, 30],
                iconAnchor: p.kind === "pick" ? [11, 26] : [15, 15],
              }),
              riseOnHover: true,
            }).addTo(map!)
          : L.circleMarker(p.position, {
              radius: 8,
              color: "#ffffff",
              weight: 2,
              fillColor: color,
              fillOpacity: 1,
            }).addTo(map!);
        if (p.label) marker.bindTooltip(p.label, { permanent: false, direction: "top", offset: [0, -12] });
        layers.push(marker);
      });

      if (fitToContent && layers.length > 0) {
        try {
          const group = L.featureGroup(layers as never);
          const bounds = group.getBounds();
          // Un seul point : vue de quartier plutôt qu'un zoom maximal sur une emprise nulle.
          if (bounds.getNorthEast().equals(bounds.getSouthWest())) map.setView(bounds.getCenter(), 14);
          else map.fitBounds(bounds.pad(0.25), { maxZoom: 15 });
        } catch {
          /* garde le centre par défaut si bounds invalides */
        }
      }

      baseLayersRef.current = layers;
      liveFittedRef.current = false;
      setMapVersion((v) => v + 1);

      // Corrige le rendu des tuiles quand le conteneur est animé/redimensionné.
      setTimeout(() => map?.invalidateSize(), 200);
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      liveGroupRef.current = null;
      baseLayersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify({ center, zoom, points, route, zones, routeStyle })]);

  const liveKey = JSON.stringify(live ?? null);
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;
    liveGroupRef.current?.remove();
    liveGroupRef.current = null;
    if (!live || (live.vehicles.length === 0 && live.tracks.every((tr) => tr.length < 2))) return;

    const group = L.layerGroup().addTo(map);
    liveGroupRef.current = group;
    const drawn: (Marker | Polyline)[] = [];
    live.tracks.forEach((track) => {
      if (track.length < 2) return;
      L.polyline(track, { color: "#ffffff", weight: 7, opacity: 0.85, lineCap: "round", lineJoin: "round" }).addTo(group);
      drawn.push(L.polyline(track, { color: LIVE_COLOR, weight: 4, opacity: 0.9, lineCap: "round", lineJoin: "round" }).addTo(group));
    });
    live.vehicles.forEach((v) => {
      const marker = L.marker(v.position, {
        icon: L.divIcon({ className: "", html: truckHtml(v.stale ? STALE_COLOR : LIVE_COLOR, v.plate), iconSize: [34, 34], iconAnchor: [17, 17] }),
        riseOnHover: true,
        zIndexOffset: 1000,
      }).addTo(group);
      if (v.label) marker.bindTooltip(escapeHtml(v.label), { direction: "top", offset: [0, -18] });
      drawn.push(marker);
    });

    // Premier affichage des positions : la vue englobe aussi le véhicule. Ensuite elle n'est
    // plus touchée, pour ne pas gêner le gestionnaire qui zoome ou se déplace sur la carte.
    if (fitToContent && !liveFittedRef.current && drawn.length > 0) {
      liveFittedRef.current = true;
      try {
        const bounds = L.featureGroup([...baseLayersRef.current, ...drawn] as never).getBounds();
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) map.setView(bounds.getCenter(), 14);
        else map.fitBounds(bounds.pad(0.25), { maxZoom: 15 });
      } catch {
        /* garde la vue courante */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKey, mapVersion]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ minHeight: "100%", width: "100%", position: "relative", zIndex: 0 }}
    />
  );
}

export default LeafletMap;
