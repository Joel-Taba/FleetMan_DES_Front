// Équipage du trajet (second chauffeur, assistants) : types et règles pures, alignés sur le backend
// (domain/model/TripCrewRules.java, codes CRW_9xx).

export type CrewRole = "CO_DRIVER" | "ASSISTANT";

export type TripCrewMember = {
  id: string;
  tripId: string;
  role: CrewRole;
  /** Chauffeur de la flotte ; null pour une personne externe. */
  driverId: string | null;
  fullName: string;
  phone: string | null;
  addedBy?: string | null;
  createdAt?: string | null;
  removedAt?: string | null;
  removedBy?: string | null;
  removalReason?: string | null;
};

export type CrewCandidate = {
  driverId: string;
  fullName: string;
  phone: string | null;
  canCoDrive: boolean;
  coDriveBlocker: string | null;
};

export type TripCrewSummary = { tripId: string; members: TripCrewMember[] };

/** Équipier à ajouter (formulaire de planification, avant la création du trajet). */
export type CrewDraft =
  | { role: CrewRole; driverId: string; fullName: string; phone?: string | null }
  | { role: "ASSISTANT"; driverId: null; fullName: string; phone: string };

export const MAX_CREW = 3;

export function isActiveMember(m: Pick<TripCrewMember, "removedAt">) {
  return !m.removedAt;
}

export function crewRoleLabel(role: string) {
  return role === "CO_DRIVER" ? "Second chauffeur" : "Assistant";
}

/** Nom d'une personne externe : 2 à 150 caractères, espaces normalisés. */
export function normalizeExternalName(name: string) {
  const n = name.trim().replace(/\s+/g, " ");
  return n.length >= 2 && n.length <= 150 ? n : null;
}

/** Téléphone d'une personne externe : chiffres, espaces, + - . ( ) ; 6 à 15 chiffres. */
export function isValidExternalPhone(phone: string) {
  const p = phone.trim();
  if (!/^[+0-9 ().-]{6,30}$/.test(p)) return false;
  const digits = p.replace(/\D/g, "").length;
  return digits >= 6 && digits <= 15;
}

/** Personnes à bord : chauffeur principal + équipiers + passagers. */
export function peopleOnBoard(crewCount: number, passengers: number) {
  return 1 + Math.max(0, crewCount) + Math.max(0, passengers);
}

/** Message d'erreur si les places ne suffisent pas (null si le nombre de places est inconnu). */
export function seatsError(seats: number | null | undefined, crewCount: number, passengers: number) {
  if (!seats || seats <= 0) return null;
  const needed = peopleOnBoard(crewCount, passengers);
  return needed > seats ? `Places insuffisantes : ${needed} personnes à bord pour ${seats} places.` : null;
}

/**
 * Refus d'ajout d'un équipier à une composition (mêmes règles que le serveur) ; null si possible.
 * {@code principalDriverId} : chauffeur principal du trajet.
 */
export function crewJoinError(
  current: Array<Pick<TripCrewMember, "role" | "driverId" | "removedAt">>,
  role: CrewRole,
  driverId: string | null,
  principalDriverId: string | null | undefined
): string | null {
  const active = current.filter(isActiveMember);
  if (role === "CO_DRIVER" && !driverId) return "Le second chauffeur doit être un chauffeur de la flotte.";
  if (driverId && (driverId === principalDriverId || active.some((m) => m.driverId === driverId))) {
    return "Cette personne fait déjà partie de ce trajet (chauffeur principal ou équipier).";
  }
  if (role === "CO_DRIVER" && active.some((m) => m.role === "CO_DRIVER")) {
    return "Ce trajet a déjà un second chauffeur : retirez-le avant d'en désigner un autre.";
  }
  if (active.length >= MAX_CREW) return `L'équipage est complet : au plus ${MAX_CREW} équipiers en plus du chauffeur principal.`;
  return null;
}

/** La composition peut-elle être complétée ? Trajet planifié seulement. */
export function canEditCrew(status: string | null | undefined) {
  return status === "SCHEDULED";
}

/** Un équipier peut-il être retiré ? Planifié (motif facultatif) ou en cours (motif obligatoire). */
export function removalRule(status: string | null | undefined): "free" | "reason" | "closed" {
  if (status === "SCHEDULED") return "free";
  if (status === "DEPARTED" || status === "ARRIVED") return "reason";
  return "closed";
}

/** Libellé court pour la liste des trajets : « + Nana (2e chauffeur), 1 assistant ». */
export function crewShortLabel(members: TripCrewMember[] | undefined, t: (k: string) => string = (k) => k) {
  const active = (members ?? []).filter(isActiveMember);
  if (active.length === 0) return null;
  const co = active.find((m) => m.role === "CO_DRIVER");
  const assistants = active.filter((m) => m.role === "ASSISTANT").length;
  const parts: string[] = [];
  if (co) parts.push(`${co.fullName} (${t("2e chauffeur")})`);
  if (assistants > 0) parts.push(`${assistants} ${assistants > 1 ? t("assistants") : t("assistant")}`);
  return `+ ${parts.join(", ")}`;
}

/** Passagers prévus au manifeste (lignes PASSENGER). */
export function passengerCount(lines: Array<{ itemType?: string | null; quantity?: number | null; departureQuantity?: number | null }> | undefined) {
  return (lines ?? [])
    .filter((l) => l.itemType === "PASSENGER")
    .reduce((sum, l) => sum + Math.max(0, Number(l.departureQuantity ?? l.quantity ?? 0) || 0), 0);
}

/**
 * Équipage d'une trame (trajet dupliqué ou modèle) : `extensions.crew` envoyé par le serveur, lu
 * prudemment (au plus {@link MAX_CREW} équipiers valides). Chaque équipier sera revérifié à l'ajout.
 */
export function crewFromBlueprint(extensions: Record<string, unknown> | undefined | null): CrewDraft[] {
  const raw = extensions?.crew;
  if (!Array.isArray(raw)) return [];
  const drafts: CrewDraft[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    const fullName = typeof m.fullName === "string" ? m.fullName.trim() : "";
    const phone = typeof m.phone === "string" && m.phone.trim() ? m.phone.trim() : null;
    const driverId = typeof m.driverId === "string" && m.driverId ? m.driverId : null;
    if (m.role === "CO_DRIVER" && driverId) {
      drafts.push({ role: "CO_DRIVER", driverId, fullName, phone });
    } else if (m.role === "ASSISTANT" && driverId) {
      drafts.push({ role: "ASSISTANT", driverId, fullName, phone });
    } else if (m.role === "ASSISTANT" && fullName && phone) {
      drafts.push({ role: "ASSISTANT", driverId: null, fullName, phone });
    }
    if (drafts.length >= MAX_CREW) break;
  }
  return drafts;
}
