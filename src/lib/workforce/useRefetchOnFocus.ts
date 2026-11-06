"use client";

import { useEffect, useRef } from "react";

/**
 * Relit les données quand l'onglet redevient visible (retour sur la page après une action de
 * l'autre rôle : poste modifié, véhicule réattribué, pièce contrôlée…). Au plus une fois toutes
 * les 15 secondes.
 */
export function useRefetchOnFocus(...refetchers: Array<() => unknown>) {
  const latest = useRef(refetchers);
  latest.current = refetchers;
  useEffect(() => {
    let last = Date.now();
    const onFocus = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 15_000) return;
      last = Date.now();
      for (const refetch of latest.current) void refetch();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
}
