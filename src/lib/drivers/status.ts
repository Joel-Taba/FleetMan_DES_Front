// Statut du jour d'un chauffeur (même règle que le backend, DriverAbsence.effectiveStatus) :
// LEFT (a quitté l'entreprise), SUSPENDED ou ON_LEAVE pendant une absence datée, sinon ACTIVE.

import type { ApiDriver } from "@/lib/api/types/manager";

export const DRIVER_STATUS_UI: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "outline" }> = {
  ACTIVE: { label: "Actif", variant: "success" },
  ON_LEAVE: { label: "En congé", variant: "warning" },
  SUSPENDED: { label: "Suspendu", variant: "destructive" },
  LEFT: { label: "Parti", variant: "outline" },
};

export function driverStatusUi(status: string | null | undefined) {
  return DRIVER_STATUS_UI[status ?? ""] ?? DRIVER_STATUS_UI.ACTIVE;
}

/** Le chauffeur fait-il partie des effectifs (pas parti) ? */
export function isDriverEmployed(driver: Pick<ApiDriver, "status" | "contractStatus">): boolean {
  return (driver.contractStatus ?? driver.status) !== "LEFT" && driver.status !== "LEFT";
}

type AbsenceLike = { startDate: string; endDate: string | null; cancelledAt?: string | null; type: string };

/** Absence couvrant au moins un jour de [from, to] (AAAA-MM-JJ), annulées ignorées. */
export function overlappingAbsence<T extends AbsenceLike>(absences: readonly T[], from: string, to: string = from): T | null {
  return (
    absences.find(
      (a) => !a.cancelledAt && a.startDate.slice(0, 10) <= to && (!a.endDate || a.endDate.slice(0, 10) >= from)
    ) ?? null
  );
}
