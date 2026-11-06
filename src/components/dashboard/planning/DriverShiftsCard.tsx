"use client";

import Link from "next/link";
import { CalendarClock, CheckCheck, Clock, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchDriverShifts } from "@/lib/api/manager";
import type { ApiVehicle, AssignmentResponse } from "@/lib/api/types/manager";
import { formatDateTime, vehiclePlateById } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import { LicensePlate } from "../LicensePlate";

/**
 * Fiche chauffeur (gestionnaire) : ses prochains postes avec l'accusé de réception, tel que le
 * chauffeur les voit dans « Mes affectations », et ses dernières absences au poste.
 */
export function DriverShiftsCard({ driverId, vehicles }: { driverId: string; vehicles: ApiVehicle[] }) {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(() => fetchDriverShifts(driverId), [driverId]);
  useRefetchOnFocus(refetch);
  const now = Date.now();
  const shifts = data ?? [];
  const upcoming = shifts
    .filter((s) => (s.status === "PENDING" || s.status === "IN_PROGRESS") && new Date(s.endDatetime).getTime() >= now)
    .sort((a, b) => a.startDatetime.localeCompare(b.startDatetime))
    .slice(0, 6);
  const noShows = shifts
    .filter((s) => s.status === "NO_SHOW")
    .sort((a, b) => b.startDatetime.localeCompare(a.startDatetime))
    .slice(0, 3);
  const unread = upcoming.filter((s) => !s.acknowledgedAt).length;

  const row = (s: AssignmentResponse) => (
    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <div className="min-w-0">
        <p className="font-medium">
          {formatDateTime(s.startDatetime)} → {formatDateTime(s.endDatetime)}
        </p>
        {s.changeReason && s.status !== "NO_SHOW" ? (
          <p className="max-w-md truncate text-xs text-muted-foreground" title={s.changeReason}>
            {t("Modifié")}{s.changedAt ? ` ${formatDateTime(s.changedAt)}` : ""} : {s.changeReason}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <LicensePlate plate={vehiclePlateById(vehicles, s.vehicleId) ?? "-"} />
        {s.status === "NO_SHOW" ? (
          <Badge variant="destructive" className="gap-1"><UserX className="h-3 w-3" /> {codeLabel(s.status)}</Badge>
        ) : s.acknowledgedAt ? (
          <Badge variant="success" className="gap-1" title={`${t("Lu le")} ${formatDateTime(s.acknowledgedAt)}`}>
            <CheckCheck className="h-3 w-3" /> {t("Lu")}
          </Badge>
        ) : (
          <Badge variant="warning" className="gap-1" title={t("Le chauffeur n'a pas encore accusé réception")}>
            <Clock className="h-3 w-3" /> {t("Non lu")}
          </Badge>
        )}
      </div>
    </li>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">{t("Prochains postes")}</CardTitle>
        </div>
        {upcoming.length > 0 && (
          <Badge variant={unread > 0 ? "warning" : "success"}>
            {upcoming.length - unread}/{upcoming.length} {t("lus")}
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Aucun poste à venir.")}</p>
        ) : (
          <ul className="divide-y">{upcoming.map(row)}</ul>
        )}
        {noShows.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Absences au poste")}</p>
            <ul className="divide-y">{noShows.map(row)}</ul>
          </div>
        )}
        <Link href="/dashboard/manager/assignments" className="mt-3 inline-block text-xs text-primary hover:underline">
          {t("Voir toutes les affectations")}
        </Link>
      </CardContent>
    </Card>
  );
}
