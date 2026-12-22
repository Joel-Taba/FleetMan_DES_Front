"use client";

import dynamic from "next/dynamic";

/** Carte de géofencing chargée côté client uniquement (Leaflet a besoin de `window`). */
export const GeofenceMapView = dynamic(() => import("./GeofenceMap").then((m) => m.GeofenceMap), {
  ssr: false,
  loading: () => <div className="h-full min-h-[420px] w-full animate-pulse bg-muted" />,
});

export type { GeofenceShape, GeoPoint } from "./GeofenceMap";
