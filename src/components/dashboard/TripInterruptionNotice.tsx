"use client";

import Link from "next/link";
import { AlertTriangle, PlayCircle } from "lucide-react";
import type { ApiTrip } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { stopTime } from "@/lib/trips/stops";
import { cn } from "@/lib/utils";

/**
 * Interruption d'un trajet par un incident (véhicule immobilisé) puis reprise : état, horodatage
 * et lien vers le dossier d'incident, côté gestionnaire (`manager`) ou chauffeur (`driver`, verre).
 */
export function TripInterruptionNotice({
  trip,
  role,
  className,
}: {
  trip: Pick<ApiTrip, "interruptedAt" | "resumedAt" | "interruptionIncidentId">;
  role: "manager" | "driver";
  className?: string;
}) {
  const { t } = useLang();
  if (!trip.interruptedAt) return null;
  const ongoing = !trip.resumedAt;
  const href = trip.interruptionIncidentId
    ? role === "manager"
      ? `/dashboard/manager/operations/incidents/${trip.interruptionIncidentId}`
      : `/dashboard/driver/incidents/${trip.interruptionIncidentId}`
    : null;
  const Icon = ongoing ? AlertTriangle : PlayCircle;
  const glass = role === "driver";

  return (
    <div
      role={ongoing ? "alert" : undefined}
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 text-sm",
        ongoing
          ? glass
            ? "border-[#F87171]/50 bg-[#F87171]/10 text-[#F5F9FC]"
            : "border-destructive/40 bg-destructive/5"
          : glass
            ? "border-white/15 bg-white/[0.06] text-white/85"
            : "border-border/60 bg-muted/30",
        className
      )}
    >
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", ongoing ? (glass ? "text-[#F87171]" : "text-destructive") : glass ? "text-[#34D399]" : "text-success")} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {ongoing ? t("Mission interrompue : le véhicule est immobilisé par un incident.") : t("Mission reprise après un incident")}
        </p>
        <p className={cn("mt-0.5 text-xs", glass ? "text-white/60" : "text-muted-foreground")}>
          {t("Interrompue le")} {stopTime(trip.interruptedAt)}
          {trip.resumedAt ? ` · ${t("reprise le")} ${stopTime(trip.resumedAt)}` : ""}
        </p>
      </div>
      {href ? (
        <Link href={href} className={cn("shrink-0 text-xs font-semibold hover:underline", glass ? "text-[#8CCBF5]" : "text-primary")}>
          {t("Voir le dossier")}
        </Link>
      ) : null}
    </div>
  );
}
