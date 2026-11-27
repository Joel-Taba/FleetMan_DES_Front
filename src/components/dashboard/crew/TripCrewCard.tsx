"use client";

import { useState } from "react";
import { Phone, Plus, UserMinus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SectionCard } from "../DashboardKit";
import { useApiQuery } from "@/hooks/use-api-query";
import { useLang } from "@/lib/i18n";
import { addTripCrewMember, fetchCrewCandidatesForTrip, fetchTripCrew, removeTripCrewMember } from "@/lib/api/trip-crew";
import { canEditCrew, crewJoinError, crewRoleLabel, isActiveMember, MAX_CREW, removalRule, type TripCrewMember } from "@/lib/trips/crew";
import type { ApiTrip } from "@/lib/api/types/manager";
import { stopTime } from "@/lib/trips/stops";
import { CrewMemberForm, type CrewFormValue } from "./CrewMemberForm";

/** Carte « Équipage » de la fiche du trajet : chauffeur principal + second chauffeur et assistants. */
export function TripCrewCard({ trip, driverName }: { trip: ApiTrip; driverName: string }) {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(() => fetchTripCrew(trip.id, true).catch(() => [] as TripCrewMember[]), [trip.id, trip.status]);
  const editable = canEditCrew(trip.status);
  const { data: candidates, refetch: refetchCandidates } = useApiQuery(
    () => (editable ? fetchCrewCandidatesForTrip(trip.id).catch(() => []) : Promise.resolve([])),
    [trip.id, editable]
  );
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TripCrewMember | null>(null);
  const [reason, setReason] = useState("");

  const all = data ?? [];
  const active = all.filter(isActiveMember);
  const removed = all.filter((m) => !isActiveMember(m));
  const rule = removalRule(trip.status);

  async function add(value: CrewFormValue) {
    const refusal = crewJoinError(active, value.role, value.driverId, trip.driverId);
    if (refusal) {
      setError(t(refusal));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addTripCrewMember(trip.id, value.driverId
        ? { role: value.role, driverId: value.driverId }
        : { role: "ASSISTANT", fullName: value.fullName, phone: value.phone ?? "" });
      setAdding(false);
      await refetch();
      await refetchCandidates();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    if (rule === "reason" && !reason.trim()) {
      setError(t("Le motif est obligatoire pour retirer un équipier d'un trajet en cours."));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await removeTripCrewMember(trip.id, removing.id, reason);
      setRemoving(null);
      setReason("");
      await refetch();
      await refetchCandidates();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard
      title={t("Équipage")}
      description={t("Le chauffeur principal reste responsable du trajet ; les équipiers chauffeurs sont prévenus de chaque changement.")}
      icon={Users}
      action={
        editable && active.length < MAX_CREW && !adding ? (
          <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => { setAdding(true); setError(null); }}>
            <Plus className="h-4 w-4" />
            {t("Ajouter un équipier")}
          </Button>
        ) : undefined
      }
    >
      <ul className="divide-y divide-border/60 text-sm">
        <li className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0 truncate font-medium">{driverName}</span>
          <Badge>{t("Chauffeur principal")}</Badge>
        </li>
        {active.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium">{m.fullName}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {m.driverId ? t("Chauffeur de la flotte") : t("Personne externe")}
                {m.phone ? (<><Phone className="ml-1 h-3 w-3" />{m.phone}</>) : null}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <Badge variant={m.role === "CO_DRIVER" ? "success" : "muted"}>{t(crewRoleLabel(m.role))}</Badge>
              {rule !== "closed" && (
                <Button size="sm" variant="ghost" className="h-8 gap-1 text-destructive" onClick={() => { setRemoving(m); setReason(""); setError(null); }}>
                  <UserMinus className="h-4 w-4" />
                  <span className="sr-only sm:not-sr-only">{t("Retirer")}</span>
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {active.length === 0 && <p className="mt-1 text-xs text-muted-foreground">{t("Aucun équipier : le chauffeur principal part seul.")}</p>}

      {adding && (
        <div className="mt-3 rounded-xl border p-3">
          <CrewMemberForm
            candidates={candidates ?? []}
            hasCoDriver={active.some((m) => m.role === "CO_DRIVER")}
            busy={saving}
            onCancel={() => setAdding(false)}
            onSubmit={(v) => void add(v)}
          />
        </div>
      )}

      {removed.length > 0 && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">{t("Équipiers retirés")} ({removed.length})</summary>
          <ul className="mt-1 space-y-1">
            {removed.map((m) => (
              <li key={m.id}>
                {m.fullName} · {t(crewRoleLabel(m.role))} · {t("retiré le")} {stopTime(m.removedAt ?? null)}
                {m.removalReason ? ` · ${m.removalReason}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}

      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Retirer un équipier")}</DialogTitle>
            <DialogDescription>
              {removing?.fullName} · {t(crewRoleLabel(removing?.role ?? ""))}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{rule === "reason" ? `${t("Motif")} *` : t("Motif (facultatif)")}</Label>
            <Textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>{t("Annuler")}</Button>
            <Button variant="destructive" disabled={saving} onClick={() => void confirmRemove()}>{t("Retirer")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}
