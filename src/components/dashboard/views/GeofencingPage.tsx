"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCheck, Circle, Info, Pencil, Pentagon, Plus, Trash2, Undo2 } from "lucide-react";
import { PageHeader } from "../PageHeader";
import { DataGate } from "../DataGate";
import { GeofenceMapView, type GeofenceShape, type GeoPoint } from "../GeofenceMapView";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumericInput } from "@/components/ui/numeric-input";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchFleets } from "@/lib/api/manager";
import {
  createZone,
  deleteZone,
  fetchGeofenceAlerts,
  fetchGeofenceStatus,
  fetchZones,
  markAllGeofenceAlertsRead,
  markGeofenceAlertRead,
  setZoneActive,
  updateZone,
  type GeofenceAlert,
  type GeofenceZone,
  type GeofenceZoneInput,
} from "@/lib/api/geofence";
import { useLang } from "@/lib/i18n";
import { CAMEROON_VIEW } from "@/lib/geocoding";

const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";
const MAX_VERTICES = 100;

type Draft = {
  id: string | null;
  name: string;
  shape: "CIRCLE" | "POLYGON";
  alertOn: "EXIT" | "ENTRY";
  center: GeoPoint | null;
  radius: string;
  vertices: GeoPoint[];
};

function emptyDraft(): Draft {
  return { id: null, name: "", shape: "CIRCLE", alertOn: "EXIT", center: null, radius: "500", vertices: [] };
}

function draftFromZone(z: GeofenceZone): Draft {
  return {
    id: z.id,
    name: z.name,
    shape: z.shape,
    alertOn: z.alertOn,
    center: z.centerLat != null && z.centerLng != null ? [z.centerLat, z.centerLng] : null,
    radius: z.radiusM != null ? String(Math.round(z.radiusM)) : "500",
    vertices: z.vertices ?? [],
  };
}

function round6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

