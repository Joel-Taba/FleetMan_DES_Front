/**
 * Fond de carte commun : Esri World Street Map, plus sobre et lisible que le rendu OSM
 * standard, utilisable sans clé d'API avec son attribution. (CARTO exige désormais une clé.)
 */
export const MAP_TILES = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  options: {
    maxZoom: 19,
    attribution: 'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap',
  },
};

export type MarkerKind = "start" | "stop" | "vehicle" | "pick";

/** Marqueur HTML (pas d'image à charger) : pastille numérotée ou épingle, bordure blanche et ombre douce. */
export function markerHtml(kind: MarkerKind, color: string, text = "") {
  if (kind === "vehicle") {
    return `<span style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${color};box-shadow:0 0 0 6px ${color}33,0 2px 6px rgba(15,23,42,.35);border:2px solid #fff;color:#fff;font:600 11px/1 system-ui">${text}</span>`;
  }
  if (kind === "pick") {
    return `<span style="display:block;width:22px;height:22px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35)"></span>`;
  }
  const size = kind === "start" ? 26 : 28;
  return `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35);color:#fff;font:600 12px/1 system-ui">${text}</span>`;
}
