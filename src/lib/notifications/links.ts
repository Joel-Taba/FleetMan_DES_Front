/**
 * Écran à ouvrir depuis une notification, selon son événement (data.type), les identifiants
 * qu'elle porte (contrat AppNotifier) et le rôle de celui qui la lit. null : aucune page dédiée.
 */
export type NotificationViewer = "manager" | "admin" | "driver";

type Linkable = { event?: string | null; data?: Record<string, string> | null };

/** Trajet en cours côté chauffeur : départ, arrêts, preuves, interruption / reprise. */
const ACTIVE_TRIP = /(STARTED|DEPART|INTERRUPT|RESUM|REPLACED|STOP_|SUBMISSION|IN_PROGRESS|CHECKLIST|ARRIV)/;

export function notificationHref(n: Linkable, viewer: NotificationViewer): string | null {
  const d = n.data ?? {};
  const event = (n.event ?? d.type ?? "").toUpperCase();
  const is = (prefix: string) => event.startsWith(prefix);

  const isMessage = event === "MESSAGE_RECEIVED" || Boolean(d.messageId);

  if (viewer === "driver") {
    if (isMessage) return "/dashboard/driver/messages";
    if (is("EXPENSE_") || is("FUEL_") || is("MAINTENANCE_") || d.fuelRechargeId || d.maintenanceId || d.expenseId) {
      return "/dashboard/driver/declarations";
    }
    // Mission interrompue / reprise après un incident : le chauffeur retrouve son trajet.
    if (d.tripId && /^INCIDENT_TRIP_(INTERRUPTED|RESUMED)/.test(event)) return "/dashboard/driver/trips/active";
    if (d.incidentId) return `/dashboard/driver/incidents/${d.incidentId}`;
    if (d.tripId || is("TRIP_") || is("STOP_") || is("SUBMISSION_")) {
      const active = Boolean(d.stopId || d.submissionId) || ACTIVE_TRIP.test(event);
      return active ? "/dashboard/driver/trips/active" : "/dashboard/driver/trips";
    }
    if (d.assignmentId || d.scheduleId || d.absenceId || is("SHIFT_") || is("SCHEDULE_") || is("ABSENCE_") || is("ASSIGNMENT_")) {
      return "/dashboard/driver/assignments";
    }
    if (d.documentId || is("DOCUMENT_")) return "/dashboard/driver/documents";
    if (d.vehicleId || is("VEHICLE_")) return "/dashboard/driver/vehicle";
    return null;
  }

  if (viewer === "admin") {
    if (is("SUBSCRIPTION") || event === "SUBSCRIPTION") return "/dashboard/admin/subscription";
    if (d.expenseId || is("EXPENSE_") || is("BUDGET_")) return "/dashboard/admin/budget";
    if (d.incidentId) return `/dashboard/admin/incidents/${d.incidentId}`;
    if (is("INCIDENT_")) return "/dashboard/admin/incidents";
    if (d.tripId || is("TRIP_")) return "/dashboard/admin/trips";
    if (d.documentId || is("DOCUMENT_")) return "/dashboard/admin/documents";
    if (d.managerId) return `/dashboard/admin/managers/${d.managerId}`;
    if (d.driverId || d.absenceId || is("ABSENCE_")) return "/dashboard/admin/drivers";
    if (d.vehicleId || d.maintenanceId || d.fuelRechargeId || is("VEHICLE_") || is("MAINTENANCE_") || is("FUEL_")) {
      return "/dashboard/admin/vehicles";
    }
    return null;
  }

  // Gestionnaire
  if (isMessage) {
    return d.driverId ? `/dashboard/manager/messages?driver=${d.driverId}` : "/dashboard/manager/messages";
  }
  // Inscription d'un chauffeur : demande, activation, puis dossier à contrôler.
  if (event === "DRIVER_REGISTRATION_REQUESTED" || event === "DRIVER_ACCOUNT_ACTIVATED" || d.registrationId) {
    return "/dashboard/manager/registrations";
  }
  if (event === "DRIVER_ONBOARDING_COMPLETED" && d.driverId) return `/dashboard/manager/drivers/${d.driverId}`;
  if (d.expenseId || is("EXPENSE_") || is("BUDGET_")) return "/dashboard/manager/budget?tab=expenses";
  if (d.incidentId) return `/dashboard/manager/operations/incidents/${d.incidentId}`;
  if (is("INCIDENT_")) return "/dashboard/manager/operations/incidents";
  if (d.tripId) return `/dashboard/manager/trips/${d.tripId}`;
  if (is("TRIP_")) return "/dashboard/manager/trips";
  if (d.scheduleId) return `/dashboard/manager/schedules/${d.scheduleId}`;
  if (d.assignmentId || is("SHIFT_") || is("ASSIGNMENT_")) return "/dashboard/manager/assignments";
  if (d.absenceId || is("ABSENCE_")) return d.driverId ? `/dashboard/manager/drivers/${d.driverId}` : "/dashboard/manager/drivers";
  if (d.documentId || is("DOCUMENT_")) return "/dashboard/manager/documents";
  if (d.maintenanceId || is("MAINTENANCE_")) return "/dashboard/manager/operations/maintenances";
  if (d.fuelRechargeId || is("FUEL_")) return "/dashboard/manager/operations/fuel";
  if (d.vehicleId) return `/dashboard/manager/vehicles/${d.vehicleId}`;
  if (d.driverId) return `/dashboard/manager/drivers/${d.driverId}`;
  // L'abonnement ne concerne que l'administrateur de l'entreprise : pas de page côté gestionnaire.
  return null;
}
