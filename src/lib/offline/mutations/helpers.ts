import { ApiError } from "@/lib/api/client";
import { apiFetch } from "@/lib/api/mock-wrapper";
import { getCurrentUser, getPrimaryRole } from "@/lib/auth/session";
import { createClientId, type EntityType, type OfflineRole } from "@/lib/offline/db";
import {
  isBackofficeOfflineRole,
  isOfflineModeEnabled,
  type OfflineFetchOptions,
} from "@/lib/offline/api-client";
import { readBrowserOnline } from "@/lib/offline/network/online";
import {
  deleteEntity,
  extractEntityId,
  newClientEntityId,
  upsertEntity,
} from "@/lib/offline/repositories/entity-store";
import { enqueueMutation } from "@/lib/offline/queue/mutation-queue";

/** Résultats provisoires d'actions mises en file (pas encore reçues par le serveur). */
const queuedResults = new WeakSet<object>();

/** Vrai si l'action a été mise en file hors ligne au lieu d'être envoyée : l'écran doit le dire. */
export function isQueuedResult(result: unknown): boolean {
  return typeof result === "object" && result !== null && queuedResults.has(result);
}

export function resolveOfflineRole(): OfflineRole | null {
  const user = getCurrentUser();
  if (!user?.roles?.length) return null;
  const primary = getPrimaryRole(user.roles);
  if (!primary || !isBackofficeOfflineRole(primary)) return null;
  return primary;
}

type ValidationResult = { ok: true } | { ok: false; message: string };

/**
 * Le navigateur se croit en ligne mais le serveur ne répond pas (Wi-Fi sans Internet, serveur
 * arrêté) : `fetch` échoue sans réponse HTTP. L'action peut alors partir dans la file avec la
 * même clé d'idempotence (si la requête était tout de même arrivée, le serveur ne la rejouera pas).
 */
export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 0;
  return error instanceof TypeError;
}

export type OfflineMutationConfig<TBody, TResult> = {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: TBody;
  entityType?: EntityType;
  clientEntityId?: string;
  clientMutationId?: string;
  fileUploadId?: string;
  entityExtras?: { fleetId?: string; userId?: string };
  validate?: () => ValidationResult;
  optimistic?: (clientEntityId: string) => TResult;
  beforeOffline?: () => Promise<void>;
};

export async function executeOfflineMutation<TBody, TResult>(
  config: OfflineMutationConfig<TBody, TResult>
): Promise<TResult> {
  const validation = config.validate?.();
  if (validation && !validation.ok) {
    throw new ApiError(validation.message, 400);
  }

  const offlineActive = isOfflineModeEnabled();
  const role = resolveOfflineRole();
  const online = readBrowserOnline();
  const clientMutationId = config.clientMutationId ?? createClientId();
  const needsOptimisticId =
    config.method === "POST" && Boolean(config.optimistic && config.entityType);
  const clientEntityId =
    config.clientEntityId ?? (needsOptimisticId ? newClientEntityId() : undefined);

  const queueLocally = async (): Promise<TResult> => {
    if (config.beforeOffline) {
      await config.beforeOffline();
    }
    if (config.entityType && clientEntityId && config.optimistic) {
      const optimistic = config.optimistic(clientEntityId);
      await upsertEntity(config.entityType, clientEntityId, optimistic, config.entityExtras);
    }
    await enqueueMutation({
      role: role!,
      method: config.method,
      path: config.path,
      body: config.body,
      clientEntityId,
      clientMutationId,
      fileUploadId: config.fileUploadId,
      createsEntity: needsOptimisticId && !config.clientEntityId,
    });
    const queued = (
      config.optimistic && clientEntityId ? config.optimistic(clientEntityId) : { queued: true }
    ) as TResult;
    if (typeof queued === "object" && queued !== null) queuedResults.add(queued);
    return queued;
  };

  // Hors ligne seulement : la modification locale anticipe une action mise en file. En ligne, le
  // cache n'est touché qu'après l'accord du serveur ; sinon une action refusée (suppression d'un
  // véhicule en trajet, doublon…) restait appliquée à l'écran malgré le message d'erreur.
  if (offlineActive && role && !online) {
    return queueLocally();
  }

  const fetchOptions: OfflineFetchOptions = {
    method: config.method,
    headers: { "Idempotency-Key": clientMutationId },
    clientEntityId,
    clientMutationId,
    ...(config.body !== undefined ? { body: JSON.stringify(config.body) } : {}),
  };

  let result: TResult;
  try {
    result = await apiFetch<TResult>(config.path, fetchOptions);
  } catch (error) {
    if (offlineActive && role && isNetworkFailure(error)) {
      return queueLocally();
    }
    throw error;
  }

  if (offlineActive && role && config.beforeOffline) {
    await config.beforeOffline();
  }

  if (offlineActive && role && config.entityType && result) {
    const serverId = extractEntityId(result);
    if (serverId) {
      if (clientEntityId && serverId !== clientEntityId) {
        await deleteEntity(config.entityType, clientEntityId);
      }
      await upsertEntity(config.entityType, serverId, result, config.entityExtras);
    }
  }

  return result;
}

export async function executeOfflineDelete(
  entityType: EntityType,
  entityId: string,
  path: string
): Promise<void> {
  const offlineActive = isOfflineModeEnabled();
  const role = resolveOfflineRole();
  const online = readBrowserOnline();
  const clientMutationId = createClientId();

  if (offlineActive && role && !online) {
    await deleteEntity(entityType, entityId);
    await enqueueMutation({
      role,
      method: "DELETE",
      path,
      clientMutationId,
    });
    return;
  }

  // En ligne : retrait du cache seulement si le serveur accepte la suppression.
  try {
    await apiFetch<void>(path, {
      method: "DELETE",
      headers: { "Idempotency-Key": clientMutationId },
      clientMutationId,
    });
  } catch (error) {
    if (offlineActive && role && isNetworkFailure(error)) {
      await deleteEntity(entityType, entityId);
      await enqueueMutation({ role, method: "DELETE", path, clientMutationId });
      return;
    }
    throw error;
  }
  if (offlineActive && role) {
    await deleteEntity(entityType, entityId);
  }
}
