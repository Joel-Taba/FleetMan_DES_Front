"use client";

import { IncidentDeclareForm, type IncidentFormValues } from "../IncidentDeclareForm";
import { readBrowserOnline } from "@/lib/offline/network/online";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ClipboardList, LocateFixed, Paperclip, X } from "lucide-react";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import {
  GlassButton,
  GlassCard,
  GlassNotice,
  ScreenTitle,
  glassInputClass,
  glassLabelClass,
  glassSelectClass,
  glassTextareaClass,
} from "@/components/driver/glass";
import {
  declareFuelOfflineAware,
  declareIncidentOfflineAware,
  declareMaintenanceOfflineAware,
} from "@/lib/offline/mutations/driver-declarations";
import { isQueuedResult } from "@/lib/offline/mutations/helpers";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";

type FormKind = "incident" | "fuel" | "maintenance";

const config: Record<
  FormKind,
  { title: string; submit: string; fields: { name: string; label: string; type?: string; as?: "select"; options?: string[] }[] }
> = {
  incident: { title: "Signaler un incident", submit: "Envoyer le signalement", fields: [] },
  fuel: { title: "Déclarer un plein", submit: "Enregistrer le plein", fields: [] },
  maintenance: { title: "Signaler une maintenance", submit: "Envoyer la demande", fields: [] },
};

