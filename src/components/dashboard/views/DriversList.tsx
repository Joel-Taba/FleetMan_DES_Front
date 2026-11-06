"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Eye, Lock, LockOpen } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { blockDriverAccount, unblockDriverAccount } from "@/lib/api/manager";
import type { ApiDriver } from "@/lib/api/types/manager";
import {
  useManagerDrivers,
  useManagerFleets,
  useManagerVehicles,
} from "@/lib/offline/hooks/useManagerResources";
import { DriverSyncBadge } from "@/components/offline/EntitySyncBadges";
import { driverFullName, driverInitials, driverLabel, fleetNameById, vehiclePlateById } from "@/lib/api/mappers/manager";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { driverStatusUi, DRIVER_STATUS_UI } from "@/lib/drivers/status";
import { formatDay } from "@/lib/subscription";
import { shiftDay } from "@/lib/dates";
import { useFleetScope } from "@/lib/fleets/scope";
import { FleetScopeNotice } from "../FleetScopeSwitcher";

export function DriversList() {
  const { t } = useLang();
  const [view, setView] = useState<"table" | "grid">("table");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const { data: drivers, loading, error, refetch } = useManagerDrivers();
  const { fleetId: scopeFleet } = useFleetScope();
  const [blocking, setBlocking] = useState<ApiDriver | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      setBlocking(null);
      refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    } finally {
      setBusy(false);
    }
  }
  const { data: fleets } = useManagerFleets();
  const { data: vehicles } = useManagerVehicles();
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (drivers ?? []).filter((d) => {
      const name = (driverFullName(d) ?? "").toLowerCase();
      return (
        (!scopeFleet || d.fleetId === scopeFleet) &&
        (name.includes(q) || d.licenceNumber.toLowerCase().includes(q) || (d.email ?? "").toLowerCase().includes(q)) &&
        // Les chauffeurs partis restent consultables (historique) mais sont masqués par défaut.
        (status === "all" ? d.status !== "LEFT" : d.status === status)
      );
    });
  }, [drivers, search, status, scopeFleet]);

  return (
    <div>
      <PageHeader
        title={t("Conducteurs")}
        description={`${t("Annuaire de vos chauffeurs et assignations.")} ${t("Les nouveaux chauffeurs s'inscrivent depuis l'application mobile : leurs demandes arrivent dans « Inscriptions ».")}`}
      >
        <div className="flex gap-2">
          <Tooltip label={t("Vue tableau")}><Button variant={view === "table" ? "default" : "secondary"} size="icon" onClick={() => setView("table")} aria-label={t("Vue tableau")}><List className="h-4 w-4" /></Button></Tooltip>
          <Tooltip label={t("Vue grille")}><Button variant={view === "grid" ? "default" : "secondary"} size="icon" onClick={() => setView("grid")} aria-label={t("Vue grille")}><LayoutGrid className="h-4 w-4" /></Button></Tooltip>
        </div>
      </PageHeader>
      <FleetScopeNotice />

      {actionError && !blocking && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{actionError}</p>
      )}

      <div className="mb-6 flex flex-wrap gap-3">
        <Input placeholder={t("Rechercher...")} className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="h-11 rounded-lg border px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{t("Tous statuts (hors partis)")}</option>
          {Object.entries(DRIVER_STATUS_UI).map(([value, ui]) => (
            <option key={value} value={value}>{t(ui.label)}</option>
          ))}
        </select>
      </div>

      <DataGate loading={loading} error={error} empty={filtered.length === 0}>
        {view === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((d) => {
              const plate = vehiclePlateById(vehicles ?? [], d.assignedVehicleId);
              return (
                <div key={d.userId} className="rounded-xl border bg-card p-5 shadow-card transition hover:border-primary/30">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">{driverInitials(d)}</div>
                    <div><p className="font-semibold">{driverFullName(d) ?? driverLabel(d)}<DriverSyncBadge entityId={d.userId} /></p><p className="text-xs text-muted-foreground">{d.email ?? ""}</p></div>
                  </div>
                  {plate && <div className="mt-3"><LicensePlate plate={plate} /></div>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge variant={driverStatusUi(d.status).variant}>{t(driverStatusUi(d.status).label)}</Badge>
                    <Badge variant={d.onActiveTrip ? "default" : "outline"}>
                      {d.onActiveTrip ? t("En trajet") : t("Disponible")}
                    </Badge>
                    {d.isActive === false && <Badge variant="destructive">{t("Compte bloqué")}</Badge>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="border-b bg-muted/50 text-left [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
                <tr>
                  <th>{t("Profil")}</th>
                  <th>{t("Contact")}</th>
                  <th>{t("Statut")}</th>
                  <th>{t("Disponibilité")}</th>
                  <th>{t("Véhicule")}</th>
                  <th>{t("Flotte")}</th>
                  <th className="text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d, i) => {
                  const plate = vehiclePlateById(vehicles ?? [], d.assignedVehicleId);
                  return (
                    <tr key={d.userId} className={cn(i % 2 && "bg-muted/20")}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{driverInitials(d)}</div>
                          <div><p className="font-semibold">{driverFullName(d) ?? driverLabel(d)}<DriverSyncBadge entityId={d.userId} /></p><p className="text-xs text-muted-foreground">{d.email ?? ""}</p></div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{d.phone ?? d.email ?? "-"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={driverStatusUi(d.status).variant}>{t(driverStatusUi(d.status).label)}</Badge>
                        {d.isActive === false && (
                          <Badge variant="destructive" className="ml-1"><Lock className="mr-1 h-3 w-3" />{t("Compte bloqué")}</Badge>
                        )}
                        {d.currentAbsence?.endDate && (
                          <p className="mt-1 text-xs text-muted-foreground">{t("Retour le")} {formatDay(shiftDay(d.currentAbsence.endDate, 1))}</p>
                        )}
                        {!d.currentAbsence && d.nextAbsence && (
                          <p className="mt-1 text-xs text-muted-foreground">{t("Absent à partir du")} {formatDay(d.nextAbsence.startDate)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {d.status === "ACTIVE" || d.onActiveTrip ? (
                          <Badge variant={d.onActiveTrip ? "default" : "outline"}>
                            {d.onActiveTrip ? t("En trajet") : t("Disponible")}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">{t("Non engageable")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">{plate ? <LicensePlate plate={plate} /> : "-"}</td>
                      <td className="px-4 py-3">{fleetNameById(fleets ?? [], d.fleetId)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {d.status !== "LEFT" && (d.isActive === false ? (
                            <Tooltip label={t("Débloquer le compte")}>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void run(() => unblockDriverAccount(d.userId))}
                                className="rounded-full p-2 text-destructive hover:bg-muted"
                                aria-label={t("Débloquer le compte")}
                              >
                                <LockOpen className="h-4 w-4" />
                              </button>
                            </Tooltip>
                          ) : (
                            <Tooltip label={t("Bloquer le compte")}>
                              <button
                                type="button"
                                onClick={() => { setBlockReason(""); setActionError(null); setBlocking(d); }}
                                className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive"
                                aria-label={t("Bloquer le compte")}
                              >
                                <Lock className="h-4 w-4" />
                              </button>
                            </Tooltip>
                          ))}
                          <Tooltip label={t("Voir le profil")}>
                            <Link
                              href={`/dashboard/manager/drivers/${d.userId}`}
                              className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-primary"
                              aria-label={t("Voir le profil")}
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Tooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </DataGate>
      <Dialog open={!!blocking} onOpenChange={(o) => !o && setBlocking(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Bloquer le compte")}{blocking ? ` : ${driverFullName(blocking) ?? driverLabel(blocking)}` : ""}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("Le chauffeur ne pourra plus se connecter (ses sessions ouvertes sont coupées) ni être engagé sur un trajet ou un poste. Son compte n'est pas supprimé : vous pourrez le débloquer à tout moment.")}
          </p>
          <div className="space-y-2">
            <Label>{t("Motif du blocage")}</Label>
            <Textarea value={blockReason} maxLength={500} placeholder={t("Ex. comportement à risque, enquête en cours")} onChange={(e) => setBlockReason(e.target.value)} />
          </div>
          {actionError && <p className="text-sm text-destructive">{actionError}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setBlocking(null)}>{t("Annuler")}</Button>
            <Button
              variant="destructive"
              disabled={busy || !blockReason.trim()}
              onClick={() => blocking && void run(() => blockDriverAccount(blocking.userId, blockReason.trim()))}
            >
              {t("Bloquer le compte")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
