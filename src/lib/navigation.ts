import type { NavItem, UserRole } from "./types";

const superAdminNav: NavItem[] = [
  { label: "Vue d'ensemble", href: "/dashboard/super-admin", icon: "LayoutDashboard" },
  { label: "Entreprises", href: "/dashboard/super-admin/companies", icon: "Building2", section: "Clients" },
  { label: "Demandes", href: "/dashboard/super-admin/subscriptions", icon: "ClipboardList", section: "Clients" },
  { label: "Demandes traitées", href: "/dashboard/super-admin/history", icon: "History", section: "Clients" },
  { label: "Paiements", href: "/dashboard/super-admin/orders", icon: "Wallet", section: "Revenus" },
  { label: "Plans tarifaires", href: "/dashboard/super-admin/plans", icon: "CreditCard", section: "Revenus" },
  { label: "Administrateurs", href: "/dashboard/super-admin/admins", icon: "Shield", section: "Plateforme" },
];

const adminNav: NavItem[] = [
  { label: "Vue d'ensemble", href: "/dashboard/admin", icon: "LayoutDashboard" },
  { label: "Organisation", href: "/dashboard/admin/organization", icon: "Building2", section: "Entreprise" },
  { label: "Abonnement", href: "/dashboard/admin/subscription", icon: "CreditCard", section: "Entreprise" },
  { label: "Flottes", href: "/dashboard/admin/fleets", icon: "Truck", section: "Flottes et parc" },
  { label: "Véhicules", href: "/dashboard/admin/vehicles", icon: "Car", section: "Flottes et parc" },
  { label: "Trajets", href: "/dashboard/admin/trips", icon: "Route", section: "Flottes et parc" },
  { label: "Incidents", href: "/dashboard/admin/incidents", icon: "AlertTriangle", section: "Flottes et parc" },
  { label: "Gestionnaires", href: "/dashboard/admin/managers", icon: "Users", section: "Personnel" },
  { label: "Conducteurs", href: "/dashboard/admin/drivers", icon: "UserCircle", section: "Personnel" },
  { label: "Budgets et dépenses", href: "/dashboard/admin/budget", icon: "Wallet", section: "Suivi" },
  { label: "Documents", href: "/dashboard/admin/documents", icon: "FileText", featureKey: "DOCUMENTS", section: "Suivi" },
  { label: "Référentiels", href: "/dashboard/admin/references", icon: "Database", section: "Paramètres" },
  { label: "Mon compte", href: "/dashboard/admin/settings", icon: "Settings", section: "Paramètres" },
];

const managerNav: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard/manager", icon: "LayoutDashboard" },
  { label: "Organisation", href: "/dashboard/manager/organization", icon: "Building2", section: "Entreprise" },
  { label: "Flottes", href: "/dashboard/manager/fleets", icon: "Truck", section: "Parc" },
  { label: "Véhicules", href: "/dashboard/manager/vehicles", icon: "Car", section: "Parc" },
  { label: "Conducteurs", href: "/dashboard/manager/drivers", icon: "UserCircle", section: "Parc" },
  { label: "Inscriptions", href: "/dashboard/manager/registrations", icon: "UserPlus", section: "Parc" },
  { label: "Trajets", href: "/dashboard/manager/trips", icon: "Route", featureKey: "TRIPS", section: "Exploitation" },
  { label: "Plannings", href: "/dashboard/manager/schedules", icon: "Calendar", featureKey: "SCHEDULES", section: "Exploitation" },
  { label: "Affectations", href: "/dashboard/manager/assignments", icon: "CalendarClock", featureKey: "ASSIGNMENTS", section: "Exploitation" },
  { label: "Incidents", href: "/dashboard/manager/operations/incidents", icon: "AlertTriangle", section: "Exploitation" },
  { label: "Messages", href: "/dashboard/manager/messages", icon: "MessageSquare", section: "Exploitation" },
  { label: "Maintenances", href: "/dashboard/manager/operations/maintenances", icon: "Wrench", featureKey: "OPERATIONS", section: "Entretien et coûts" },
  { label: "Carburant", href: "/dashboard/manager/operations/fuel", icon: "Droplets", featureKey: "OPERATIONS", section: "Entretien et coûts" },
  { label: "Dépenses & Budget", href: "/dashboard/manager/budget", icon: "Wallet", section: "Entretien et coûts" },
  { label: "Géofencing", href: "/dashboard/manager/geofencing", icon: "MapPin", featureKey: "GEOFENCING", section: "Contrôle" },
  { label: "Documents", href: "/dashboard/manager/documents", icon: "FileText", featureKey: "DOCUMENTS", section: "Contrôle" },
  { label: "KPI & Rapports", href: "/dashboard/manager/kpis", icon: "BarChart3", featureKey: "KPI_REPORTS", section: "Contrôle" },
  // Fil de notifications : toujours disponible (les règles d'alerte, elles, relèvent du plan).
  { label: "Notifications", href: "/dashboard/manager/notifications", icon: "Bell", section: "Compte" },
  { label: "Mon compte", href: "/dashboard/manager/settings", icon: "Settings", section: "Compte" },
];

