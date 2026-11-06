"use client";

import { useState } from "react";
import { ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { SectionCard } from "./DashboardKit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addTripManifestLine,
  deleteTripManifestLine,
  updateTripManifestLine,
  type ManifestLineBody,
} from "@/lib/api/manager";
import type { ApiTrip, TripDetailLine } from "@/lib/api/types/manager";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

const SELECT = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

type LineForm = { stopId: string; itemType: string; description: string; quantity: string };

/**
 * Manifeste du trajet : prévu, chargé, livré / ramassé (avec motif d'écart) et revenu à la base.
 * Avant le départ, le gestionnaire ajoute, modifie ou retire des lignes ; le chauffeur est prévenu.
 */
export function TripManifestCard({ trip, onChanged }: { trip: ApiTrip; onChanged: () => void }) {
  const { t } = useLang();
  const planned = trip.status === "SCHEDULED";
  const stops = trip.stops ?? [];
  const lines = trip.details ?? [];
  const [editing, setEditing] = useState<TripDetailLine | "new" | null>(null);
  const [form, setForm] = useState<LineForm>({ stopId: "", itemType: "CARGO", description: "", quantity: "1" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (lines.length === 0 && !planned) return null;

  function open(line: TripDetailLine | "new") {
    setError(null);
    setForm(
      line === "new"
        ? { stopId: stops[stops.length - 1]?.id ?? "", itemType: "CARGO", description: "", quantity: "1" }
        : { stopId: line.stopId ?? "", itemType: line.itemType ?? "CARGO", description: line.description ?? "", quantity: String(line.quantity ?? 1) }
    );
    setEditing(line);
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setEditing(null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("L'opération a échoué."));
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const quantity = Number(form.quantity);
    if (!form.stopId || !Number.isFinite(quantity) || quantity < 1) {
      setError(t("Choisissez l'arrêt et une quantité d'au moins 1."));
      return;
    }
    const body: ManifestLineBody = {
      stopId: form.stopId,
      itemType: form.itemType,
      description: form.description.trim() || undefined,
      quantity,
    };
    void run(() => (editing === "new" ? addTripManifestLine(trip.id, body) : updateTripManifestLine(trip.id, (editing as TripDetailLine).id as string, body)));
  }

  return (
    <SectionCard
      title={t("Manifeste")}
      icon={ClipboardList}
      flush
      action={
        planned && stops.length > 0 ? (
          <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => open("new")}>
            <Plus className="h-4 w-4" />
            {t("Ajouter une ligne")}
          </Button>
        ) : undefined
      }
    >
      {error && !editing && <p className="px-5 pb-3 text-sm text-destructive">{error}</p>}
      {lines.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">{t("Aucune ligne de chargement.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-y border-border/60 bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">{t("Description")}</th>
                <th className="px-3 py-2.5 font-medium">{t("Arrêt")}</th>
                <th className="px-3 py-2.5 text-right font-medium">{t("Prévu")}</th>
                <th className="px-3 py-2.5 text-right font-medium">{t("Chargé")}</th>
                <th className="px-3 py-2.5 text-right font-medium">{t("Livré / ramassé")}</th>
                <th className="px-5 py-2.5 text-right font-medium">{t("Revenu à la base")}</th>
                {planned && <th className="px-3 py-2.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {lines.map((d, i) => {
                const stop = stops.find((s) => s.id === d.stopId);
                const expected = Math.min(d.departureQuantity ?? d.quantity ?? 0, d.quantity ?? d.departureQuantity ?? 0);
                const short = d.deliveredQuantity != null && d.deliveredQuantity < expected;
                return (
                  <tr key={d.id ?? i}>
                    <td className="px-5 py-3">
                      <p className="font-medium">{d.description || "-"}</p>
                      <p className="text-xs text-muted-foreground">{codeLabel(d.itemType ?? "")}</p>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{stop ? `${stop.sequence}. ${stop.location}` : "-"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{d.quantity ?? "-"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{d.departureQuantity ?? "-"}</td>
                    <td className={`px-3 py-3 text-right tabular-nums ${short ? "font-semibold text-warning" : ""}`}>
                      {d.deliveredQuantity ?? "-"}
                      {d.shortageReason && <Badge variant="warning" className="ml-2">{codeLabel(d.shortageReason, "shortage")}</Badge>}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{d.returnQuantity ?? "-"}</td>
                    {planned && (
                      <td className="px-3 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" aria-label={t("Modifier")} disabled={busy} onClick={() => open(d)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label={t("Supprimer")} disabled={busy || !d.id}
                            onClick={() => void run(() => deleteTripManifestLine(trip.id, d.id as string))}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t(editing === "new" ? "Ajouter une ligne" : "Modifier la ligne")}</DialogTitle>
            <DialogDescription>{t("Le chauffeur est prévenu de chaque modification.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="line-stop">{t("Arrêt")}</Label>
              <select id="line-stop" className={SELECT} value={form.stopId} onChange={(e) => setForm({ ...form, stopId: e.target.value })}>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>{s.sequence}. {s.location}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="line-type">{t("Type")}</Label>
                <select id="line-type" className={SELECT} value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value })}>
                  {["CARGO", "PASSENGER", "OTHER"].map((v) => (
                    <option key={v} value={v}>{codeLabel(v)}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="line-qty">{t("Quantité")}</Label>
                <Input id="line-qty" type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="line-desc">{t("Description")}</Label>
              <Input id="line-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("Annuler")}</Button>
            <Button disabled={busy} onClick={save}>{busy ? t("Enregistrement…") : t("Enregistrer")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}
