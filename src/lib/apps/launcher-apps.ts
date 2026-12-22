/**
 * Lanceur d'applications Yowyob (grille de points de l'en-tête), cahier SSO, étape 4.
 * Liste unique des tuiles : l'entrée FleetMan (FLEETMAN_LAUNCHER_ENTRY) a le même format,
 * prête pour les PR sur les lanceurs des autres applications (docs/app-launcher-pr.md).
 */

export type LauncherIcon = "inventory" | "factory" | "erp" | "account" | "fleet";

export type LauncherApp = {
  id: string;
  name: string;
  /** Texte français (clé de traduction). */
  description: string;
  /** Adresse de PRODUCTION ; la version dev est déduite (<app>-dev) au clic. */
  url: string;
  /** true : la tuile passe par la route de départ SSO de l'application cible. */
  sso: boolean;
  icon: LauncherIcon;
  /** Service d'accès Yowyob requis (information, le noyau décide). */
  accessService?: string | null;
};

export const LAUNCHER_APPS: LauncherApp[] = [
  { id: "stockman", name: "Stockman", description: "Stocks et inventaire", url: "https://stockman.yowyob.com", sso: true, icon: "inventory", accessService: "INVENTORY" },
  { id: "fabric", name: "Fabric", description: "Production et fabrication", url: "https://fabric.yowyob.com", sso: true, icon: "factory", accessService: "MANUFACTURING" },
  { id: "ksm", name: "KSM", description: "Gestion d'entreprise", url: "https://ksm.yowyob.com", sso: true, icon: "erp", accessService: null },
  { id: "account", name: "Compte", description: "Mon compte Yowyob", url: "https://auth.yowyob.com", sso: false, icon: "account", accessService: null },
];

/** Entrée de FleetMan, à recopier dans les lanceurs des autres applications. */
export const FLEETMAN_LAUNCHER_ENTRY: LauncherApp = {
  id: "fleetman",
  name: "FleetMan",
  description: "Gestion de flotte",
  url: "https://fleetman.yowyob.com",
  sso: true,
  icon: "fleet",
  accessService: null,
};

export const SSO_START_PATH = "/api/auth/sso/start";

/** En dev si l'application tourne en local, sur dev.* ou sur *-dev.*. */
export function isDevHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.startsWith("127.") ||
    hostname.startsWith("dev.") ||
    /-dev\./.test(hostname)
  );
}

/**
 * Adresse d'une tuile. À appeler AU CLIC, avec le contexte lu à ce moment dans la session :
 * calculée au rendu, elle garderait l'entreprise du moment où la grille s'est affichée.
 */
export function launcherHref(
  app: Pick<LauncherApp, "url" | "sso">,
  context: { organizationId?: string | null; agencyId?: string | null },
  currentHostname: string
): string {
  const url = new URL(app.url);
  if (isDevHost(currentHostname) && !/^[^.]+-dev\./.test(url.hostname)) {
    url.hostname = url.hostname.replace(/^([^.]+)\./, "$1-dev."); // fabric -> fabric-dev, auth -> auth-dev
  }
  if (!app.sso) return url.toString();
  url.pathname = SSO_START_PATH;
  if (context.organizationId) url.searchParams.set("organization_id", context.organizationId);
  if (context.agencyId) url.searchParams.set("agency_id", context.agencyId);
  return url.toString();
}
