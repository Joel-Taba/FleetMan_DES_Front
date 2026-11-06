"use client";

import { useEffect, useRef, useState } from "react";
import { Ban, Camera, CheckCircle2, Circle, FileText, HelpCircle, Loader2, Lock, MapPin, Send } from "lucide-react";
import { useApiQuery } from "@/hooks/use-api-query";
import { addIncidentAttachment, commentIncident, fetchIncidentCase, uploadDocumentFile } from "@/lib/api/manager";
import type { IncidentCase } from "@/lib/api/types/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { validateDocumentFile } from "@/lib/documents";
import { openSecureFile, useSecureFile } from "@/lib/files/secure-file";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import {
  INCIDENT_STATUS_LABEL,
  INCIDENT_STEPS,
  incidentCoords,
  incidentEventTitle,
  isIncidentMessage,
  mapsHref,
} from "@/lib/incidents";
import {
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassNotice,
  ScreenTitle,
  SectionTitle,
  glassTextareaClass,
  type GlassTone,
} from "@/components/driver/glass";

export const INCIDENT_STATUS_TONE: Record<string, GlassTone> = {
  REPORTED: "warning",
  ACKNOWLEDGED: "info",
  UNDER_INVESTIGATION: "info",
  RESOLVED: "success",
  CLOSED: "success",
  CANCELLED: "neutral",
};

function Thumb({ url, mime, name }: { url: string; mime: string | null; name: string | null }) {
  const isImage = (mime ?? "").startsWith("image/");
  const { src, loading } = useSecureFile(isImage ? url : null);
  return (
    <button
      type="button"
      title={name ?? undefined}
      className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06]"
      onClick={() => void openSecureFile(url).catch(() => undefined)}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin text-white/60" /> : isImage && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name ?? ""} className="h-full w-full object-cover" />
      ) : (
        <FileText className="h-7 w-7 text-white/60" aria-hidden="true" />
      )}
    </button>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/10 py-2.5 last:border-0">
      <span className="text-xs text-white/55">{label}</span>
      <span className="text-right text-sm font-medium text-[#F5F9FC]">{value || "-"}</span>
    </div>
  );
}

