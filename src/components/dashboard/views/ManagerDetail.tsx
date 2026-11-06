"use client";

import { useRef, useState } from "react";
import { ArrowRightLeft, AtSign, Briefcase, Car, Clock, Mail, Phone, ShieldCheck, Truck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DataGate } from "../DataGate";
import { SectionCard } from "../DashboardKit";
import { InfoList, ProfileAvatar, ProfileHero } from "../ProfileHero";
import { useApiQuery } from "@/hooks/use-api-query";
import { ApiError } from "@/lib/api/mock-wrapper";
import { assignFleetsToManager, fetchFleetManager, fetchFleetManagers, fetchManagerFleets } from "@/lib/api/admin";
import type { FleetResponse } from "@/lib/api/types/manager";
import {
  formatLastLogin,
  managerFullName,
  managerInitials,
  managerIsActive,
} from "@/lib/api/mappers/admin";
import { DocumentDossier } from "../DocumentDossier";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

export function ManagerDetail({ id }: { id: string }) {
  const { t } = useLang();
  const { data: manager, loading, error } = useApiQuery(() => fetchFleetManager(id), [id]);
  const { data: fleets, loading: fleetsLoading, refetch: refetchFleets } = useApiQuery(
    () => fetchManagerFleets(id),
    [id]
  );
  const { data: managers } = useApiQuery(fetchFleetManagers, []);
  // Transfert d'une flotte vers un autre gestionnaire actif de l'entreprise (il n'y a plus de
  // flotte « libérée » sans responsable).
  const [unassignTarget, setUnassignTarget] = useState<FleetResponse | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [unassigning, setUnassigning] = useState(false);
  const [unassignError, setUnassignError] = useState<string | null>(null);
  const transferCandidates = (managers ?? []).filter(
    (m) => m.id !== id && (m.accountStatus ?? (m.isActive === false ? "SUSPENDED" : "ACTIVE")) === "ACTIVE"
  );
  // Garde synchrone anti double-clic : `disabled={loading}` ne prend effet qu'au
  // prochain rendu React, donc un double-clic rapide peut envoyer deux requêtes
  // avant que le bouton ne soit désactivé.
  const unassignInFlightRef = useRef(false);

  const active = manager ? managerIsActive(manager) : false;

  async function handleUnassign() {
    if (!unassignTarget || !transferTo) return;
    if (unassignInFlightRef.current) return;
    unassignInFlightRef.current = true;
    setUnassigning(true);
    setUnassignError(null);
    try {
      await assignFleetsToManager(transferTo, [unassignTarget.id]);
      setUnassignTarget(null);
      setTransferTo("");
      refetchFleets();
    } catch (err) {
      setUnassignError(err instanceof ApiError ? err.message : t("Transfert impossible."));
    } finally {
      unassignInFlightRef.current = false;
      setUnassigning(false);
    }
  }

  const vehicleTotal = (fleets ?? []).reduce((sum, f) => sum + (f.vehicleCount ?? 0), 0);

  return (
    <div className="space-y-6">
      <DataGate loading={loading} error={error}>
        {manager && (
          <>
            <ProfileHero
              backHref="/dashboard/admin/managers"
              backLabel={t("Retour aux gestionnaires")}
              media={<ProfileAvatar initials={managerInitials(manager)} />}
              title={managerFullName(manager)}
              badges={
                <Badge variant={active ? "success" : "muted"}>
                  {active ? t("Actif") : t("Suspendu ou clôturé")}
                </Badge>
              }
              subtitle={`${t("Gestionnaire de flotte")}${manager.companyName ? ` · ${manager.companyName}` : ""}`}
              meta={[
                { icon: Mail, text: manager.email },
                { icon: Phone, text: manager.phone ?? "-" },
                { icon: AtSign, text: manager.username },
              ]}
              stats={[
                { icon: Truck, label: t("Flottes assignées"), value: fleetsLoading ? "…" : (fleets ?? []).length },
                { icon: Car, label: t("Véhicules"), value: fleetsLoading ? "…" : vehicleTotal },
                { icon: Clock, label: t("Dernière connexion"), value: formatLastLogin(manager.lastLoginAt) },
                { icon: Briefcase, label: t("Service"), value: codeLabel(manager.service ?? "FLEET_MANAGEMENT") },
              ]}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="min-w-0 space-y-6 lg:col-span-2">
                <SectionCard title={t("Flottes assignées")} icon={Truck} flush>
                  {unassignError && <p className="mx-5 mb-3 text-sm text-destructive">{unassignError}</p>}
                  {fleetsLoading ? (
                    <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Chargement…")}</p>
                  ) : (fleets ?? []).length === 0 ? (
                    <p className="px-5 pb-4 text-sm text-muted-foreground">{t("Aucune flotte assignée pour le moment.")}</p>
                  ) : (
                    <ul className="divide-y divide-border/60">
                      {(fleets ?? []).map((fleet) => (
                        <li key={fleet.id} className="flex items-center justify-between gap-3 px-5 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                              <Truck className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{fleet.name}</p>
                              <p className="text-xs text-muted-foreground">{fleet.vehicleCount ?? 0} {t("véhicule(s)")}</p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setUnassignError(null);
                              setUnassignTarget(fleet);
                            }}
                          >
                            <ArrowRightLeft className="mr-1 h-3.5 w-3.5" />
                            {t("Transférer")}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </SectionCard>
                <DocumentDossier kind="manager" targetId={id} canSubmit canReview />
              </div>

              <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
                <SectionCard title={t("Informations")} icon={UserRound}>
                  <InfoList
                    items={[
                      { icon: UserRound, label: t("Nom complet"), value: managerFullName(manager) },
                      { icon: Mail, label: t("Email"), value: manager.email },
                      { icon: Phone, label: t("Téléphone"), value: manager.phone ?? "-" },
                      { icon: AtSign, label: t("Identifiant"), value: manager.username },
                      { icon: Clock, label: t("Dernière connexion"), value: formatLastLogin(manager.lastLoginAt) },
                    ]}
                  />
                </SectionCard>
                <SectionCard title={t("Rôles & service")} icon={ShieldCheck}>
                  <p className="text-sm">
                    <span className="text-muted-foreground">{t("Service :")} </span>
                    {codeLabel(manager.service ?? "FLEET_MANAGEMENT")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(manager.roles ?? []).map((r) => (
                      <Badge key={r} variant="outline">{codeLabel(r)}</Badge>
                    ))}
                    {(manager.roles ?? []).length === 0 && <span className="text-sm text-muted-foreground">-</span>}
                  </div>
                </SectionCard>
              </aside>
            </div>
          </>
        )}
      </DataGate>

      <Dialog open={unassignTarget != null} onOpenChange={(open) => !open && setUnassignTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Transférer la flotte")} {unassignTarget ? `« ${unassignTarget.name} »` : ""}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Véhicules, chauffeurs et plannings suivent la flotte ; ses dépenses passées restent à l'ancien gestionnaire. Une flotte avec des trajets ou affectations en cours ou prévus ne peut pas être transférée.")}
          </p>
          <select className="h-11 w-full rounded-lg border px-3 text-sm" value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
            <option value="">{t("Choisir un gestionnaire actif…")}</option>
            {transferCandidates.map((m) => (
              <option key={m.id} value={m.id}>{managerFullName(m)}</option>
            ))}
          </select>
          {unassignError && <p className="text-sm text-destructive">{unassignError}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setUnassignTarget(null)}>{t("Annuler")}</Button>
            <Button disabled={!transferTo || unassigning} onClick={() => void handleUnassign()}>
              {unassigning ? t("Transfert…") : t("Transférer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

