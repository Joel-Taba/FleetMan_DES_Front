import { tr } from "@/lib/i18n-messages";
export type DriverCreateInput = {
  fleetId: string;
  firstName: string;
  lastName: string;
  licenceNumber: string;
  email?: string;
  phone: string;
  hireDate?: string;
};

export type DriverValidationResult =
  | { ok: true }
  | { ok: false; message: string };

const LICENCE_PATTERN = /^[A-Z0-9][A-Z0-9\s-]{3,19}$/;

export function validateDriverCreate(input: DriverCreateInput): DriverValidationResult {
  if (!input.fleetId?.trim()) {
    return { ok: false, message: tr("La flotte est obligatoire.") };
  }
  if (!input.firstName?.trim()) {
    return { ok: false, message: tr("Le prénom est obligatoire.") };
  }
  if (!input.lastName?.trim()) {
    return { ok: false, message: tr("Le nom est obligatoire.") };
  }
  const licence = input.licenceNumber?.trim().toUpperCase() ?? "";
  if (!licence) {
    return { ok: false, message: tr("Le numéro de permis est obligatoire.") };
  }
  if (!LICENCE_PATTERN.test(licence)) {
    return { ok: false, message: tr("Format de permis invalide.") };
  }
  // Même règle que le backend (DRV_017) : un chauffeur doit pouvoir être joint en mission.
  if (!input.phone?.trim() || input.phone.replace(/\D/g, "").length < 8) {
    return { ok: false, message: tr("Le téléphone du chauffeur est obligatoire : c'est le moyen de le joindre pendant une mission.") };
  }
  if (input.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return { ok: false, message: tr("Adresse e-mail invalide.") };
  }
  return { ok: true };
}
