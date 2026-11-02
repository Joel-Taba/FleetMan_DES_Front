import { tr } from "./i18n-messages";

// Libellés lisibles des codes métier renvoyés par l'API (statuts, types, sévérités…).
// Les libellés sont en français canonique puis traduits par tr() selon la langue choisie :
// l'utilisateur ne doit jamais voir un code technique comme « TRAFFIC_VIOLATION ».

const LABELS: Record<string, string> = {
  // Statuts génériques
  ACTIVE: "Actif",
  INACTIVE: "Inactif",
  PENDING: "En attente",
  IN_PROGRESS: "En cours",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
  NO_SHOW: "Absent",
  ON_LEAVE: "En congé",
  LEFT: "Parti",
  LEAVE: "Congé",
  SICK_LEAVE: "Arrêt maladie",
  SUSPENSION: "Suspension",
  APPROVED: "Approuvé",
  REJECTED: "Rejeté",
  SUSPENDED: "Suspendu",
  EXPIRED: "Expiré",
  DRAFT: "Brouillon",
  PUBLISHED: "Publié",
  ARCHIVED: "Archivé",
  UNREAD: "Non lu",
  READ: "Lu",
  DISMISSED: "Ignoré",
  // Incidents
  ACCIDENT: "Accident",
  BREAKDOWN: "Panne",
  THEFT: "Vol",
  VANDALISM: "Vandalisme",
  TRAFFIC_VIOLATION: "Infraction routière",
  OTHER: "Autre",
  LOW: "Faible",
  MEDIUM: "Moyenne",
  HIGH: "Élevée",
  CRITICAL: "Critique",
  REPORTED: "Signalé",
  UNDER_INVESTIGATION: "En cours d'analyse",
  RESOLVED: "Résolu",
  CLOSED: "Clôturé",
  // Documents
  INSURANCE: "Assurance",
  REGISTRATION: "Carte grise",
  TECHNICAL_CONTROL: "Contrôle technique",
  TAX_STICKER: "Vignette",
  TRANSPORT_PERMIT: "Permis de transport",
  DRIVING_LICENSE: "Permis de conduire",
  MEDICAL_CERT: "Certificat médical",
  PROFESSIONAL_CARD: "Carte professionnelle",
  WORK_CONTRACT: "Contrat de travail",
  ID_CARD: "Pièce d'identité",
  CRIMINAL_RECORD: "Extrait de casier judiciaire",
  DOMICILE_PROOF: "Justificatif de domicile",
  COMPANY_REGISTRATION: "Immatriculation entreprise",
  ACKNOWLEDGED: "Pris en charge",
  THIRD_PARTY: "Tiers",
  UNDETERMINED: "À établir",
  DECLARED: "Déclarée",
  ACCEPTED: "Accepté",
  REFUSED: "Refusé",
  REPAIR: "Réparation",
  TOWING: "Remorquage",
  VALID: "Valide",
  REPLACED: "Remplacé",
  EXPIRING_SOON: "Expire bientôt",
  PENDING_RENEWAL: "Renouvellement en cours",
  J30: "J-30",
  J15: "J-15",
  J7: "J-7",
  // Véhicules
  AVAILABLE: "Disponible",
  ON_TRIP: "En trajet",
  MAINTENANCE: "Maintenance",
  OUT_OF_SERVICE: "Hors service",
  NEEDS_SERVICE: "Entretien requis",
  IMMOBILIZED: "Immobilisé",
  RETIRED: "Retiré du parc",
  SOLD: "Vendu",
  SCRAPPED: "Réformé (épave)",
  STOLEN: "Volé",
  TOTAL_LOSS: "Perte totale",
  RETURNED: "Restitué (fin de location)",
  DIESEL: "Diesel",
  GASOLINE: "Essence",
  HYBRID: "Hybride",
  ELECTRIC: "Électrique",
  LPG: "GPL",
  AUTOMATIC: "Automatique",
  OK: "OK",
  // Trajets
  SCHEDULED: "Créé",
  DEPARTED: "En cours",
  ARRIVED: "Arrivé à destination",
  MISSED: "Manqué",
  ONGOING: "En cours",
  PASSENGER: "Passager",
  CARGO: "Marchandise",
  // Dépenses et budgets
  FUEL: "Carburant",
  INCIDENT: "Incident",
  FINE: "Amende",
  TOLL: "Péage",
  AUTO: "Automatique",
  MANUAL: "Manuelle",
  FLEET: "Flotte",
  VEHICLE: "Véhicule",
  DRIVER: "Chauffeur",
  NORMAL: "Normal",
  WARNING: "Alerte",
  EXCEEDED: "Dépassé",
  // Maintenance
  PREVENTIVE: "Préventive",
  CORRECTIVE: "Corrective",
  EMERGENCY: "Urgence",
  UPCOMING: "À venir",
  DUE: "À faire",
  OVERDUE: "En retard",
  UP_TO_DATE: "À jour",
  MILEAGE: "Kilométrage",
  DATE: "Date",
  BOTH: "Kilométrage et date",
  OIL_CHANGE: "Vidange",
  TIRE_ROTATION: "Permutation des pneus",
  BRAKE_INSPECTION: "Contrôle des freins",
  FILTER_CHANGE: "Changement des filtres",
  TIMING_BELT: "Courroie de distribution",
  COOLANT_FLUSH: "Purge du liquide de refroidissement",
  TRANSMISSION_SERVICE: "Entretien de la transmission",
  GENERAL_INSPECTION: "Inspection générale",
  // Périodicités
  DAILY: "Quotidien",
  WEEKLY: "Hebdomadaire",
  MONTHLY: "Mensuel",
  YEARLY: "Annuel",
  // Stations-service
  TOTAL: "Total",
  SHELL: "Shell",
  OILIBYA: "OiLibya",
  CAMRAIL: "Camrail",
  // Rôles et services
  FLEET_SUPER_ADMIN: "Super administrateur",
  FLEET_ADMIN: "Administrateur",
  FLEET_MANAGER: "Gestionnaire de flotte",
  FLEET_DRIVER: "Chauffeur",
  MANAGER: "Gestionnaire",
  ADMIN: "Administrateur",
  FLEET_MANAGEMENT: "Gestion de flotte",
  COMMERCIAL: "Commercial",
  RESOURCE: "Ressources",
  // Scoring conducteur
  EXCELLENCE: "Excellence",
  GOOD: "Bon",
  SATISFACTORY: "Satisfaisant",
  INSUFFICIENT: "Insuffisant",
  // Alertes
  DOCUMENT_EXPIRY: "Expiration de document",
  BUDGET_THRESHOLD: "Seuil de budget",
  MAINTENANCE_ALERT_DUE: "Maintenance à prévoir",
  DRIVER_SCORE_DROP: "Baisse du score conducteur",
  FUEL_ANOMALY: "Anomalie carburant",
  INCIDENT_REPORTED: "Incident signalé",
  TRIP_OVERDUE: "Trajet en retard",
  MAINTENANCE_DECLARED: "Maintenance déclarée",
  IN_APP_NOTIFICATION: "Notification dans l'application",
  EMAIL: "Email",
  ENTRY: "Entrée",
  EXIT: "Sortie",
};

