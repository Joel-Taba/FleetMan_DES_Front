"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRightLeft, Mail, Phone, Truck, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataGate } from "../DataGate";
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/dashboard/admin/managers"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> {t("Retour aux gestionnaires")}
      </Link>

      <DataGate loading={loading} error={error}>
        {manager && (
          <>
            <Card>
              <CardContent className="flex flex-col items-center gap-4 pt-6 sm:flex-row sm:items-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary">
                  {managerInitials(manager)}
                </div>
                <div className="text-center sm:text-left">
                  <h2 className="font-display text-xl font-bold">{managerFullName(manager)}</h2>
                  <p className="text-muted-foreground">{manager.companyName ?? "—"}</p>
                  <Badge className="mt-2" variant={active ? "success" : "muted"}>
                    {active ? t("Actif") : t("Suspendu ou clôturé")}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("Informations personnelles")}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <InfoRow icon={Mail} label={t("Email")} value={manager.email} />
                <InfoRow icon={Phone} label={t("Téléphone")} value={manager.phone ?? "—"} />
                <InfoRow icon={Users} label={t("Dernière connexion")} value={formatLastLogin(manager.lastLoginAt)} />
                <InfoRow icon={Users} label={t("Identifiant")} value={manager.username} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("Rôles & service")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm">
                  <span className="text-muted-foreground">{t("Service :")} </span>
                  {codeLabel(manager.service ?? "FLEET_MANAGEMENT")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(manager.roles ?? []).map((r) => (
                    <Badge key={r} variant="outline">{codeLabel(r)}</Badge>
                  ))}
                  {(manager.roles ?? []).length === 0 && (
                    <span className="text-sm text-muted-foreground">—</span>
                  )}
                </div>
              </CardContent>
            </Card>

            <DocumentDossier kind="manager" targetId={id} canSubmit canReview />

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-muted-foreground" />
                  {t("Flottes assignées")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {unassignError && (
                  <p className="mb-3 text-sm text-destructive">{unassignError}</p>
                )}
                {fleetsLoading ? (
                  <p className="text-sm text-muted-foreground">{t("Chargement…")}</p>
                ) : (fleets ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("Aucune flotte assignée pour le moment.")}
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {(fleets ?? []).map((fleet) => (
                      <li
                        key={fleet.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Truck className="h-4 w-4" />
                          </div>
                          <span className="font-medium">{fleet.name}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground">
                            {fleet.vehicleCount ?? 0} {t("véhicule(s)")}
                          </span>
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
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </DataGate>

      <Dialog open={unassignTarget != null} onOpenChange={(open) => !open && setUnassignTarget(null)}>
        <DialogContent className="max-w-md">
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
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setUnassignTarget(null)}>{t("Annuler")}</Button>
            <Button disabled={!transferTo || unassigning} onClick={() => void handleUnassign()}>
              {unassigning ? t("Transfert…") : t("Transférer")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Mail;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium">{value}</p>
      </div>
    </div>
  );
}
