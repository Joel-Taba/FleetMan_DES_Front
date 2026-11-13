"use client";

import { useCallback } from "react";
import { useApiQuery } from "@/hooks/use-api-query";
import type { EntityType } from "@/lib/offline/db";
import { useOfflineEntityList } from "@/lib/offline/hooks/useOfflineEntityList";
import { useOfflineOptional } from "@/lib/offline/network/OfflineProvider";

type UseManagerEntityListOptions<T> = {
  entityType: EntityType;
  fetcher: () => Promise<T[]>;
  deps?: unknown[];
};

export function useManagerEntityList<T>({
  entityType,
  fetcher,
  deps = [],
}: UseManagerEntityListOptions<T>) {
  const offline = useOfflineOptional();
  const offlineReady = Boolean(offline?.isOfflineMode && offline.bootstrapComplete);
  const cached = useOfflineEntityList<T>(entityType, offlineReady);
  const shouldFetchNetwork = !offlineReady || offline?.isOnline;

  const {
    data: networkData,
    loading: networkLoading,
    error,
    refetch: refetchNetwork,
  } = useApiQuery(
    () => (shouldFetchNetwork ? fetcher() : Promise.resolve([] as T[])),
    [offlineReady, offline?.isOnline, offline?.syncVersion, ...deps]
  );

  // Cache vide alors que le serveur a répondu (liste jamais mise en cache, cache purgé) : on
  // affiche la réponse du serveur plutôt qu'un faux « aucune donnée ».
  const useCache =
    offlineReady && (cached.data.length > 0 || !offline?.isOnline || !networkData?.length);
  const data = useCache ? cached.data : (networkData ?? []);
  const loading = useCache
    ? cached.data.length === 0 && (cached.isLoading || Boolean(offline?.isOnline && networkLoading))
    : networkLoading;

  const refetch = useCallback(async () => {
    if (offlineReady && offline?.isOnline) {
      await offline.triggerSync();
    }
    if (shouldFetchNetwork) {
      await refetchNetwork();
    }
  }, [offlineReady, offline, shouldFetchNetwork, refetchNetwork]);

  return { data, loading, error, refetch, offlineReady };
}
