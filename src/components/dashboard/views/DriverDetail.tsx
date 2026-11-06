"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Building2, CalendarCheck, IdCard, Lock, LockOpen, Mail, MessageSquare, Phone, Route, Truck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataGate } from "../DataGate";
import { InfoList, ProfileAvatar, ProfileHero } from "../ProfileHero";
import { SectionCard } from "../DashboardKit";
import { DocumentDossier } from "../DocumentDossier";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  blockDriverAccount,
  fetchDriver,
  fetchDriverAccount,
  fetchFleets,
  fetchVehicles,
  recordDriverDeparture,
  reinstateDriver,
  updateDriver,
  unblockDriverAccount,
} from "@/lib/api/manager";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { DriverAbsencesCard } from "../DriverAbsencesCard";
import { DriverRegularVehicleCard } from "../DriverRegularVehicleCard";
import { DriverShiftsCard } from "../planning/DriverShiftsCard";
import { driverStatusUi } from "@/lib/drivers/status";
import { formatDay } from "@/lib/subscription";
import { localDay } from "@/lib/dates";
import { codeLabel } from "@/lib/labels";
import { driverInitials, driverLabel, fleetNameById } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";

export function DriverDetail({ id }: { id: string }) {
  const { t } = useLang();
  const { data: driver, loading, error, refetch } = useApiQuery(() => fetchDriver(id), [id]);
  const { data: fleets } = useApiQuery(fetchFleets, []);
  const { data: vehicles, refetch: refetchVehicles } = useApiQuery(() => fetchVehicles(), []);
  const { data: account, refetch: refetchAccount } = useApiQuery(() => fetchDriverAccount(id), [id]);
  const [blockOpen, setBlockOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveFleet, setMoveFleet] = useState("");
  const [blockReason, setBlockReason] = useState("");

  const [contractError, setContractError] = useState<string | null>(null);
  const [departureOpen, setDepartureOpen] = useState(false);
  const [departure, setDeparture] = useState({ leftAt: localDay(), reason: "" });
  const [contractBusy, setContractBusy] = useState(false);
  const name = driver ? driverLabel(driver) : "";
  const statusUi = driverStatusUi(driver?.status);
  const left = driver?.status === "LEFT";


  async function runContract(action: () => Promise<unknown>) {
    setContractBusy(true);
    setContractError(null);
    try {
      await action();
      setDepartureOpen(false);
      setBlockOpen(false);
      setMoveOpen(false);
      refetch();
      refetchVehicles();
      refetchAccount();
    } catch (err) {
      setContractError(err instanceof Error ? err.message : t("Opération impossible."));
      setDepartureOpen(false);
      setBlockOpen(false);
      setMoveOpen(false);
    } finally {
      setContractBusy(false);
    }
  }

  const blocked = account?.blocked === true;

  return (
    <div className="space-y-6">
      <DataGate loading={loading} error={error}>
        {driver && (
          <>
            <ProfileHero
              backHref="/dashboard/manager/drivers"
              backLabel={t("Retour aux conducteurs")}
              media={<ProfileAvatar photoUrl={driver.photoUrl} initials={driverInitials(driver)} />}
              title={name}
              badges={
                <>
                  <Badge variant={statusUi.variant}>{t(statusUi.label)}</Badge>
                  {blocked && <Badge variant="destructive"><Lock className="mr-1 h-3 w-3" />{t("Compte bloqué")}</Badge>}
                </>
              }
              subtitle={
                <>
                  {t("Chauffeur")} · {fleetNameById(fleets ?? [], driver.fleetId)}
                  {driver.currentAbsence && (
                    <>
                      {" · "}
                      {codeLabel(driver.currentAbsence.type)}
                      {driver.currentAbsence.endDate ? ` ${t("jusqu'au")} ${formatDay(driver.currentAbsence.endDate)}` : ` (${t("sans date de fin")})`}
                    </>
                  )}
                  {left && ` · ${t("A quitté l'entreprise le")} ${formatDay(driver.leftAt)}${driver.leftReason ? ` (${driver.leftReason})` : ""}`}
                </>
              }
              meta={[
                { icon: Mail, text: driver.email ?? "-" },
                { icon: Phone, text: driver.phone ?? "-" },
                { icon: IdCard, text: driver.licenceNumber, mono: true },
              ]}
              actions={
                <>
                  {!left && (
                    <Button asChild size="sm">
                      <Link href={`/dashboard/manager/messages?driver=${encodeURIComponent(id)}`}>
                        <MessageSquare className="h-4 w-4" /> {t("Envoyer un message")}
                      </Link>
                    </Button>
                  )}
                  {!left && account && (blocked ? (
                    <Button variant="secondary" size="sm" disabled={contractBusy} onClick={() => void runContract(() => unblockDriverAccount(id))}>
                      <LockOpen className="h-4 w-4" /> {t("Débloquer le compte")}
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => { setBlockReason(""); setBlockOpen(true); }}>
                      <Lock className="h-4 w-4" /> {t("Bloquer le compte")}
                    </Button>
                  ))}
                  {!left && (fleets ?? []).length > 1 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setMoveFleet((fleets ?? []).find((f) => f.id !== driver.fleetId)?.id ?? ""); setMoveOpen(true); }}
                    >
                      <ArrowRightLeft className="h-4 w-4" /> {t("Changer de flotte")}
                    </Button>
                  )}
                  {left ? (
                    <Button variant="outline" size="sm" disabled={contractBusy} onClick={() => void runContract(() => reinstateDriver(id))}>
                      {t("Réintégrer")}
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDepartureOpen(true)}>
                      {t("Enregistrer un départ")}
                    </Button>
                  )}
                </>
              }
              notice={
                contractError || blocked ? (
                  <div className="space-y-2">
                    {blocked && (
                      <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                        {t("Compte bloqué")}
                        {account?.blockedAt ? ` ${t("le")} ${formatDay(account.blockedAt.slice(0, 10))}` : ""}
                        {account?.blockedByName ? ` ${t("par")} ${account.blockedByName}` : ""}
                        {account?.reason ? ` : ${account.reason}` : ""}.{" "}
                        {t("Le chauffeur ne peut plus se connecter ni être engagé ; son historique est conservé.")}
                      </p>
                    )}
                    {contractError && (
                      <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{contractError}</p>
                    )}
                  </div>
                ) : undefined
              }
              stats={[
                { icon: Truck, label: t("Véhicule attitré"), value: driver.assignedVehicleLabel ?? t("Aucun") },
                { icon: Route, label: t("Trajet en cours"), value: driver.onActiveTrip ? t("Oui") : t("Non") },
                { icon: Building2, label: t("Flotte"), value: fleetNameById(fleets ?? [], driver.fleetId) },
                { icon: CalendarCheck, label: t("Embauché le"), value: driver.hireDate ? formatDay(driver.hireDate) : "-" },
              ]}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="min-w-0 space-y-6 lg:col-span-2">
                <DriverRegularVehicleCard
                  driver={driver}
                  vehicles={vehicles ?? []}
                  disabled={left}
                  onChanged={() => {
                    refetch();
                    refetchVehicles();
                  }}
                />
                <DriverShiftsCard driverId={id} vehicles={vehicles ?? []} />
                <DriverAbsencesCard driverId={id} disabled={left} onChanged={refetch} />
                <DocumentDossier kind="driver" targetId={id} canSubmit={!left} canReview={!left} />
              </div>

              <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
                <SectionCard
                  title={t("Informations")}
                  description={t("Renseignées par le chauffeur, seul à pouvoir les modifier.")}
                  icon={UserRound}
                >
                  <InfoList
                    items={[
                      { icon: UserRound, label: t("Nom complet"), value: name },
                      { icon: Mail, label: t("Email"), value: driver.email ?? "-" },
                      { icon: Phone, label: t("Téléphone"), value: driver.phone ?? "-" },
                      { icon: IdCard, label: t("N° permis"), value: driver.licenceNumber, mono: true },
                      { icon: Building2, label: t("Flotte"), value: fleetNameById(fleets ?? [], driver.fleetId) },
                      { icon: CalendarCheck, label: t("Embauché le"), value: driver.hireDate ? formatDay(driver.hireDate) : "-" },
                    ]}
                  />
                </SectionCard>
              </aside>
            </div>
          </>
        )}
      </DataGate>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Changer de flotte")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le chauffeur rejoint la flotte choisie et reçoit ensuite ses trajets et ses postes. Son véhicule attitré de la flotte actuelle lui est retiré. Ses trajets et postes non terminés doivent d'abord être terminés, annulés ou réaffectés.")}
          </p>
          <div className="space-y-2">
            <Label>{t("Nouvelle flotte")}</Label>
            <select className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={moveFleet} onChange={(e) => setMoveFleet(e.target.value)}>
              {(fleets ?? []).filter((f) => f.id !== driver?.fleetId).map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setMoveOpen(false)}>{t("Annuler")}</Button>
            <Button disabled={contractBusy || !moveFleet} onClick={() => void runContract(() => updateDriver(id, { fleetId: moveFleet }))}>
              <ArrowRightLeft className="h-4 w-4" /> {t("Confirmer le changement")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Bloquer le compte")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le chauffeur ne pourra plus se connecter (ses sessions ouvertes sont coupées) ni être engagé sur un trajet ou un poste. Son compte n'est pas supprimé : vous pourrez le débloquer à tout moment.")}
          </p>
          <div className="space-y-2">
            <Label>{t("Motif du blocage")}</Label>
            <Textarea value={blockReason} maxLength={500} placeholder={t("Ex. comportement à risque, enquête en cours")} onChange={(e) => setBlockReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setBlockOpen(false)}>{t("Annuler")}</Button>
            <Button
              variant="destructive"
              disabled={contractBusy || !blockReason.trim()}
              onClick={() => void runContract(() => blockDriverAccount(id, blockReason.trim()))}
            >
              {t("Bloquer le compte")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={departureOpen} onOpenChange={setDepartureOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("Départ de l'entreprise")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le chauffeur sort des effectifs : il n'est plus engageable, son véhicule attitré est libéré et sa place dans votre abonnement est rendue. Son historique reste consultable et il peut être réintégré.")}
          </p>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>{t("Date de départ")}</Label>
              <Input type="date" max={localDay()} value={departure.leftAt} onChange={(e) => setDeparture((d) => ({ ...d, leftAt: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>{t("Motif (facultatif)")}</Label>
              <Textarea value={departure.reason} placeholder={t("Ex. démission, fin de contrat, licenciement")} onChange={(e) => setDeparture((d) => ({ ...d, reason: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDepartureOpen(false)}>{t("Annuler")}</Button>
            <Button
              variant="destructive"
              disabled={contractBusy || !departure.leftAt}
              onClick={() => void runContract(() => recordDriverDeparture(id, { leftAt: departure.leftAt, reason: departure.reason.trim() || null }))}
            >
              {t("Confirmer le départ")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