/** Libellés propres à un contexte, quand un même code n'y a pas le même sens. */
const DOMAIN_LABELS: Record<string, Record<string, string>> = {
  vehicleStatus: { MAINTENANCE: "En maintenance" },
  transmission: { MANUAL: "Manuelle", AUTOMATIC: "Automatique" },
  driverStatus: { ACTIVE: "Actif", SUSPENDED: "Suspendu" },
  assignmentStatus: { PENDING: "À venir" },
  orderStatus: { PENDING: "En attente de paiement", PAID: "Payée", CANCELLED: "Annulée", FAILED: "Échouée" },
};

/** « SOME_CODE » → « Some code » : repli lisible pour un code inconnu. */
export function humanizeCode(code: string): string {
  const text = code.replace(/_/g, " ").toLowerCase().trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Libellé lisible et traduit d'un code métier (« — » si absent). */
export function codeLabel(code: string | null | undefined, domain?: keyof typeof DOMAIN_LABELS | string): string {
  if (code == null || code === "") return "—";
  const key = String(code).trim();
  const label = (domain && DOMAIN_LABELS[domain]?.[key]) ?? LABELS[key];
  return label ? tr(label) : /^[A-Z0-9_]+$/.test(key) ? humanizeCode(key) : key;
}

/**
 * Remplace les codes métier connus présents dans un texte libre (ex. messages de
 * notification générés côté serveur : « Incident ACCIDENT (CRITICAL) … »).
 */
export function humanizeCodesInText(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*\b/g, (match) =>
    LABELS[match] && match.length > 2 && !["OK", "DATE", "EMAIL", "TOTAL", "SHELL"].includes(match)
      ? tr(LABELS[match]).toLowerCase()
      : match
  );
}
