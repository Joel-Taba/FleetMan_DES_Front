export type UserRole =
  | "FLEET_SUPER_ADMIN"
  | "FLEET_ADMIN"
  | "FLEET_MANAGER"
  | "FLEET_DRIVER";

export type NavItem = {
  label: string;
  href: string;
  icon: string;
  featureKey?: string;
  /** Rubrique du menu ; l'en-tête s'affiche au changement de rubrique. */
  section?: string;
};
