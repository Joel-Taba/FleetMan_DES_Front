import { authorizedFetch, unwrapApiData } from "@/lib/api/client";
import type { MutationRecord } from "@/lib/offline/db";
import type { PushMutationsResponse } from "@/lib/offline/sync/types";

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

async function postMutations(mutations: MutationRecord[]): Promise<Response> {
  const payload = {
    mutations: mutations.map((m) => ({
      clientMutationId: m.clientMutationId,
      clientEntityId: m.clientEntityId,
      method: m.method,
      path: m.path,
      body: m.body as Record<string, unknown> | undefined,
      clientCreatedAt: m.createdAt,
      dependsOn: m.dependsOn,
      fileUploadId: m.fileUploadId,
    })),
  };

  // Renouvellement silencieux + rejeu sur 401 (comme apiFetch).
  return authorizedFetch("/api/v1/sync/mutations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function pushSyncMutations(
  mutations: MutationRecord[]
): Promise<PushMutationsResponse> {
  const res = await postMutations(mutations);

  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || `Sync push failed (${res.status})`);
  }

  const body = (await res.json()) as ApiEnvelope<PushMutationsResponse> | PushMutationsResponse;
  return unwrapApiData(body);
}
