/** Remorque reprise d'une trame (trajet dupliqué ou modèle) : extensions.trailer = { trailerId, plate }. */
export type TrailerDraft = { trailerId: string; plate: string };

export function trailerFromBlueprint(extensions: Record<string, unknown> | undefined | null): TrailerDraft | null {
  const raw = extensions?.trailer;
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.trailerId !== "string" || !m.trailerId) return null;
  return { trailerId: m.trailerId, plate: typeof m.plate === "string" && m.plate ? m.plate : "" };
}
