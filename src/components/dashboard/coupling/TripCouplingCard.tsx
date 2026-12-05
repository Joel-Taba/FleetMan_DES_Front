"use client";

import { useState } from "react";
import { Link2, Unlink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SectionCard } from "../DashboardKit";
import { useApiQuery } from "@/hooks/use-api-query";
import { useLang } from "@/lib/i18n";
import { attachTrailer, detachTrailer, fetchCouplingCandidates, fetchTripCoupling } from "@/lib/api/trip-coupling";
import type { ApiTrip } from "@/lib/api/types/manager";

const SELECT = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

/**
 * Carte « Remorque » de la fiche du trajet : remorque attelée au camion ou au tracteur, atteler ou dételer
 * tant que le trajet est planifié. Rien ne s'affiche pour un véhicule qui ne tracte pas.
 */
export function TripCouplingCard({ trip, onChanged }: { trip: ApiTrip; onChanged?: () => void }) {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(() => fetchTripCoupling(trip.id).catch(() => null), [trip.id, trip.status, trip.vehicleId]);
  const editable = Boolean(data?.editable && data.canTow);
  const { data: candidates, refetch: refetchCandidates } = useApiQuery(
    () => (editable ? fetchCouplingCandidates(trip.id).catch(() => []) : Promise.resolve([])),
    [trip.id, editable, trip.vehicleId, trip.driverId]
  );
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!data || (!data.canTow && !data.trailer)) return null;
  const trailer = data.trailer;
  const list = (candidates ?? []).filter((c) => c.trailer.id !== trailer?.id);
  const picked = list.find((c) => c.trailer.id === choice);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setChoice("");
      await refetch();
      await refetchCandidates();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard title={t("Remorque")} icon={Link2}>
      {trailer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-3">
          <div>
            <p className="font-semibold">{trailer.plate}</p>
            <p className="text-sm text-muted-foreground">{[trailer.brand, trailer.model].filter(Boolean).join(" ") || t("Remorque")}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="success">{t("Attelée")}</Badge>
            {editable ? (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(() => detachTrailer(trip.id))}>
                <Unlink className="h-4 w-4" />
                {t("Dételer")}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("Aucune remorque : le véhicule part seul.")}</p>
      )}

      {editable ? (
        <div className="mt-4 space-y-2">
          <Label>{trailer ? t("Changer de remorque") : t("Atteler une remorque")}</Label>
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Aucune autre remorque dans cette flotte.")}</p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <select className={SELECT} value={choice} onChange={(e) => { setChoice(e.target.value); setError(null); }}>
                <option value="">{t("Choisir une remorque")}</option>
                {list.map((c) => (
                  <option key={c.trailer.id} value={c.trailer.id} disabled={!c.available}>
                    {c.trailer.plate}
                    {c.trailer.brand ? ` · ${c.trailer.brand}` : ""}
                    {c.available ? "" : ` (${t("indisponible")})`}
                  </option>
                ))}
              </select>
              <Button type="button" disabled={busy || !picked?.available} onClick={() => picked && run(() => attachTrailer(trip.id, picked.trailer.id))}>
                {t("Atteler")}
              </Button>
            </div>
          )}
          {list.some((c) => !c.available) ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {list.filter((c) => !c.available).map((c) => (
                <li key={c.trailer.id}>
                  <span className="font-medium">{c.trailer.plate}</span> : {c.blocker}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {t("Le chauffeur et le second chauffeur doivent avoir le permis de la remorque (E, ou B pour une remorque légère). La check-list avant départ inclut alors les points de la remorque.")}
          </p>
        </div>
      ) : null}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </SectionCard>
  );
}
