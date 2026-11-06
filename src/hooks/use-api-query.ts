"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { readQueryCache, writeQueryCache } from "@/lib/query-cache";

function depsKey(deps: unknown[]) {
  try {
    return JSON.stringify(deps);
  } catch {
    return String(deps.length);
  }
}

/**
 * Lecture d'une ressource. Au retour sur une page, les dernières données connues s'affichent
 * immédiatement (pas de chargement visible) pendant qu'une mise à jour part en arrière-plan.
 */
export function useApiQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = []
) {
  const pathname = usePathname();
  const slot = useId();
  const key = `${getCurrentUser()?.id ?? "anon"}|${pathname}|${slot}|${depsKey(deps)}`;
  const cached = readQueryCache<T>(key);
  const [data, setData] = useState<T | null>(cached ?? null);
  const [loading, setLoading] = useState(cached === undefined);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(key);
  keyRef.current = key;

  const load = useCallback(async () => {
    const requestKey = keyRef.current;
    const known = readQueryCache<T>(requestKey);
    if (known === undefined) setLoading(true);
    else setData(known);
    setError(null);
    try {
      const result = await fetcher();
      writeQueryCache(requestKey, result);
      if (keyRef.current === requestKey) setData(result);
    } catch (e) {
      if (keyRef.current === requestKey && known === undefined) {
        setError(e instanceof Error ? e.message : "Erreur de chargement");
      }
    } finally {
      if (keyRef.current === requestKey) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, refetch: load };
}