export function GeofencingPage() {
  const { t, lang } = useLang();
  const status = useApiQuery(fetchGeofenceStatus, []);
  const fleets = useApiQuery(fetchFleets, []);
  const [fleetId, setFleetId] = useState("");
  const [tab, setTab] = useState("zones");

  useEffect(() => {
    if (!fleetId && fleets.data && fleets.data.length > 0) setFleetId(fleets.data[0].id);
  }, [fleets.data, fleetId]);

  const zones = useApiQuery(() => (fleetId ? fetchZones(fleetId) : Promise.resolve([] as GeofenceZone[])), [fleetId]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const alerts = useApiQuery(
    () => (fleetId ? fetchGeofenceAlerts({ fleetId, unreadOnly, limit: 100 }) : Promise.resolve([] as GeofenceAlert[])),
    [fleetId, unreadOnly],
  );

  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<GeofenceZone | null>(null);
  const [deleting, setDeleting] = useState(false);

  const zoneList = useMemo(() => zones.data ?? [], [zones.data]);
  const alertList = alerts.data ?? [];
  const unreadCount = alertList.filter((a) => !a.readAt).length;
  const enabled = status.data?.enabled ?? false;

  const shapes: GeofenceShape[] = zoneList
    .filter((z) => z.id !== draft?.id)
    .map((z) => ({
      id: z.id,
      shape: z.shape,
      center: z.centerLat != null && z.centerLng != null ? [z.centerLat, z.centerLng] : null,
      radiusM: z.radiusM,
      vertices: z.vertices,
      label: z.name,
      alertOn: z.alertOn,
      active: z.active,
      selected: z.id === selectedId,
    }));

  const radiusValue = Number(draft?.radius ?? 0);
  const draftShape: GeofenceShape | null = draft
    ? {
        id: "draft",
        shape: draft.shape,
        center: draft.center,
        radiusM: Number.isFinite(radiusValue) ? radiusValue : 0,
        vertices: draft.vertices,
        alertOn: draft.alertOn,
        active: true,
      }
    : null;

  function onMapClick(lat: number, lng: number) {
    if (!draft) return;
    const p: GeoPoint = [round6(lat), round6(lng)];
    if (draft.shape === "CIRCLE") setDraft({ ...draft, center: p });
    else if (draft.vertices.length < MAX_VERTICES) setDraft({ ...draft, vertices: [...draft.vertices, p] });
  }

  function startCreate() {
    setFormError(null);
    setSelectedId(null);
    setDraft(emptyDraft());
  }

  function startEdit(z: GeofenceZone) {
    setFormError(null);
    setSelectedId(z.id);
    setDraft(draftFromZone(z));
  }

  function validate(d: Draft): string | null {
    if (!d.name.trim()) return t("Donnez un nom à la zone.");
    if (d.shape === "CIRCLE") {
      if (!d.center) return t("Cliquez sur la carte pour placer le centre de la zone.");
      if (!Number.isFinite(radiusValue) || radiusValue < 50 || radiusValue > 50000) return t("Le rayon doit être compris entre 50 m et 50 km.");
    } else if (d.vertices.length < 3) {
      return t("Un polygone doit avoir au moins 3 sommets.");
    }
    return null;
  }

  async function save() {
    if (!draft) return;
    const problem = validate(draft);
    if (problem) {
      setFormError(problem);
      return;
    }
    const body: GeofenceZoneInput = {
      name: draft.name.trim(),
      shape: draft.shape,
      alertOn: draft.alertOn,
      ...(draft.shape === "CIRCLE"
        ? { centerLat: draft.center![0], centerLng: draft.center![1], radiusM: Math.round(radiusValue), vertices: [] }
        : { vertices: draft.vertices, centerLat: null, centerLng: null, radiusM: null }),
    };
    setSaving(true);
    setFormError(null);
    try {
      const saved = draft.id ? await updateZone(draft.id, body) : await createZone({ ...body, fleetId });
      setDraft(null);
      setSelectedId(saved.id);
      zones.refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("Enregistrement impossible."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(z: GeofenceZone, value: boolean) {
    setActionError(null);
    try {
      await setZoneActive(z.id, value);
      zones.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteZone(toDelete.id);
      if (draft?.id === toDelete.id) setDraft(null);
      setToDelete(null);
      zones.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Suppression impossible."));
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  async function readOne(a: GeofenceAlert) {
    try {
      await markGeofenceAlertRead(a.id);
      alerts.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  async function readAll() {
    try {
      await markAllGeofenceAlertsRead(fleetId || undefined);
      alerts.refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  const kindLabel: Record<GeofenceAlert["kind"], string> = {
    ZONE_EXIT: t("Sortie de zone"),
    ZONE_ENTRY: t("Entrée en zone interdite"),
    SPEED: t("Excès de vitesse"),
    OTHER: t("Alerte"),
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : lang, { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Géofencing")}
        description={t("Zones des flottes et alertes émises pendant les trajets.")}
      />

      {status.data && !enabled && (
        <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p>{t("Le service de géofencing n'est pas activé sur ce serveur. Les zones sont enregistrées, mais aucune position n'est surveillée et aucune alerte n'est émise.")}</p>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px]">
          <Label htmlFor="gf-fleet" className="mb-1 block text-xs text-muted-foreground">{t("Flotte")}</Label>
          <select
            id="gf-fleet"
            className={selectClass}
            value={fleetId}
            onChange={(e) => {
              setFleetId(e.target.value);
              setDraft(null);
              setSelectedId(null);
            }}
          >
            {(fleets.data ?? []).map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>
        <p className="flex items-center gap-1.5 pb-2 text-xs text-muted-foreground">
          <Info className="h-3.5 w-3.5" />
          {t("Les zones actives s'appliquent à tous les véhicules de la flotte pendant leurs trajets.")}
        </p>
      </div>

      {actionError && <p className="text-sm text-destructive">{actionError}</p>}

      <DataGate loading={fleets.loading} error={fleets.error} empty={(fleets.data ?? []).length === 0} emptyMessage={t("Aucune flotte.")}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
          <Card className="relative min-h-[480px] flex-1 overflow-hidden">
            <CardContent className="relative h-full min-h-[480px] p-0">
              <GeofenceMapView
                center={CAMEROON_VIEW.center as GeoPoint}
                zoom={CAMEROON_VIEW.zoom}
                zones={shapes}
                draft={draftShape}
                fitKey={fleetId}
                onMapClick={draft ? onMapClick : undefined}
                onZoneClick={(id) => {
                  setSelectedId(id);
                  setTab("zones");
                }}
              />
              {draft && (
                <div className="pointer-events-none absolute left-3 top-3 z-[500] rounded-md bg-background/95 px-3 py-1.5 text-xs shadow">
                  {draft.shape === "CIRCLE"
                    ? t("Cliquez sur la carte pour placer le centre de la zone.")
                    : t("Cliquez sur la carte pour ajouter les sommets (3 minimum).")}
                </div>
              )}
              <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex gap-3 rounded-md bg-background/95 px-3 py-1.5 text-xs shadow">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2696e4]" />{t("Alerte à la sortie")}</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" />{t("Zone interdite")}</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#94a3b8]" />{t("Suspendue")}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="w-full shrink-0 lg:w-[360px]">
            <CardContent className="p-4">
              <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="mb-4 w-full">
                  <TabsTrigger value="zones" className="flex-1">{t("Zones")}</TabsTrigger>
                  <TabsTrigger value="alerts" className="flex-1">
                    {t("Alertes")}
                    {unreadCount > 0 && <Badge variant="destructive" className="ml-1.5 px-1.5 py-0">{unreadCount}</Badge>}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="zones" className="mt-0 space-y-3">
                  {draft ? (
                    <div className="space-y-3 rounded-lg border p-3">
                      <p className="font-medium">{draft.id ? t("Modifier la zone") : t("Nouvelle zone")}</p>
                      <div className="space-y-1">
                        <Label htmlFor="gf-name">{t("Nom de la zone")}</Label>
                        <Input id="gf-name" value={draft.name} maxLength={120} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                      </div>
                      <div className="space-y-1">
                        <Label>{t("Forme")}</Label>
                        <div className="grid grid-cols-2 gap-2">
                          <Button type="button" size="sm" variant={draft.shape === "CIRCLE" ? "default" : "outline"} onClick={() => setDraft({ ...draft, shape: "CIRCLE" })}>
                            <Circle className="mr-1.5 h-4 w-4" />{t("Cercle")}
                          </Button>
                          <Button type="button" size="sm" variant={draft.shape === "POLYGON" ? "default" : "outline"} onClick={() => setDraft({ ...draft, shape: "POLYGON" })}>
                            <Pentagon className="mr-1.5 h-4 w-4" />{t("Polygone")}
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="gf-alert">{t("Déclenchement de l'alerte")}</Label>
                        <select id="gf-alert" className={selectClass} value={draft.alertOn} onChange={(e) => setDraft({ ...draft, alertOn: e.target.value as Draft["alertOn"] })}>
                          <option value="EXIT">{t("À la sortie (le véhicule doit rester dans la zone)")}</option>
                          <option value="ENTRY">{t("À l'entrée (zone interdite)")}</option>
                        </select>
                      </div>
                      {draft.shape === "CIRCLE" ? (
                        <>
                          <div className="space-y-1">
                            <Label htmlFor="gf-radius">{t("Rayon (m)")}</Label>
                            <NumericInput id="gf-radius" mode="integer" value={draft.radius} onValueChange={(v) => setDraft({ ...draft, radius: v })} />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {draft.center ? `${t("Centre")} : ${draft.center[0]}, ${draft.center[1]}` : t("Centre non placé.")}
                          </p>
                        </>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">{t("Sommets")} : {draft.vertices.length}</p>
                          <div className="flex gap-1">
                            <Button type="button" size="sm" variant="ghost" disabled={draft.vertices.length === 0} onClick={() => setDraft({ ...draft, vertices: draft.vertices.slice(0, -1) })}>
                              <Undo2 className="mr-1 h-4 w-4" />{t("Annuler le dernier")}
                            </Button>
                            <Button type="button" size="sm" variant="ghost" disabled={draft.vertices.length === 0} onClick={() => setDraft({ ...draft, vertices: [] })}>
                              {t("Effacer")}
                            </Button>
                          </div>
                        </div>
                      )}
                      {formError && <p className="text-sm text-destructive">{formError}</p>}
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => { setDraft(null); setFormError(null); }}>
                          {t("Annuler")}
                        </Button>
                        <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
                          {saving ? t("Enregistrement…") : t("Enregistrer")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button type="button" className="w-full" disabled={!fleetId} onClick={startCreate}>
                      <Plus className="mr-1.5 h-4 w-4" />{t("Nouvelle zone")}
                    </Button>
                  )}

                  <DataGate loading={zones.loading} error={zones.error}>
                    {zoneList.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("Aucune zone configurée.")}</p>
                    ) : (
                      <ul className="max-h-[420px] space-y-2 overflow-y-auto">
                        {zoneList.map((z) => (
                          <li
                            key={z.id}
                            className={`rounded-lg border p-3 ${z.id === selectedId ? "border-primary" : ""}`}
                            onClick={() => setSelectedId(z.id)}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-medium">{z.name}</p>
                                <div className="mt-1 flex flex-wrap gap-1">
                                  <Badge variant="muted">{z.shape === "CIRCLE" ? `${t("Cercle")} ${Math.round(z.radiusM ?? 0)} m` : `${t("Polygone")} (${z.vertices.length})`}</Badge>
                                  <Badge variant={z.alertOn === "ENTRY" ? "destructive" : "default"}>
                                    {z.alertOn === "ENTRY" ? t("Zone interdite") : t("Alerte à la sortie")}
                                  </Badge>
                                </div>
                              </div>
                              <Switch
                                checked={z.active}
                                aria-label={z.active ? t("Suspendre") : t("Activer")}
                                onClick={(e) => e.stopPropagation()}
                                onCheckedChange={(v) => void toggleActive(z, v)}
                              />
                            </div>
                            <div className="mt-2 flex justify-end gap-1">
                              <Button type="button" size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); startEdit(z); }}>
                                <Pencil className="mr-1 h-3.5 w-3.5" />{t("Modifier")}
                              </Button>
                              <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={(e) => { e.stopPropagation(); setToDelete(z); }}>
                                <Trash2 className="mr-1 h-3.5 w-3.5" />{t("Supprimer")}
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </DataGate>
                </TabsContent>

                <TabsContent value="alerts" className="mt-0 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      <Switch checked={unreadOnly} onCheckedChange={setUnreadOnly} aria-label={t("Non lues seulement")} />
                      {t("Non lues seulement")}
                    </label>
                    <Button type="button" size="sm" variant="ghost" disabled={unreadCount === 0} onClick={() => void readAll()}>
                      <CheckCheck className="mr-1 h-4 w-4" />{t("Tout marquer comme lu")}
                    </Button>
                  </div>
                  <DataGate loading={alerts.loading} error={alerts.error}>
                    {alertList.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("Aucune alerte.")}</p>
                    ) : (
                      <ul className="max-h-[480px] space-y-2 overflow-y-auto">
                        {alertList.map((a) => (
                          <li key={a.id} className={`rounded-lg border p-3 ${a.readAt ? "opacity-70" : "border-warning/50"}`}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-medium">
                                  {kindLabel[a.kind] ?? kindLabel.OTHER}
                                  {a.vehiclePlate && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{a.vehiclePlate}</span>}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {(a.kind === "ZONE_EXIT" || a.kind === "ZONE_ENTRY") && a.zoneName
                                    ? a.zoneName
                                    : a.kind === "SPEED" && a.triggerValue
                                      ? `${a.triggerValue} km/h`
                                      : a.message}
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">{formatDate(a.occurredAt)}</p>
                              </div>
                              {!a.readAt && (
                                <Button type="button" size="sm" variant="ghost" aria-label={t("Marquer comme lue")} onClick={() => void readOne(a)}>
                                  <Check className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </DataGate>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </DataGate>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => { if (!open) setToDelete(null); }}
        title={t("Supprimer la zone")}
        description={t("La zone ne sera plus surveillée. Les alertes déjà reçues sont conservées.")}
        confirmLabel={t("Supprimer")}
        variant="destructive"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
