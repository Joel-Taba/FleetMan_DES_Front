import type { IncidentCase, IncidentResponse } from "@/lib/api/types/manager";

/** Étapes d'un dossier d'incident, libellés communs au gestionnaire, au chauffeur et à l'administrateur. */
export const INCIDENT_STEPS = ["REPORTED", "ACKNOWLEDGED", "UNDER_INVESTIGATION", "RESOLVED", "CLOSED"];

export const INCIDENT_STATUS_LABEL: Record<string, string> = {
  REPORTED: "Déclaré",
  ACKNOWLEDGED: "Pris en charge",
  UNDER_INVESTIGATION: "En traitement",
  RESOLVED: "Résolu",
  CLOSED: "Clôturé",
  CANCELLED: "Annulé",
};

/** Libellé d'une étape de l'historique du dossier. */
export const INCIDENT_EVENT_LABEL: Record<string, string> = {
  DECLARED: "Incident déclaré",
  UPDATED: "Dossier mis à jour",
  ATTACHMENT_ADDED: "Pièce ajoutée",
  COST_ADDED: "Coût ajouté",
  IMMOBILIZED: "Véhicule immobilisé",
  RELEASED: "Véhicule libéré",
  REPAIR_ORDER: "Ordre de réparation ouvert",
  COMMENT: "Message du gestionnaire",
  INFO_REQUESTED: "Information demandée au chauffeur",
  DRIVER_COMMENT: "Message du chauffeur",
  INFO_PROVIDED: "Réponse du chauffeur",
};

type TimelineEvent = IncidentCase["timeline"][number];

/** Titre (français, à traduire) d'une étape de l'historique. */
export function incidentEventTitle(e: TimelineEvent): string {
  if (e.type === "STATUS_CHANGED" && e.toStatus) {
    if (e.fromStatus === "RESOLVED" && e.toStatus === "UNDER_INVESTIGATION") return "Dossier rouvert";
    return INCIDENT_STATUS_LABEL[e.toStatus] ?? e.toStatus;
  }
  return INCIDENT_EVENT_LABEL[e.type] ?? e.type;
}

/** Messages échangés (bulle) plutôt qu'étapes. */
export function isIncidentMessage(e: TimelineEvent): boolean {
  return ["COMMENT", "INFO_REQUESTED", "DRIVER_COMMENT", "INFO_PROVIDED"].includes(e.type);
}

/** Les plus récemment déclarés d'abord (date d'enregistrement, sinon date de l'incident). */
export function sortIncidents<T extends IncidentResponse>(list: T[]): T[] {
  const at = (i: T) => i.declaredAt ?? i.incidentDateTime ?? "";
  return [...list].sort((a, b) => at(b).localeCompare(at(a)));
}

export function incidentCoords(i: IncidentResponse): string | null {
  const l = i.location;
  if (!l || l.latitude == null || l.longitude == null) return null;
  return `${Number(l.latitude).toFixed(5)}, ${Number(l.longitude).toFixed(5)}`;
}

export function mapsHref(i: IncidentResponse): string | null {
  const l = i.location;
  if (!l || l.latitude == null || l.longitude == null) return null;
  return `https://www.openstreetmap.org/?mlat=${l.latitude}&mlon=${l.longitude}#map=16/${l.latitude}/${l.longitude}`;
}
