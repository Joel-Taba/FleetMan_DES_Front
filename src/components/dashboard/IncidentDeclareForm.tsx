"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CreateIncidentInput } from "@/lib/offline/mutations/operations-mutations";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

const TYPES = ["ACCIDENT", "BREAKDOWN", "THEFT", "VANDALISM", "TRAFFIC_VIOLATION", "OTHER"];
const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";

export type IncidentFormValues = Omit<CreateIncidentInput, "vehicleId" | "driverId" | "reportedBy">;

/** Déclaration d'un incident, commune au chauffeur et au gestionnaire : le terrain d'abord, le reste s'instruit après. */
export function IncidentDeclareForm({
  onSubmit,
  submitting,
  error,
  submitLabel,
  showEstimate = false,
  children,
}: {
  onSubmit: (values: IncidentFormValues) => void;
  submitting: boolean;
  error?: string | null;
  submitLabel: string;
  showEstimate?: boolean;
  children?: React.ReactNode;
}) {
  const { t } = useLang();
  const [type, setType] = useState("BREAKDOWN");
  const [severity, setSeverity] = useState("MEDIUM");
  const [occurredAt, setOccurredAt] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [drivable, setDrivable] = useState(true);
  const [injuries, setInjuries] = useState(false);
  const [injuriesCount, setInjuriesCount] = useState("");
  const [third, setThird] = useState(false);
  const [thirdName, setThirdName] = useState("");
  const [thirdPlate, setThirdPlate] = useState("");
  const [thirdInsurer, setThirdInsurer] = useState("");
  const [thirdContact, setThirdContact] = useState("");
  const [estimate, setEstimate] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit({
      type,
      severity,
      description,
      occurredAt: occurredAt ? `${occurredAt}:00` : undefined,
      locationLabel: location || undefined,
      vehicleDrivable: drivable,
      injuries: injuries || undefined,
      injuriesCount: injuries && injuriesCount ? Number(injuriesCount) : undefined,
      thirdPartyInvolved: third || undefined,
      thirdPartyName: third && thirdName ? thirdName : undefined,
      thirdPartyPlate: third && thirdPlate ? thirdPlate : undefined,
      thirdPartyInsurer: third && thirdInsurer ? thirdInsurer : undefined,
      thirdPartyContact: third && thirdContact ? thirdContact : undefined,
      estimatedCost: estimate ? Number(estimate) : undefined,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="inc-type">{t("Type *")}</Label>
          <select id="inc-type" className={selectClass} value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((v) => <option key={v} value={v}>{codeLabel(v)}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="inc-severity">{t("Gravité")}</Label>
          <select id="inc-severity" className={selectClass} value={severity} onChange={(e) => setSeverity(e.target.value)}>
            {SEVERITIES.map((v) => <option key={v} value={v}>{codeLabel(v)}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="inc-when">{t("Date et heure (si ce n'est pas maintenant)")}</Label>
          <Input id="inc-when" type="datetime-local" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="inc-where">{t("Lieu")}</Label>
          <Input id="inc-where" value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t("Carrefour, route, ville…")} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="inc-description">{t("Que s'est-il passé ? *")}</Label>
        <textarea
          id="inc-description"
          required
          rows={3}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
        <Checkbox checked={!drivable} onCheckedChange={(c) => setDrivable(c !== true)} className="mt-0.5" />
        <span>
          <span className="font-medium">{t("Le véhicule ne peut plus rouler")}</span>
          <span className="block text-xs text-muted-foreground">{t("Il sera immobilisé et la mission en cours interrompue.")}</span>
        </span>
      </label>
      {(type === "ACCIDENT" || type === "VANDALISM") && (
        <div className="space-y-3 rounded-lg border p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox checked={injuries} onCheckedChange={(c) => setInjuries(c === true)} /> {t("Il y a des blessés")}
          </label>
          {injuries && (
            <Input type="number" min={1} placeholder={t("Nombre de blessés")} value={injuriesCount} onChange={(e) => setInjuriesCount(e.target.value)} />
          )}
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox checked={third} onCheckedChange={(c) => setThird(c === true)} /> {t("Un tiers est impliqué")}
          </label>
          {third && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder={t("Nom du tiers")} value={thirdName} onChange={(e) => setThirdName(e.target.value)} />
              <Input placeholder={t("Immatriculation")} value={thirdPlate} onChange={(e) => setThirdPlate(e.target.value)} />
              <Input placeholder={t("Son assureur")} value={thirdInsurer} onChange={(e) => setThirdInsurer(e.target.value)} />
              <Input placeholder={t("Son contact")} value={thirdContact} onChange={(e) => setThirdContact(e.target.value)} />
            </div>
          )}
        </div>
      )}
      {showEstimate && (
        <div className="space-y-2">
          <Label htmlFor="inc-estimate">{t("Coût estimé (XAF, prévision sans effet sur le budget)")}</Label>
          <Input id="inc-estimate" type="number" min={0} value={estimate} onChange={(e) => setEstimate(e.target.value)} />
        </div>
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={submitting}>{submitting ? t("Envoi…") : submitLabel}</Button>
      </div>
    </form>
  );
}
