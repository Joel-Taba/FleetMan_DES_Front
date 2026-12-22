"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMapInstance, LayerGroup } from "leaflet";
import { MAP_TILES } from "@/lib/map-tiles";

export type GeoPoint = [number, number];

/** Zone dessinée : cercle (centre + rayon en mètres) ou polygone (sommets). */
export type GeofenceShape = {
  id: string;
  shape: "CIRCLE" | "POLYGON";
  center?: GeoPoint | null;
  radiusM?: number | null;
  vertices?: GeoPoint[];
  label?: string;
  /** EXIT : zone à ne pas quitter (bleu) ; ENTRY : zone interdite (rouge). */
  alertOn: "EXIT" | "ENTRY";
  active: boolean;
  selected?: boolean;
};

type GeofenceMapProps = {
  center: GeoPoint;
  zoom?: number;
  zones: GeofenceShape[];
  /** Géométrie en cours de saisie (formulaire ouvert). */
  draft?: GeofenceShape | null;
  /** Clic sur la carte : place le centre ou ajoute un sommet. */
  onMapClick?: (lat: number, lng: number) => void;
  /** Clic sur une zone existante. */
  onZoneClick?: (id: string) => void;
  /** La vue s'ajuste aux zones à chaque nouvelle valeur (ex. identifiant de la flotte affichée). */
  fitKey?: string;
  className?: string;
};

const EXIT_COLOR = "#2696e4";
const ENTRY_COLOR = "#dc2626";
const DRAFT_COLOR = "#f59e0b";
const INACTIVE_COLOR = "#94a3b8";

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

/**
 * Carte des zones de géofencing. La carte est créée une seule fois : les zones et le brouillon
 * sont redessinés dans des calques, si bien que le zoom et la position sont conservés pendant
 * la saisie. La vue s'ajuste aux zones uniquement au premier affichage (ou au changement de flotte).
 */
export function GeofenceMap({ center, zoom = 12, zones, draft, onMapClick, onZoneClick, fitKey = "", className }: GeofenceMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const zonesLayerRef = useRef<LayerGroup | null>(null);
  const draftLayerRef = useRef<LayerGroup | null>(null);
  const clickRef = useRef(onMapClick);
  const zoneClickRef = useRef(onZoneClick);
  const fittedKeyRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  clickRef.current = onMapClick;
  zoneClickRef.current = onZoneClick;

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(containerRef.current, { center, zoom, scrollWheelZoom: true, zoomControl: false });
      mapRef.current = map;
      L.control.zoom({ position: "bottomright" }).addTo(map);
      map.attributionControl.setPrefix(false);
      L.tileLayer(MAP_TILES.url, MAP_TILES.options).addTo(map);
      zonesLayerRef.current = L.layerGroup().addTo(map);
      draftLayerRef.current = L.layerGroup().addTo(map);
      map.on("click", (e) => clickRef.current?.(e.latlng.lat, e.latlng.lng));
      setReady(true);
      setTimeout(() => map.invalidateSize(), 200);
      // Le panneau voisin change de hauteur (formulaire, liste) : la carte suit sans perdre sa vue.
      resizeObserver = new ResizeObserver(() => map.invalidateSize());
      resizeObserver.observe(containerRef.current);
    })();
    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      zonesLayerRef.current = null;
      draftLayerRef.current = null;
    };
    // La carte n'est créée qu'une fois : center et zoom ne servent qu'à la vue initiale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zonesKey = JSON.stringify(zones);
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = zonesLayerRef.current;
    if (!ready || !L || !map || !group) return;
    group.clearLayers();
    zones.forEach((z) => {
      const color = !z.active ? INACTIVE_COLOR : z.alertOn === "ENTRY" ? ENTRY_COLOR : EXIT_COLOR;
      const style = {
        color,
        fillColor: color,
        fillOpacity: z.selected ? 0.3 : 0.15,
        weight: z.selected ? 3 : 2,
        dashArray: z.active ? undefined : "6 6",
      };
      const layer = z.shape === "CIRCLE" && z.center && z.radiusM
        ? L.circle(z.center, { ...style, radius: z.radiusM })
        : z.shape === "POLYGON" && (z.vertices?.length ?? 0) >= 3
          ? L.polygon(z.vertices!, style)
          : null;
      if (!layer) return;
      if (z.label) layer.bindTooltip(escapeHtml(z.label), { sticky: true });
      layer.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        zoneClickRef.current?.(z.id);
      });
      layer.addTo(group);
    });

    // Ajuste la vue au premier affichage des zones d'une flotte, plus ensuite (zoom de l'utilisateur conservé).
    if (zones.length > 0 && fittedKeyRef.current !== fitKey) {
      fittedKeyRef.current = fitKey;
      try {
        map.fitBounds(L.featureGroup(group.getLayers() as never).getBounds().pad(0.2), { maxZoom: 15 });
      } catch {
        /* garde la vue courante */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonesKey, fitKey, ready]);

  const draftKey = JSON.stringify(draft ?? null);
  useEffect(() => {
    const L = leafletRef.current;
    const group = draftLayerRef.current;
    if (!ready || !L || !group) return;
    group.clearLayers();
    if (!draft) return;
    const style = { color: DRAFT_COLOR, fillColor: DRAFT_COLOR, fillOpacity: 0.2, weight: 3, dashArray: "8 6" };
    if (draft.shape === "CIRCLE" && draft.center) {
      if (draft.radiusM && draft.radiusM > 0) L.circle(draft.center, { ...style, radius: draft.radiusM, interactive: false }).addTo(group);
      L.circleMarker(draft.center, { radius: 6, color: "#fff", weight: 2, fillColor: DRAFT_COLOR, fillOpacity: 1, interactive: false }).addTo(group);
    }
    if (draft.shape === "POLYGON" && draft.vertices && draft.vertices.length > 0) {
      if (draft.vertices.length >= 3) L.polygon(draft.vertices, { ...style, interactive: false }).addTo(group);
      else if (draft.vertices.length === 2) L.polyline(draft.vertices, { ...style, interactive: false }).addTo(group);
      draft.vertices.forEach((v) =>
        L.circleMarker(v, { radius: 5, color: "#fff", weight: 2, fillColor: DRAFT_COLOR, fillOpacity: 1, interactive: false }).addTo(group));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, ready]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ minHeight: "100%", width: "100%", position: "relative", zIndex: 0, cursor: onMapClick ? "crosshair" : undefined }}
    />
  );
}

export default GeofenceMap;
