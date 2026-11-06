"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, Paperclip, ReceiptText, X } from "lucide-react";
import { useApiQuery } from "@/hooks/use-api-query";
import { apiUploadFile } from "@/lib/api/mock-wrapper";
import { fetchAssignedVehicle, fetchMyActiveTrip, fetchMyDriverProfile } from "@/lib/api/driver";
import { createExpense } from "@/lib/api/manager";
import { readBrowserOnline } from "@/lib/offline/network/online";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  GlassButton,
  GlassCard,
  GlassNotice,
  ScreenTitle,
  glassInputClass,
  glassLabelClass,
  glassTextareaClass,
} from "@/components/driver/glass";
import { DRIVER_EXPENSE_LABEL, DRIVER_EXPENSE_TYPES, rememberDriverExpense, type DriverExpenseType } from "./driver-expenses";

const pad = (n: number) => String(n).padStart(2, "0");

/** Maintenant au format du champ datetime-local (heure locale). */
function nowLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Véhicule du chauffeur, même règle que le serveur : attitré, sinon celui du trajet en cours. */
async function resolveVehicle() {
  const profile = await Promise.resolve().then(fetchMyDriverProfile).catch(() => null);
  const vehicleId = profile?.assignedVehicleId || (await fetchMyActiveTrip())?.vehicleId || null;
  if (!vehicleId) return null;
  const vehicle = await fetchAssignedVehicle(vehicleId).catch(() => null);
  return { id: vehicleId, plate: vehicle?.licensePlate ?? null, label: [vehicle?.brand, vehicle?.model].filter(Boolean).join(" ") };
}

