"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * Flotte de travail du gestionnaire : « toutes » (null) ou une flotte précise. Choisie dans
 * l'en-tête, elle filtre les listes (véhicules, chauffeurs, trajets, plannings, affectations,
 * incidents, entretiens, carburant, dépenses, documents…) pour que chaque flotte reste séparée.
 * Mémorisée par navigateur ; toute erreur de stockage est ignorée (filtre « toutes »).
 */
const KEY = "fleetman-fleet-scope";
const listeners = new Set<() => void>();
let current: string | null | undefined;

function read(): string | null {
  if (current !== undefined) return current;
  try {
    current = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
  } catch {
    current = null;
  }
  return current ?? null;
}

/** Lecture ponctuelle (hors rendu réactif), validée contre les flottes connues. */
export function readFleetScope(knownFleetIds?: string[]): string | null {
  const v = read();
  return v && (!knownFleetIds || knownFleetIds.length === 0 || knownFleetIds.includes(v)) ? v : null;
}

export function setFleetScope(fleetId: string | null) {
  current = fleetId;
  try {
    if (fleetId) window.localStorage.setItem(KEY, fleetId);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* stockage indisponible : la valeur reste en mémoire */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      current = e.newValue;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Flotte de travail. `knownFleetIds` (flottes du gestionnaire) écarte une valeur mémorisée
 * devenue invalide (flotte transférée) : on retombe alors sur « toutes ».
 */
export function useFleetScope(knownFleetIds?: string[]) {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const fleetId = stored && (!knownFleetIds || knownFleetIds.length === 0 || knownFleetIds.includes(stored)) ? stored : null;
  const set = useCallback((id: string | null) => setFleetScope(id), []);
  return { fleetId, setFleetId: set };
}

/** Garde les éléments de la flotte de travail (tous si « toutes les flottes »). */
export function useScoped<T>(items: T[] | null | undefined, fleetOf: (item: T) => string | null | undefined) {
  const { fleetId } = useFleetScope();
  return useMemo(() => {
    const list = items ?? [];
    return fleetId ? list.filter((item) => fleetOf(item) === fleetId) : list;
    // fleetOf est une fonction de lecture stable en pratique.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, fleetId]);
}
