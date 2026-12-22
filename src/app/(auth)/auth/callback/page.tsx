import { SsoCallback } from "@/components/fleetman/auth/SsoCallback";

export const metadata = {
  title: "Connexion | FleetMan",
  // Le code de connexion ne doit jamais partir vers un site tiers.
  referrer: "no-referrer" as const,
};

export default function SsoCallbackPage() {
  return <SsoCallback />;
}