const driverNav: NavItem[] = [
  { label: "Accueil", href: "/dashboard/driver", icon: "Home" },
  { label: "Affectations", href: "/dashboard/driver/assignments", icon: "CalendarClock" },
  { label: "Trajets", href: "/dashboard/driver/trips", icon: "Route" },
  { label: "Mon véhicule", href: "/dashboard/driver/vehicle", icon: "Car" },
  { label: "Mes documents", href: "/dashboard/driver/documents", icon: "FileText" },
  { label: "Déclarations", href: "/dashboard/driver/declarations", icon: "ClipboardList" },
  { label: "Mes incidents", href: "/dashboard/driver/incidents", icon: "AlertTriangle" },
  { label: "Messages", href: "/dashboard/driver/messages", icon: "MessageSquare" },
  { label: "Notifications", href: "/dashboard/driver/notifications", icon: "Bell" },
  { label: "Profil", href: "/dashboard/driver/profile", icon: "User" },
];

export function getNavForRole(role: UserRole): NavItem[] {
  switch (role) {
    case "FLEET_SUPER_ADMIN":
      return superAdminNav;
    case "FLEET_ADMIN":
      return adminNav;
    case "FLEET_MANAGER":
      return managerNav;
    case "FLEET_DRIVER":
      return driverNav;
    default:
      return managerNav;
  }
}

/** Routes dashboard accessibles à tout utilisateur connecté (tous rôles). */
export const SHARED_DASHBOARD_PATHS = ["/dashboard/aide"] as const;

export function isSharedDashboardPath(pathname: string): boolean {
  return SHARED_DASHBOARD_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

export function getRoleFromPath(pathname: string, fallbackRole?: UserRole | null): UserRole {
  if (pathname.startsWith("/dashboard/super-admin")) return "FLEET_SUPER_ADMIN";
  if (pathname.startsWith("/dashboard/admin")) return "FLEET_ADMIN";
  if (pathname.startsWith("/dashboard/driver")) return "FLEET_DRIVER";
  if (pathname.startsWith("/dashboard/manager")) return "FLEET_MANAGER";
  if (fallbackRole && isSharedDashboardPath(pathname)) return fallbackRole;
  return "FLEET_MANAGER";
}

export function getPageTitle(pathname: string): string {
  if (isSharedDashboardPath(pathname)) {
    if (pathname.startsWith("/dashboard/aide")) return "Centre d'aide";
  }

  const role = getRoleFromPath(pathname);
  const items = getNavForRole(role);
  const match = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (match) return match.label;

  const segment = pathname.split("/").filter(Boolean).pop() ?? "Tableau de bord";
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function getRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    FLEET_SUPER_ADMIN: "Super Administrateur",
    FLEET_ADMIN: "Administrateur",
    FLEET_MANAGER: "Gestionnaire de flotte",
    FLEET_DRIVER: "Chauffeur",
  };
  return labels[role];
}

export function getNotificationsHref(pathname: string): string {
  const role = getRoleFromPath(pathname);
  switch (role) {
    case "FLEET_ADMIN":
      return "/dashboard/admin/notifications";
    case "FLEET_DRIVER":
      return "/dashboard/driver/notifications";
    case "FLEET_MANAGER":
    default:
      return "/dashboard/manager/notifications";
  }
}