/** Dépense terrain du chauffeur (péage, amende, autre), validée ensuite par son gestionnaire. */
export function DriverExpenseForm() {
  const { t } = useLang();
  const router = useRouter();
  const vehicle = useApiQuery(resolveVehicle, []);
  const [type, setType] = useState<DriverExpenseType>("TOLL");
  const [amount, setAmount] = useState("");
  const [when, setWhen] = useState("");
  const [maxWhen, setMaxWhen] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Date par défaut fixée au montage (pas au rendu serveur, pour éviter un écart d'hydratation).
  useEffect(() => {
    const now = nowLocal();
    setWhen((w) => w || now);
    setMaxWhen(now);
  }, []);

  const vehicleId = vehicle.data?.id ?? null;
  const noVehicle = !vehicle.loading && !vehicleId;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setWarning(null);
    const value = Number(amount.replace(",", ".").replace(/\s/g, ""));
    if (!(value > 0)) return setError(t("Le montant doit être strictement positif."));
    if (!when) return setError(t("Indiquez la date et l'heure de la dépense."));
    if (new Date(when).getTime() > Date.now() + 5 * 60 * 1000) return setError(t("La date de la dépense ne peut pas être dans le futur."));
    if (type === "OTHER" && !description.trim()) return setError(t("Décrivez la dépense (nature, lieu) pour une dépense « Autre »."));
    if (!vehicleId) return setError(t("Aucun véhicule assigné : impossible d'enregistrer la déclaration."));
    if (!readBrowserOnline()) return setError(t("Hors ligne : la dépense pourra être envoyée une fois la connexion rétablie."));
    setSubmitting(true);
    try {
      // Justificatif envoyé d'abord ; la dépense part même si l'envoi échoue.
      let uploaded: { fileUrl: string; originalName?: string; mimeType?: string } | undefined;
      if (receipt) {
        try {
          uploaded = await apiUploadFile(receipt, "expense-receipt");
        } catch {
          setWarning(t("Justificatif non envoyé : la dépense est enregistrée sans photo."));
        }
      }
      const created = await createExpense({
        vehicleId,
        expenseType: type,
        amount: value,
        description: description.trim() || undefined,
        expenseDate: `${when}:00`,
        receiptUrl: uploaded?.fileUrl,
        receiptName: uploaded?.originalName,
        receiptMime: uploaded?.mimeType,
      });
      if (created?.id) rememberDriverExpense(created.id);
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
          <h2 className="mt-5 font-display text-2xl font-semibold text-[#F5F9FC]">{t("Dépense envoyée")}</h2>
          <p className="mt-2 text-sm text-white/60">{t("Dépense envoyée à votre gestionnaire pour validation.")}</p>
          <p className="mt-1 text-sm text-white/60">{t("Suivez sa réponse dans « Mes déclarations récentes ».")}</p>
          {warning ? <GlassNotice tone="warning" className="mt-4 w-full text-left">{warning}</GlassNotice> : null}
          <div className="mt-7 w-full">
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
      <ScreenTitle title={t("Déclarer une dépense")} subtitle={t("Déclarations terrain")} backHref="/dashboard/driver/declarations" />
      {noVehicle ? <GlassNotice tone="warning">{t("Aucun véhicule assigné : impossible d'enregistrer la déclaration.")}</GlassNotice> : null}
      {vehicleId ? (
        <GlassCard className="flex items-center gap-3 px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#2696E4]/20 text-[#8CCBF5]">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-white/60">{t("Véhicule concerné")}</span>
            <span className="block truncate text-sm font-semibold text-[#F5F9FC]">{vehicle.data?.label || t("Véhicule attitré")}</span>
          </span>
          {vehicle.data?.plate ? (
            <span className="rounded-lg bg-[#F5D547] px-2 py-1 font-mono text-xs font-bold text-[#0A2334]">{vehicle.data.plate}</span>
          ) : null}
        </GlassCard>
      ) : null}
      <GlassCard className="p-5">
        <form className="space-y-5" onSubmit={(e) => void handleSubmit(e)}>
          <div>
            <span className={glassLabelClass}>{t("Type de dépense")}</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("Type de dépense")}>
              {DRIVER_EXPENSE_TYPES.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={type === v}
                  onClick={() => setType(v)}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm transition",
                    type === v
                      ? "border-[#5BB4F0] bg-[#2696E4]/30 font-semibold text-white"
                      : "border-white/15 bg-white/[0.06] text-white/70 hover:bg-white/10"
                  )}
                >
                  {t(DRIVER_EXPENSE_LABEL[v])}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="amount" className={glassLabelClass}>{t("Montant (XAF)")} *</label>
              <input
                id="amount"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                placeholder="2500"
                className={glassInputClass}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="when" className={glassLabelClass}>{t("Date et heure")} *</label>
              <input
                id="when"
                type="datetime-local"
                className={glassInputClass}
                value={when}
                max={maxWhen}
                onChange={(e) => setWhen(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label htmlFor="description" className={glassLabelClass}>
              {t("Description")}
              {type === "OTHER" ? " *" : ""}
            </label>
            <textarea
              id="description"
              rows={3}
              className={glassTextareaClass}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required={type === "OTHER"}
              placeholder={type === "TOLL" ? t("Ex : péage d'Edéa") : type === "FINE" ? t("Ex : stationnement, Akwa") : t("Nature et lieu de la dépense")}
            />
          </div>
          <div>
            <span className={glassLabelClass}>{t("Photo du justificatif")}</span>
            <p className="mb-2 text-xs text-white/55">{t("Le justificatif est exigé pour que la dépense soit validée.")}</p>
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
                <Camera className="h-4 w-4" aria-hidden="true" /> {t("Photographier ou choisir le justificatif")}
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
          {error ? <GlassNotice tone="danger">{error}</GlassNotice> : null}
          <GlassButton type="submit" size="lg" arrow icon={ReceiptText} className="w-full" disabled={submitting || !vehicleId}>
            {submitting ? t("Envoi…") : t("Envoyer la dépense")}
          </GlassButton>
          <p className="text-center text-xs text-white/55">
            {t("Votre gestionnaire valide ou refuse la dépense ; vous êtes notifié de sa décision.")}
          </p>
        </form>
      </GlassCard>
    </div>
  );
}