/** Dossier d'un incident côté chauffeur : avancement, échanges avec le gestionnaire, photos. */
export function DriverIncidentDetail({ id }: { id: string }) {
  const { t } = useLang();
  const { data: loaded, loading, error, refetch } = useApiQuery(() => fetchIncidentCase(id), [id]);
  const [view, setView] = useState<IncidentCase | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (loaded) setView(loaded);
  }, [loaded]);

  // Les décisions du gestionnaire apparaissent sans recharger la page.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refetch();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refetch]);

  async function act(action: () => Promise<IncidentCase>) {
    setBusy(true);
    setActionError(null);
    try {
      setView(await action());
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const text = message.trim();
    if (!text) {
      setActionError(t("Écrivez votre message."));
      return;
    }
    if (await act(() => commentIncident(id, text))) setMessage("");
  }

  async function onAttach(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const problem = validateDocumentFile(file);
    if (problem) {
      setActionError(problem);
      return;
    }
    await act(async () => {
      const up = await uploadDocumentFile(file);
      return addIncidentAttachment(id, {
        kind: file.type.startsWith("image/") ? "PHOTO" : "REPORT",
        fileUrl: up.fileUrl,
        fileName: up.originalName,
        mimeType: up.mimeType,
        sizeBytes: up.sizeBytes,
      });
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  const inc = view?.incident;
  const status = inc?.status ?? "";
  const frozen = status === "CLOSED" || status === "CANCELLED";
  const stepIndex = INCIDENT_STEPS.indexOf(status);
  const pending = view?.pendingInfoRequest;

  return (
    <div className="space-y-6">
      <ScreenTitle title={inc ? codeLabel(inc.type) : t("Incident")} subtitle={t("Suivi de mon incident")} backHref="/dashboard/driver/incidents" />

      {loading && !view ? <p className="text-sm text-white/60">{t("Chargement…")}</p> : null}
      {error && !view ? <GlassNotice tone="danger">{error}</GlassNotice> : null}

      {view && inc && (
        <>
          <GlassCard className="space-y-3 p-5">
            <p className="text-xs text-white/55">{formatDateTime(inc.incidentDateTime)} · {inc.vehicleRegistration ?? "-"}</p>
            {inc.description ? <p className="text-sm text-white/80">{inc.description}</p> : null}
            <div className="flex flex-wrap gap-2">
              <GlassBadge tone={INCIDENT_STATUS_TONE[status] ?? "neutral"}>{t(INCIDENT_STATUS_LABEL[status] ?? status)}</GlassBadge>
              <GlassBadge tone={inc.isCritical ? "danger" : "neutral"}>{codeLabel(inc.severity)}</GlassBadge>
              {view.vehicleImmobilized ? (
                <GlassBadge tone="danger"><Lock className="h-3 w-3" aria-hidden="true" /> {t("Véhicule immobilisé")}</GlassBadge>
              ) : null}
              {!view.vehicleDrivable ? <GlassBadge tone="warning">{t("Non roulant")}</GlassBadge> : null}
            </div>
          </GlassCard>

          {pending != null && !frozen ? (
            <GlassNotice tone="warning">
              <span className="flex items-start gap-2">
                <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-semibold">{t("Votre gestionnaire vous demande une information")}</span>
                  {pending ? <span className="block">{pending}</span> : null}
                  <span className="block text-xs opacity-80">{t("Répondez ci-dessous ou ajoutez une photo.")}</span>
                </span>
              </span>
            </GlassNotice>
          ) : null}

          <GlassCard className="p-5">
            {status === "CANCELLED" ? (
              <p className="flex items-center gap-2 text-sm text-white/80">
                <Ban className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("Dossier annulé")} : {view.details.cancelReason}
              </p>
            ) : (
              <ol className="space-y-3" aria-label={t("Étapes du dossier")}>
                {INCIDENT_STEPS.map((s, i) => (
                  <li key={s} className={cn("flex items-center gap-3 text-sm", i <= stepIndex ? "font-semibold text-[#F5F9FC]" : "text-white/50")}>
                    {i <= stepIndex
                      ? <CheckCircle2 className="h-5 w-5 text-[#6EE7B7]" aria-hidden="true" />
                      : <Circle className="h-5 w-5" aria-hidden="true" />}
                    {t(INCIDENT_STATUS_LABEL[s] ?? s)}
                  </li>
                ))}
              </ol>
            )}
            {inc.report ? <p className="mt-4 rounded-2xl bg-white/[0.06] p-3 text-sm text-white/80">{t("Résolution")} : {inc.report}</p> : null}
          </GlassCard>

          {!frozen ? (
            <section>
              <SectionTitle title={t("Écrire au gestionnaire")} />
              <GlassCard className="space-y-3 p-4">
                <textarea
                  aria-label={t("Votre message")}
                  className={glassTextareaClass}
                  placeholder={pending != null ? t("Votre réponse…") : t("Une précision sur l'incident…")}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <GlassButton icon={Send} disabled={busy || !message.trim()} onClick={() => void send()}>
                    {pending != null ? t("Envoyer la réponse") : t("Envoyer")}
                  </GlassButton>
                  <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" aria-label={t("Ajouter une photo ou une pièce")} onChange={(e) => void onAttach(e.target.files)} />
                  <GlassButton variant="secondary" icon={Camera} disabled={busy} onClick={() => fileRef.current?.click()}>
                    {t("Ajouter une photo")}
                  </GlassButton>
                </div>
                {actionError ? <GlassNotice tone="danger">{actionError}</GlassNotice> : null}
              </GlassCard>
            </section>
          ) : null}

          <section>
            <SectionTitle title={t("Historique")} />
            <GlassCard className="p-5">
              <ol className="space-y-4 border-l border-white/15 pl-4">
                {view.timeline.map((e, i) => (
                  <li key={`${e.at}-${i}`}>
                    <p className={cn("text-sm font-semibold text-[#F5F9FC]", e.type === "INFO_REQUESTED" && "text-[#FCD34D]")}>{t(incidentEventTitle(e))}</p>
                    <p className="text-xs text-white/50">{formatDateTime(e.at)}{e.actor ? ` · ${e.actor}` : ""}</p>
                    {e.note ? (
                      isIncidentMessage(e) ? (
                        <p className={cn("mt-1 rounded-2xl px-3 py-2 text-sm text-white/90", e.byDriver ? "bg-[#2696E4]/20" : "bg-white/[0.08]")}>{e.note}</p>
                      ) : (
                        <p className="text-xs text-white/60">{e.note}</p>
                      )
                    ) : null}
                  </li>
                ))}
              </ol>
            </GlassCard>
          </section>

          <section>
            <SectionTitle title={t("Photos et pièces")} />
            <GlassCard className="p-4">
              {view.attachments.length === 0 ? (
                <p className="text-sm text-white/60">{t("Aucune pièce pour l'instant.")}</p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {view.attachments.map((a) => <Thumb key={a.id} url={a.fileUrl} mime={a.mimeType} name={a.fileName} />)}
                </div>
              )}
            </GlassCard>
          </section>

          <section>
            <SectionTitle title={t("Faits")} />
            <GlassCard className="px-5 py-2">
              <Fact label={t("Lieu")} value={view.details.locationLabel} />
              <Fact
                label={t("Coordonnées GPS")}
                value={incidentCoords(inc) ? (
                  <a href={mapsHref(inc) ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#8CCBF5]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {incidentCoords(inc)}
                  </a>
                ) : null}
              />
              <Fact label={t("Déclaré par")} value={view.reportedByName ?? inc.reportedBy} />
              <Fact label={t("Responsable du dossier")} value={view.handlerName} />
              <Fact label={t("Trajet en cours")} value={view.tripCode} />
              <Fact label={t("Ordre de réparation")} value={view.details.maintenanceId ? t("Ouvert") : null} />
            </GlassCard>
          </section>
        </>
      )}
    </div>
  );
}
