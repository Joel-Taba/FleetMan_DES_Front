import { NextResponse, type NextRequest } from "next/server";

/**
 * GET /api/auth/sso/start[?prompt=login|create|select_account][&organization_id=...&agency_id=...]
 *
 * Adresse publique que les lanceurs des autres applications Yowyob appellent sur notre domaine
 * (cahier SSO, étapes 2 et 6). Le départ SSO de FleetMan vit sur le backend (BFF Spring, qui
 * détient le PKCE et la clé d'application) : cette route ne fait que rediriger vers
 * {API}/api/v1/auth/sso/start en recopiant les paramètres connus. Le backend valide les UUID.
 */
const API_BASE = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080").replace(/\/$/, "");
const FORWARDED = ["prompt", "organization_id", "agency_id", "client"] as const;

export function GET(request: NextRequest) {
  const target = new URL(`${API_BASE}/api/v1/auth/sso/start`);
  const query = request.nextUrl.searchParams;
  for (const name of FORWARDED) {
    const value = query.get(name);
    if (value) target.searchParams.set(name, value);
  }
  const response = NextResponse.redirect(target, 302);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
