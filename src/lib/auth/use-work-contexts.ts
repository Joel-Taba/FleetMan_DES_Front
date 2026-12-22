"use client";

import { useEffect, useState } from "react";
import { loadWorkContexts, type WorkContexts } from "@/lib/auth/contexts";
import { getAccessToken, onSessionChange } from "@/lib/auth/session";

/** Contextes de travail de la session courante (`null` tant qu'inconnus ou si la fonction est indisponible). */
export function useWorkContexts(enabled = true): WorkContexts | null {
  const [data, setData] = useState<WorkContexts | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let lastToken: string | null = null;
    const load = () => {
      const token = getAccessToken();
      if (token === lastToken) return;
      lastToken = token;
      void loadWorkContexts().then((value) => {
        if (alive) setData(value);
      });
    };
    load();
    const off = onSessionChange(load);
    return () => {
      alive = false;
      off();
    };
  }, [enabled]);
  return enabled ? data : null;
}
