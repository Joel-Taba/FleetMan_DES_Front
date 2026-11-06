"use client";

import { useEffect, useRef } from "react";

/**
 * Relit une ressource à intervalle régulier et au retour sur l'onglet, tant que `enabled` :
 * les changements faits par l'autre rôle (gestionnaire ↔ chauffeur) apparaissent sans recharger
 * la page. La relecture de useApiQuery est silencieuse (pas d'écran de chargement).
 */
export function useAutoRefresh(refetch: () => unknown, enabled: boolean, intervalMs = 30_000) {
  const ref = useRef(refetch);
  ref.current = refetch;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const run = () => {
      if (document.visibilityState === "visible" && navigator.onLine !== false) void ref.current();
    };
    const timer = window.setInterval(run, intervalMs);
    const onVisible = () => document.visibilityState === "visible" && run();
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, intervalMs]);
}
