"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n";
import { isValidExternalPhone, normalizeExternalName, type CrewCandidate, type CrewRole } from "@/lib/trips/crew";

export type CrewFormValue =
  | { role: CrewRole; driverId: string; fullName: string; phone?: string | null }
  | { role: "ASSISTANT"; driverId: null; fullName: string; phone: string };

const SELECT = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

/** Saisie d'un équipier : second chauffeur (chauffeur de la flotte) ou assistant (chauffeur ou externe). */
export function CrewMemberForm({
  candidates,
  hasCoDriver,
  busy,
  onSubmit,
  onCancel,
}: {
  candidates: CrewCandidate[];
  hasCoDriver: boolean;
  busy?: boolean;
  onSubmit: (value: CrewFormValue) => void;
  onCancel: () => void;
}) {
  const { t } = useLang();
  const [role, setRole] = useState<CrewRole>(hasCoDriver ? "ASSISTANT" : "CO_DRIVER");
  const [source, setSource] = useState<"driver" | "external">("driver");
  const [driverId, setDriverId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  const external = role === "ASSISTANT" && source === "external";
  const choices = role === "CO_DRIVER" ? candidates.filter((c) => c.canCoDrive) : candidates;
  const blocked = role === "CO_DRIVER" ? candidates.filter((c) => !c.canCoDrive) : [];

  function submit() {
    if (external) {
      const n = normalizeExternalName(name);
      if (!n || !isValidExternalPhone(phone)) {
        setError(t("Pour une personne externe, le nom et un numéro de téléphone valide sont obligatoires."));
        return;
      }
      onSubmit({ role: "ASSISTANT", driverId: null, fullName: n, phone: phone.trim() });
      return;
    }
    const c = candidates.find((x) => x.driverId === driverId);
    if (!c) {
      setError(t("Choisissez un chauffeur libre sur ce créneau."));
      return;
    }
    onSubmit({ role, driverId: c.driverId, fullName: c.fullName, phone: c.phone });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t("Rôle")}</Label>
          <select className={SELECT} value={role} onChange={(e) => { setRole(e.target.value as CrewRole); setSource("driver"); setDriverId(""); setError(null); }}>
            {!hasCoDriver && <option value="CO_DRIVER">{t("Second chauffeur (peut conduire)")}</option>}
            <option value="ASSISTANT">{t("Assistant (convoyeur, aide, manutention)")}</option>
          </select>
        </div>
        {role === "ASSISTANT" && (
          <div className="space-y-1.5">
            <Label>{t("Personne")}</Label>
            <select className={SELECT} value={source} onChange={(e) => { setSource(e.target.value as "driver" | "external"); setError(null); }}>
              <option value="driver">{t("Chauffeur de la flotte")}</option>
              <option value="external">{t("Personne externe")}</option>
            </select>
          </div>
        )}
      </div>
      {external ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>{t("Nom complet")} *</Label>
            <Input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("Téléphone")} *</Label>
            <Input value={phone} maxLength={30} inputMode="tel" placeholder="+237 6XX XX XX XX" onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label>{t("Chauffeur")} *</Label>
          <select className={SELECT} value={driverId} onChange={(e) => setDriverId(e.target.value)}>
            <option value="">-</option>
            {choices.map((c) => (
              <option key={c.driverId} value={c.driverId}>{c.fullName}</option>
            ))}
          </select>
          {choices.length === 0 && <p className="text-xs text-destructive">{t("Aucun chauffeur de la flotte libre sur ce créneau.")}</p>}
          {blocked.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {blocked.length} {t("chauffeur(s) libre(s) mais non qualifié(s) pour conduire ce véhicule (permis ou dossier)")}
            </p>
          )}
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onCancel}>{t("Annuler")}</Button>
        <Button size="sm" disabled={busy} onClick={submit}>{t("Ajouter")}</Button>
      </div>
    </div>
  );
}
