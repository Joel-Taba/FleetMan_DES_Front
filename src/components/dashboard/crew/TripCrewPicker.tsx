"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n";
import { fetchCrewCandidatesForSlot, type CrewSlotQuery } from "@/lib/api/trip-crew";
import { crewJoinError, crewRoleLabel, MAX_CREW, type CrewCandidate, type CrewDraft } from "@/lib/trips/crew";
import { CrewMemberForm } from "./CrewMemberForm";

/**
 * Section « Équipage » du formulaire de planification : chauffeurs libres sur le créneau (le serveur applique
 * les mêmes contrôles qu'à l'enregistrement) et personnes externes. Ajouté au trajet juste après sa création.
 */
export function TripCrewPicker({
  slot,
  vehicleId,
  driverId,
  offline,
  value,
  onChange,
}: {
  slot: CrewSlotQuery;
  vehicleId: string;
  driverId: string;
  offline: boolean;
  value: CrewDraft[];
  onChange: (next: CrewDraft[]) => void;
}) {
  const { t } = useLang();
  const [candidates, setCandidates] = useState<CrewCandidate[]>([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { startDate, startTime, scheduledReturn, fleetId } = slot;

  useEffect(() => {
    if (offline || !vehicleId) {
      setCandidates([]);
      return;
    }
    let alive = true;
    fetchCrewCandidatesForSlot({ startDate, startTime, scheduledReturn, fleetId, vehicleId, driverId: driverId || undefined })
      .then((list) => alive && setCandidates(list ?? []))
      .catch(() => alive && setCandidates([]));
    return () => {
      alive = false;
    };
  }, [offline, startDate, startTime, scheduledReturn, fleetId, vehicleId, driverId]);

  // Le chauffeur principal choisi ne peut pas être aussi équipier.
  useEffect(() => {
    if (driverId && value.some((d) => d.driverId === driverId)) onChange(value.filter((d) => d.driverId !== driverId));
  }, [driverId, value, onChange]);

  if (offline) {
    return (
      <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
        {t("Hors ligne : l'équipage s'ajoute depuis la fiche du trajet une fois la connexion revenue.")}
      </p>
    );
  }

  const chosen = new Set(value.map((d) => d.driverId).filter(Boolean));
  const available = candidates.filter((c) => !chosen.has(c.driverId));

  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" />{t("Équipage (facultatif)")}</Label>
        {!adding && value.length < MAX_CREW && (
          <Button type="button" size="sm" variant="secondary" className="gap-1.5" disabled={!vehicleId} onClick={() => { setAdding(true); setError(null); }}>
            <Plus className="h-4 w-4" />{t("Ajouter un équipier")}
          </Button>
        )}
      </div>
      {!vehicleId && <p className="text-xs text-muted-foreground">{t("Choisissez d'abord le véhicule.")}</p>}
      {value.length > 0 && (
        <ul className="divide-y divide-border/60 text-sm">
          {value.map((d, i) => (
            <li key={`${d.driverId ?? d.fullName}-${i}`} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0 truncate">{d.fullName}{d.driverId ? "" : ` · ${d.phone}`}</span>
              <span className="flex items-center gap-2">
                <Badge variant={d.role === "CO_DRIVER" ? "success" : "muted"}>{t(crewRoleLabel(d.role))}</Badge>
                <Button type="button" size="sm" variant="ghost" className="h-8 text-destructive" aria-label={t("Retirer")}
                  onClick={() => onChange(value.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <CrewMemberForm
          candidates={available}
          hasCoDriver={value.some((d) => d.role === "CO_DRIVER")}
          onCancel={() => setAdding(false)}
          onSubmit={(v) => {
            const refusal = crewJoinError(value.map((d) => ({ role: d.role, driverId: d.driverId, removedAt: null })), v.role, v.driverId, driverId);
            if (refusal) {
              setError(t(refusal));
              return;
            }
            onChange([...value, v.driverId ? { role: v.role, driverId: v.driverId, fullName: v.fullName, phone: v.phone ?? null }
              : { role: "ASSISTANT", driverId: null, fullName: v.fullName, phone: v.phone ?? "" }]);
            setAdding(false);
            setError(null);
          }}
        />
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        {t("Chauffeur + équipiers + passagers ne doivent pas dépasser les places du véhicule.")}
      </p>
    </div>
  );
}
