"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";

/**
 * Fond plein écran des pages publiques de compte : route entre collines au coucher du soleil pour la
 * connexion (et le mot de passe oublié), ville sous ciel bleu pour l'inscription et l'activation d'une entreprise.
 */
export function AuthBackground() {
  const pathname = usePathname() ?? "";
  const signup = pathname.startsWith("/signup") || pathname.startsWith("/onboarding");
  return (
    <>
      <Image
        key={signup ? "signup" : "login"}
        src={signup ? "/assets/landing/signup-city.jpg" : "/assets/landing/login-road-hills.jpg"}
        alt=""
        fill
        priority
        className="object-cover"
        sizes="100vw"
        quality={80}
      />
      <div className="absolute inset-0 bg-gradient-to-br from-fleet-dark/75 via-fleet-dark/45 to-primary/35" />
    </>
  );
}