export function DriverDeclarationForm({ kind }: { kind: FormKind }) {
  const { t } = useLang();
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  /** Déclaration gardée sur l'appareil faute de réseau : partira au retour de la connexion. */
  const [queued, setQueued] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [incidentId, setIncidentId] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const c = config[kind];

  function locate() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError(t("Position indisponible."));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setError(t("Position indisponible."));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  async function submitIncident(values: IncidentFormValues) {
    setSubmitting(true);
    setError(null);
    try {
      const created = await declareIncidentOfflineAware(values);
      setQueued(isQueuedResult(created));
      setIncidentId(created?.id ?? null);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Échec de l'envoi."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    setError(null);
    setWarning(null);
    try {
      if (kind === "fuel") {
        const liters = Number(String(form.get("liters") ?? "").replace(",", "."));
        const amount = Number(String(form.get("amount") ?? "").replace(",", "."));
        const odometerRaw = String(form.get("odometer") ?? "").trim();
        if (!(liters > 0)) throw new Error(t("La quantité doit être strictement positive."));
        if (!(amount >= 0)) throw new Error(t("Le prix ne peut pas être négatif."));
        // Photo du ticket : envoyée d'abord (en ligne seulement), puis jointe au plein.
        let uploaded: { fileUrl: string; originalName?: string; mimeType?: string } | undefined;
        if (receipt) {
          if (readBrowserOnline()) {
            try {
              uploaded = await apiUploadFile(receipt, "expense-receipt");
            } catch {
              setWarning(t("Ticket non envoyé : le plein est enregistré sans photo."));
            }
          } else {
            setWarning(t("Hors ligne : le ticket n'a pas été joint."));
          }
        }
        const created = await declareFuelOfflineAware({
          liters,
          amount,
          station: String(form.get("station") ?? ""),
          odometer: odometerRaw ? Number(odometerRaw.replace(",", ".")) : undefined,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
          receipt: uploaded,
        });
        setQueued(isQueuedResult(created));
      } else {
        const created = await declareMaintenanceOfflineAware({
          subject: String(form.get("subject") ?? ""),
          type: String(form.get("type") ?? "CORRECTIVE"),
          description: String(form.get("description") ?? ""),
          urgent: String(form.get("urgent") ?? "Non") === "Oui",
          latitude: coords?.latitude,
          longitude: coords?.longitude,
        });
        setQueued(isQueuedResult(created));
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Échec de l'envoi."));
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center">
        <GlassCard className="flex w-full flex-col items-center px-6 py-10 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full border border-[#34D399]/40 bg-[#34D399]/15 shadow-[0_0_60px_-10px_rgba(52,211,153,0.6)]">
            <Check className="h-10 w-10 text-[#6EE7B7]" />
          </span>
          <h2 className="mt-5 font-display text-2xl font-semibold text-[#F5F9FC]">
            {queued ? t("Déclaration enregistrée sur l'appareil") : t("Déclaration envoyée")}
          </h2>
          <p className="mt-2 text-sm text-white/60">
            {queued
              ? t("Pas de connexion au serveur : elle partira automatiquement dès le retour du réseau.")
              : t("Votre gestionnaire sera notifié sous peu.")}
          </p>
          {kind !== "incident" && !queued ? (
            <p className="mt-1 text-sm text-white/60">{t("Suivez sa réponse dans « Mes déclarations récentes ».")}</p>
          ) : null}
          {warning ? <GlassNotice tone="warning" className="mt-4 w-full text-left">{warning}</GlassNotice> : null}
          <div className="mt-7 w-full space-y-3">
            {kind === "incident" && incidentId && !queued && readBrowserOnline() ? (
              <GlassButton className="w-full" size="lg" icon={Camera} arrow onClick={() => router.push(`/dashboard/driver/incidents/${incidentId}`)}>
                {t("Ajouter des photos au dossier")}
              </GlassButton>
            ) : null}
            <GlassButton className="w-full" variant="secondary" onClick={() => router.push("/dashboard/driver/declarations")}>
              {t("Retour aux déclarations")}
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ScreenTitle title={t(c.title)} subtitle={t("Déclarations terrain")} backHref="/dashboard/driver/declarations" />
      {kind === "incident" ? (
        <GlassCard className="p-5">
          <IncidentDeclareForm onSubmit={(v) => void submitIncident(v)} submitting={submitting} error={error} submitLabel={t(c.submit)} />
        </GlassCard>
      ) : (
      <GlassCard className="p-5">
      <form className="space-y-5" onSubmit={(e) => void handleSubmit(e)}>
        {kind === "fuel" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="liters" className={glassLabelClass}>{t("Litres")} *</label>
                <input id="liters" name="liters" type="number" step="0.01" min="0.01" inputMode="decimal" className={glassInputClass} required />
              </div>
              <div>
                <label htmlFor="amount" className={glassLabelClass}>{t("Montant (XAF)")} *</label>
                <input id="amount" name="amount" type="number" step="1" min="0" inputMode="numeric" className={glassInputClass} required />
              </div>
            </div>
            <div>
              <label htmlFor="station" className={glassLabelClass}>{t("Station-service")} *</label>
              <input id="station" name="station" placeholder="Total Bastos" className={glassInputClass} required />
            </div>
            <div>
              <label htmlFor="odometer" className={glassLabelClass}>{t("Kilométrage")}</label>
              <input id="odometer" name="odometer" type="number" min="0" inputMode="numeric" className={glassInputClass} />
            </div>
            <div>
              <span className={glassLabelClass}>{t("Photo du ticket")}</span>
              {receipt ? (
                <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-sm text-white/85">
                  <Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{receipt.name}</span>
                  <button type="button" aria-label={t("Retirer")} onClick={() => setReceipt(null)} className="text-white/60 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-white/25 bg-white/[0.04] px-3 py-3 text-sm text-white/75 hover:bg-white/[0.08]">
                  <Camera className="h-4 w-4" aria-hidden="true" /> {t("Photographier ou choisir le ticket")}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>
          </>
        ) : (
          <>
            <div>
              <label htmlFor="type" className={glassLabelClass}>{t("Type")}</label>
              <select id="type" name="type" className={glassSelectClass} defaultValue="CORRECTIVE">
                {["PREVENTIVE", "CORRECTIVE", "EMERGENCY"].map((o) => (
                  <option key={o} value={o}>{codeLabel(o)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="subject" className={glassLabelClass}>{t("Objet")} *</label>
              <input id="subject" name="subject" placeholder={t("Ex : bruit au freinage")} className={glassInputClass} required maxLength={255} />
            </div>
            <div>
              <label htmlFor="description" className={glassLabelClass}>{t("Description du problème")} *</label>
              <textarea id="description" name="description" rows={4} className={glassTextareaClass} required />
            </div>
            <div>
              <label htmlFor="urgent" className={glassLabelClass}>{t("Urgent ?")}</label>
              <select id="urgent" name="urgent" className={glassSelectClass} defaultValue="Non">
                <option value="Non">{t("Non")}</option>
                <option value="Oui">{t("Oui")}</option>
              </select>
            </div>
          </>
        )}
        {coords ? (
          <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-sm text-white/85">
            <LocateFixed className="h-4 w-4 shrink-0 text-[#6EE7B7]" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}</span>
            <button type="button" aria-label={t("Retirer")} onClick={() => setCoords(null)} className="text-white/60 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <GlassButton type="button" variant="secondary" icon={LocateFixed} className="w-full" disabled={locating} onClick={locate}>
            {locating ? t("Localisation…") : t("Joindre ma position")}
          </GlassButton>
        )}
        {error ? <GlassNotice tone="danger">{error}</GlassNotice> : null}
        <GlassButton type="submit" size="lg" arrow icon={ClipboardList} className="w-full" disabled={submitting}>
          {submitting ? t("Envoi…") : t(c.submit)}
        </GlassButton>
      </form>
      </GlassCard>
      )}
    </div>
  );
}
