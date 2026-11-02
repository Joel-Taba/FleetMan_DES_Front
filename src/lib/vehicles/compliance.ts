// Même règle que le backend (VehicleComplianceRules) : pour circuler, un véhicule doit avoir
// une assurance, une visite technique et une carte grise enregistrées et valides jusqu'à la
// fin du créneau. Sinon trajet, affectation et départ sont refusés.

import { tr } from "../i18n-messages";
import { shiftDay } from "../dates";

export const REQUIRED_VEHICLE_DOCS = ["INSURANCE", "TECHNICAL_CONTROL", "REGISTRATION"] as const;

type DocLike = { docType: string; expiryDate?: string | null; reviewStatus?: string; current?: boolean };

/** Seule une pièce approuvée et en vigueur compte (les données sans revue viennent du mode démo). */
function inForce(d: DocLike) {
  return (d.reviewStatus === undefined || d.reviewStatus === "APPROVED") && d.current !== false;
}

export type ComplianceItem = {
  docType: (typeof REQUIRED_VEHICLE_DOCS)[number];
  /** OK, EXPIRING (moins de 30 jours), EXPIRED ou MISSING. */
  state: "OK" | "EXPIRING" | "EXPIRED" | "MISSING";
  expiryDate: string | null;
};

const LABELS: Record<string, string> = {
  INSURANCE: "assurance",
  TECHNICAL_CONTROL: "visite technique",
  REGISTRATION: "carte grise",
};

/** État de chaque pièce obligatoire au jour `validOn` (AAAA-MM-JJ). */
export function vehicleCompliance(documents: readonly DocLike[], validOn: string): ComplianceItem[] {
  return REQUIRED_VEHICLE_DOCS.map((docType) => {
    const ofType = documents.filter((d) => d.docType === docType && inForce(d));
    if (ofType.length === 0) return { docType, state: "MISSING", expiryDate: null };
    const latest = ofType
      .map((d) => d.expiryDate?.slice(0, 10) ?? "9999-12-31")
      .sort()
      .at(-1)!;
    const expiryDate = latest === "9999-12-31" ? null : latest;
    if (latest < validOn) return { docType, state: "EXPIRED", expiryDate };
    if (latest < shiftDay(validOn, 30)) return { docType, state: "EXPIRING", expiryDate };
    return { docType, state: "OK", expiryDate };
  });
}

/** Message d'erreur si le véhicule n'est pas en règle au `validOn`, sinon null. */
export function vehicleComplianceError(documents: readonly DocLike[], validOn: string): string | null {
  const gaps = vehicleCompliance(documents, validOn).filter((i) => i.state === "MISSING" || i.state === "EXPIRED");
  if (gaps.length === 0) return null;
  const parts = gaps.map((g) =>
    g.state === "MISSING"
      ? `${tr(LABELS[g.docType])} ${tr("absente")}`
      : `${tr(LABELS[g.docType])} ${tr("expirée le")} ${g.expiryDate}`
  );
  return `${tr("Véhicule non conforme")} : ${parts.join(", ")}.`;
}
