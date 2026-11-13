import type { MutationRecord } from "@/lib/offline/db/types";
import type { MutationResult } from "@/lib/offline/sync/types";

/**
 * Règles pures du rejeu de la file hors ligne (sans IndexedDB ni réseau), testées dans
 * replay-rules.test.ts.
 */

export type ReplayOutcome =
  /** Exécutée (ou déjà exécutée avec la même clé) : retirée de la file. */
  | { kind: "synced" }
  /** Refus métier 409 : l'utilisateur choisit d'abandonner ou de réessayer. */
  | { kind: "conflict"; message: string }
  /** Refus définitif (validation, droit, introuvable…) : plus aucun renvoi automatique. */
  | { kind: "failed"; message: string }
  /** Incident passager (serveur indisponible, session à renouveler) : nouvel essai plus tard. */
  | { kind: "retry"; message: string };

function readableMessage(result: MutationResult): string | undefined {
  if (result.errorMessage && result.errorMessage.trim()) return result.errorMessage;
  const body = result.responseBody;
  if (body && typeof body === "object") {
    const detail = (body as Record<string, unknown>).detail ?? (body as Record<string, unknown>).message;
    if (typeof detail === "string" && detail.trim()) return detail;
  }
  return undefined;
}

function isTransientStatus(status: number | undefined): boolean {
  return status == null || status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
}

export function classifyReplayResult(result: MutationResult): ReplayOutcome {
  const status = result.httpStatus;
  const message = readableMessage(result);

  if (result.status === "OK" || result.status === "DUPLICATE") {
    // Le serveur renvoie en DUPLICATE la réponse enregistrée sous cette clé : si c'était un
    // refus (409 conservé), l'action n'a jamais été appliquée et ne doit pas passer pour faite.
    if (status == null || status < 400) return { kind: "synced" };
    if (status === 409) return { kind: "conflict", message: message ?? "Conflit métier" };
    if (isTransientStatus(status)) return { kind: "retry", message: message ?? `Erreur ${status}` };
    return { kind: "failed", message: message ?? `Erreur ${status}` };
  }

  if (result.status === "CONFLICT") {
    return { kind: "conflict", message: message ?? "Conflit métier" };
  }

  if (isTransientStatus(status)) {
    return { kind: "retry", message: message ?? "Erreur de synchronisation" };
  }
  return { kind: "failed", message: message ?? `Erreur ${status}` };
}

/** Identifiants provisoires (créations hors ligne) cités par une mutation, dans son chemin ou son corps. */
export function referencedClientIds(mutation: MutationRecord, clientIds: Set<string>): string[] {
  if (clientIds.size === 0) return [];
  const haystack = `${mutation.path} ${mutation.body === undefined ? "" : JSON.stringify(mutation.body)}`;
  const found: string[] = [];
  for (const id of clientIds) {
    // Une création ne dépend pas d'elle-même ; une action sur cet élément (même clientEntityId) si.
    if (mutation.createsEntity && id === mutation.clientEntityId) continue;
    if (haystack.includes(id) || id === mutation.clientEntityId) found.push(id);
  }
  return found;
}

/** Remplace les identifiants provisoires connus par ceux attribués par le serveur (chemin + corps). */
export function remapMutation(
  mutation: MutationRecord,
  idMap: Map<string, string>
): MutationRecord {
  if (idMap.size === 0) return mutation;
  const swap = (text: string) => {
    let next = text;
    for (const [clientId, serverId] of idMap) {
      if (next.includes(clientId)) next = next.split(clientId).join(serverId);
    }
    return next;
  };
  return {
    ...mutation,
    path: swap(mutation.path),
    body: mutation.body === undefined ? undefined : JSON.parse(swap(JSON.stringify(mutation.body))),
  };
}

/**
 * Découpe la file en lots envoyés l'un après l'autre : une mutation qui cite l'identifiant
 * provisoire d'une création du lot en cours part dans le lot suivant, une fois l'identifiant
 * serveur connu (ex. créer un trajet hors ligne puis le démarrer).
 */
export function splitIntoBatches(
  pending: MutationRecord[],
  unresolvedClientIds: Set<string>
): MutationRecord[][] {
  const batches: MutationRecord[][] = [];
  let current: MutationRecord[] = [];
  let createdInCurrent = new Set<string>();
  for (const mutation of pending) {
    const refs = referencedClientIds(mutation, unresolvedClientIds);
    if (refs.some((id) => createdInCurrent.has(id)) && current.length > 0) {
      batches.push(current);
      current = [];
      createdInCurrent = new Set();
    }
    current.push(mutation);
    if (mutation.createsEntity && mutation.clientEntityId && unresolvedClientIds.has(mutation.clientEntityId)) {
      createdInCurrent.add(mutation.clientEntityId);
    }
  }
  if (current.length > 0) batches.push(current);
  return batches;
}
