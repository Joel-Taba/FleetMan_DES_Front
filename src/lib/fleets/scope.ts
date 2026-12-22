"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  applySwitchedSession,
  getCurrentWorkContext,
  loadWorkContexts,
  switchWorkContext,
  type SwitchOutcome,
} from "@/lib/auth/contexts";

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

/** Résultat du choix de la flotte de travail (voir `chooseWorkingFleet`). */
export type WorkingFleetOutcome =
  | { kind: "local" }
  | { kind: "reloading" }
  | { kind: "failed"; outcome: SwitchOutcome };

/**
 * Choisit la flotte de travail. Le filtre reste local entre les flottes de la personne, sauf
 * pour un jeton limité à une agence (gestionnaire rattaché à ses flottes) : passer à une flotte
 * d'une AUTRE agence demande alors un nouveau jeton (switch-context avec l'agence de la flotte),
 * sinon le noyau refuserait ses données. Jeton de toute l'entreprise : filtre local seul.
 */
export async function chooseWorkingFleet(
  fleetId: string | null,
  fleets: Array<{ id: string; kernelAgencyId?: string | null }>
): Promise<WorkingFleetOutcome> {
  const current = getCurrentWorkContext();
  const targetAgency = fleetId ? fleets.find((f) => f.id === fleetId)?.kernelAgencyId ?? null : null;
  if (!fleetId || !current.agencyId || !targetAgency || targetAgency === current.agencyId) {
    setFleetScope(fleetId);
    return { kind: "local" };
  }
  const contexts = await loadWorkContexts();
  const ctx =
    contexts?.contexts.find((c) => c.organizationId === (contexts.current?.organizationId ?? current.organizationId)) ??
    contexts?.contexts.find((c) => c.current);
  if (!ctx) {
    // Changement indisponible (404) : on garde l'ancien comportement, filtre local seul.
    setFleetScope(fleetId);
    return { kind: "local" };
  }
  const outcome = await switchWorkContext({ tenantId: ctx.tenantId, organizationId: ctx.organizationId, agencyId: targetAgency });
  if (outcome.kind === "ok") {
    setFleetScope(fleetId);
    await applySwitchedSession(outcome.session);
    return { kind: "reloading" };
  }
  if (outcome.kind === "mfa") {
    setFleetScope(fleetId);
    window.location.assign(outcome.url);
    return { kind: "reloading" };
  }
  if (outcome.kind === "unsupported") {
    setFleetScope(fleetId);
    return { kind: "local" };
  }
  return { kind: "failed", outcome };
}
