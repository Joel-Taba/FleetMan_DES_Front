"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Ban, Camera, CheckCircle2, Circle, ExternalLink, FileText, HelpCircle, Loader2, Lock, LockOpen, MapPin, MessageSquare,
  Plus, RefreshCw, Send, Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataGate } from "../DataGate";
import { LicensePlate } from "../LicensePlate";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  addIncidentAttachment,
  addIncidentCost,
  approveExpense,
  commentIncident,
  createIncidentRepairOrder,
  fetchIncidentCase,
  rejectExpense,
  setIncidentImmobilization,
  transitionIncident,
  updateIncidentCase,
  uploadDocumentFile,
} from "@/lib/api/manager";
import type { IncidentCase } from "@/lib/api/types/manager";
import { formatDateTime } from "@/lib/api/mappers/manager";
import { validateDocumentFile } from "@/lib/documents";
import { openSecureFile, useSecureFile } from "@/lib/files/secure-file";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { INCIDENT_STATUS_LABEL, INCIDENT_STEPS as STEPS, incidentCoords, incidentEventTitle, isIncidentMessage, mapsHref } from "@/lib/incidents";

const money = (v: number | null | undefined) => (v == null ? "-" : `${Number(v).toLocaleString()} XAF`);
const NATURES = ["REPAIR", "TOWING", "THIRD_PARTY", "FINE", "OTHER"];
const INSURANCE = ["NONE", "DECLARED", "IN_PROGRESS", "ACCEPTED", "REFUSED"];
const RESPONSIBILITY = ["DRIVER", "THIRD_PARTY", "NONE"];
const LABEL: Record<string, string> = {
  NONE: "Aucune", DECLARED: "Déclaré", IN_PROGRESS: "En cours", ACCEPTED: "Accepté", REFUSED: "Refusé",
  DRIVER: "Chauffeur", THIRD_PARTY: "Tiers", UNDETERMINED: "À établir",
  REPAIR: "Réparation", TOWING: "Remorquage", FINE: "Amende", OTHER: "Autre",
};
const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value || "-"}</p>
    </div>
  );
}

function AttachmentThumb({ url, mime, name }: { url: string; mime: string | null; name: string | null }) {
  const isImage = (mime ?? "").startsWith("image/");
  const { src, loading } = useSecureFile(isImage ? url : null);
  return (
    <button
      type="button"
      className="group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border bg-muted/40"
      onClick={() => void openSecureFile(url).catch(() => undefined)}
      title={name ?? undefined}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : isImage && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name ?? ""} className="h-full w-full object-cover" />
      ) : (
        <FileText className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Dossier d'un incident. Le gestionnaire l'instruit et échange avec le chauffeur (message, demande
 * d'information) ; l'administrateur le suit en lecture (canManage=false).
 */
export function IncidentDetail({ id, canManage, backHref }: { id: string; canManage: boolean; backHref: string }) {
  const { t } = useLang();
  const { data: loaded, loading, error, refetch } = useApiQuery(() => fetchIncidentCase(id), [id]);
  const [message, setMessage] = useState("");
  const [view, setView] = useState<IncidentCase | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [costOpen, setCostOpen] = useState(false);
  const [cost, setCost] = useState({ nature: "REPAIR", amount: "", description: "" });
  const [ackHandler, setAckHandler] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const costFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (loaded) adopt(loaded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // Les réponses et pièces du chauffeur arrivent sans recharger la page.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refetch();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refetch]);

  async function send(requestInfo: boolean) {
    const text = message.trim();
    if (!text) {
      setActionError(t("Écrivez votre message."));
      return;
    }
    const ok = await act(() => commentIncident(id, text, requestInfo));
    if (ok) setMessage("");
  }

  function adopt(next: IncidentCase) {
    setView(next);
    const d = next.details;
    setForm({
      thirdPartyName: d.thirdPartyName ?? "",
      thirdPartyPlate: d.thirdPartyPlate ?? "",
      thirdPartyInsurer: d.thirdPartyInsurer ?? "",
      thirdPartyContact: d.thirdPartyContact ?? "",
      estimatedCost: d.estimatedCost != null ? String(d.estimatedCost) : "",
      insuranceStatus: d.insuranceStatus ?? "NONE",
      insurerName: d.insurerName ?? "",
      refundAmount: d.refundAmount != null ? String(d.refundAmount) : "",
      refundDate: d.refundDate ?? "",
      policeReportNumber: next.incident.policeReportNumber ?? "",
      insuranceClaimNumber: next.incident.insuranceClaimNumber ?? "",
      rootCause: d.rootCause ?? "",
      correctiveAction: d.correctiveAction ?? "",
      responsibility: d.responsibility === "UNDETERMINED" ? "" : d.responsibility,
    });
  }

  async function act(action: () => Promise<IncidentCase | void>) {
    setBusy(true);
    setActionError(null);
    try {
      const next = await action();
      if (next) adopt(next);
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function askReason(question: string) {
    const reason = window.prompt(question);
    if (reason === null) return null;
    if (!reason.trim()) {
      setActionError(t("Indiquez le motif."));
      return null;
    }
    return reason.trim();
  }

  async function saveCase() {
    const body: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(form)) {
      if (v === "") continue;
      body[k] = ["estimatedCost", "refundAmount"].includes(k) ? Number(v) : v;
    }
    await act(() => updateIncidentCase(id, body));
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

  async function submitCost(e: React.FormEvent) {
    e.preventDefault();
    const file = costFileRef.current?.files?.[0];
    if (!file) {
      setActionError(t("Joignez le justificatif."));
      return;
    }
    const ok = await act(async () => {
      const up = await uploadDocumentFile(file);
      return addIncidentCost(id, {
        nature: cost.nature,
        amount: Number(cost.amount),
        description: cost.description || undefined,
        receiptUrl: up.fileUrl,
        receiptName: up.originalName,
        receiptMime: up.mimeType,
      });
    });
    if (ok) {
      setCostOpen(false);
      setCost({ nature: "REPAIR", amount: "", description: "" });
    }
  }

  async function submitClose(e: React.FormEvent) {
    e.preventDefault();
    const ok = await act(() => transitionIncident(id, {
      status: "CLOSED",
      rootCause: form.rootCause || undefined,
      correctiveAction: form.correctiveAction || undefined,
      responsibility: form.responsibility || undefined,
    }));
    if (ok) setCloseOpen(false);
  }

  const inc = view?.incident;
  const d = view?.details;
  const status = inc?.status ?? "";
  const frozen = status === "CLOSED" || status === "CANCELLED";
  const stepIndex = STEPS.indexOf(status);
  const manage = canManage && !frozen;
  const field = (key: string, label: string, type = "text") => (
    <div className="space-y-1">
      <Label htmlFor={`f-${key}`}>{label}</Label>
      <Input
        id={`f-${key}`}
        type={type}
        disabled={!manage}
        value={form[key] ?? ""}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> {t("Incidents")}
      </Link>
      <DataGate loading={loading && !view} error={error}>
        {view && inc && d && (
          <>
            <Card className={inc.isCritical ? "border-destructive/40" : undefined}>
              <CardContent className="space-y-4 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-muted-foreground">{formatDateTime(inc.incidentDateTime)}</p>
                    <h1 className="font-display text-2xl font-bold">{codeLabel(inc.type)}</h1>
                    <p className="mt-1 max-w-2xl text-sm">{inc.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <LicensePlate plate={inc.vehicleRegistration ?? "-"} />
                    <Badge variant={inc.isCritical ? "destructive" : "muted"}>{codeLabel(inc.severity)}</Badge>
                    <Badge variant="outline">{t(INCIDENT_STATUS_LABEL[status] ?? status)}</Badge>
                    {!view.vehicleDrivable && <Badge variant="warning">{t("Non roulant")}</Badge>}
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={t("Actualiser")} onClick={() => void refetch()}>
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                    {view.vehicleImmobilized && (
                      <Badge variant="destructive" className="gap-1"><Lock className="h-3 w-3" aria-hidden="true" /> {t("Véhicule immobilisé")}</Badge>
                    )}
                  </div>
                </div>

                {status === "CANCELLED" ? (
                  <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm">
                    <Ban className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("Dossier annulé")} : {d.cancelReason}
                  </p>
                ) : (
                  <ol className="flex flex-wrap gap-x-5 gap-y-2" aria-label={t("Étapes du dossier")}>
                    {STEPS.map((s, i) => (
                      <li key={s} className={cn("flex items-center gap-1.5 text-sm", i <= stepIndex ? "font-medium" : "text-muted-foreground")}>
                        {i <= stepIndex
                          ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
                          : <Circle className="h-4 w-4" aria-hidden="true" />}
                        {t(INCIDENT_STATUS_LABEL[s] ?? s)}
                      </li>
                    ))}
                  </ol>
                )}

                {actionError ? <p className="text-sm text-destructive" role="alert">{actionError}</p> : null}

                {manage && (
                  <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    {status === "REPORTED" && (
                      <>
                        <select
                          aria-label={t("Responsable du dossier")}
                          className={cn(selectClass, "w-52")}
                          value={ackHandler}
                          onChange={(e) => setAckHandler(e.target.value)}
                        >
                          <option value="">{t("Moi-même")}</option>
                          {view.handlers.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                        </select>
                        <Button disabled={busy} onClick={() => void act(() => transitionIncident(id, { status: "ACKNOWLEDGED", handlerId: ackHandler || undefined }))}>
                          {t("Prendre en charge")}
                        </Button>
                      </>
                    )}
                    {status === "ACKNOWLEDGED" && (
                      <Button disabled={busy} onClick={() => void act(() => transitionIncident(id, { status: "UNDER_INVESTIGATION" }))}>{t("Démarrer le traitement")}</Button>
                    )}
                    {status === "UNDER_INVESTIGATION" && (
                      <Button
                        disabled={busy}
                        onClick={() => {
                          const report = window.prompt(t("Résumé de la résolution"));
                          if (report !== null) void act(() => transitionIncident(id, { status: "RESOLVED", report: report || undefined }));
                        }}
                      >
                        {t("Marquer résolu")}
                      </Button>
                    )}
                    {status === "RESOLVED" && (
                      <>
                        <Button disabled={busy} onClick={() => setCloseOpen(true)}>{t("Clôturer le dossier")}</Button>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            const note = askReason(t("Pourquoi rouvrir ce dossier ?"));
                            if (note) void act(() => transitionIncident(id, { status: "UNDER_INVESTIGATION", note }));
                          }}
                        >
                          {t("Rouvrir")}
                        </Button>
                      </>
                    )}
                    {inc.isOpen && (
                      <>
                        <Button
                          variant="outline"
                          className="gap-1"
                          disabled={busy}
                          onClick={() => {
                            const release = view.vehicleImmobilized;
                            const reason = askReason(release ? t("Motif de la remise en service") : t("Motif de l'immobilisation"));
                            if (reason) void act(() => setIncidentImmobilization(id, !release, reason));
                          }}
                        >
                          {view.vehicleImmobilized
                            ? <><LockOpen className="h-4 w-4" aria-hidden="true" /> {t("Libérer le véhicule")}</>
                            : <><Lock className="h-4 w-4" aria-hidden="true" /> {t("Immobiliser le véhicule")}</>}
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            const note = askReason(t("Motif de l'annulation (le dossier reste dans l'historique)"));
                            if (note) void act(() => transitionIncident(id, { status: "CANCELLED", note }));
                          }}
                        >
                          {t("Annuler le dossier")}
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {view.pendingInfoRequest != null && !frozen && (
                  <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                    <span>{t("En attente de la réponse du chauffeur")}{view.pendingInfoRequest ? ` : ${view.pendingInfoRequest}` : ""}</span>
                  </div>
                )}

                {canManage && status === "RESOLVED" && view.closureGaps.length > 0 && (
                  <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                    <span>{t("Pour clôturer, il manque")} : {view.closureGaps.join(", ")}.</span>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base">{t("Faits")}</CardTitle></CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-3">
                    <Fact label={t("Lieu")} value={d.locationLabel} />
                    <Fact
                      label={t("Coordonnées GPS")}
                      value={incidentCoords(inc) ? (
                        <a href={mapsHref(inc) ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {incidentCoords(inc)}
                        </a>
                      ) : null}
                    />
                    <Fact label={t("Chauffeur")} value={inc.driverFullName} />
                    <Fact label={t("Déclaré par")} value={view.reportedByName ?? inc.reportedBy} />
                    <Fact label={t("Responsable du dossier")} value={view.handlerName} />
                    <Fact label={t("Trajet en cours")} value={view.tripCode} />
                    <Fact label={t("Véhicule")} value={view.vehicleDrivable ? t("Roulant") : t("Non roulant")} />
                    <Fact label={t("Blessés")} value={d.injuries ? (d.injuriesCount ?? t("Oui")) : t("Non")} />
                    <Fact label={t("Responsabilité")} value={t(LABEL[d.responsibility] ?? d.responsibility)} />
                    {d.maintenanceId ? (
                      <Fact label={t("Ordre de réparation")} value={<span className="inline-flex items-center gap-1"><Wrench className="h-3.5 w-3.5" aria-hidden="true" /> {t("Ouvert")}</span>} />
                    ) : null}
                    {inc.report ? <div className="sm:col-span-3"><Fact label={t("Résolution")} value={inc.report} /></div> : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base">{t("Instruction")}</CardTitle></CardHeader>
                  <CardContent className="space-y-5">
                    {(d.thirdPartyInvolved || inc.type === "ACCIDENT") && (
                      <section className="grid gap-3 sm:grid-cols-2">
                        <h3 className="text-sm font-semibold sm:col-span-2">{t("Tiers")}</h3>
                        {field("thirdPartyName", t("Nom du tiers"))}
                        {field("thirdPartyPlate", t("Immatriculation"))}
                        {field("thirdPartyInsurer", t("Son assureur"))}
                        {field("thirdPartyContact", t("Son contact"))}
                      </section>
                    )}
                    <section className="grid gap-3 sm:grid-cols-2">
                      <h3 className="text-sm font-semibold sm:col-span-2">{t("Autorités et assurance")}</h3>
                      {field("policeReportNumber", inc.type === "THEFT" ? t("Numéro de plainte") : t("Constat ou procès-verbal"))}
                      <div className="space-y-1">
                        <Label htmlFor="f-insurance">{t("Assurance")}</Label>
                        <select
                          id="f-insurance"
                          disabled={!manage}
                          className={selectClass}
                          value={form.insuranceStatus ?? "NONE"}
                          onChange={(e) => setForm((f) => ({ ...f, insuranceStatus: e.target.value }))}
                        >
                          {INSURANCE.map((v) => <option key={v} value={v}>{t(LABEL[v])}</option>)}
                        </select>
                      </div>
                      {field("insurerName", t("Assureur"))}
                      {field("insuranceClaimNumber", t("Numéro de déclaration"))}
                      {field("refundAmount", t("Remboursement reçu (XAF)"), "number")}
                      {field("refundDate", t("Date du remboursement"), "date")}
                    </section>
                    {manage && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" disabled={busy} onClick={() => void saveCase()}>{t("Enregistrer")}</Button>
                        {!d.maintenanceId && (
                          <Button size="sm" variant="outline" className="gap-1" disabled={busy} onClick={() => void act(() => createIncidentRepairOrder(id))}>
                            <Wrench className="h-4 w-4" aria-hidden="true" /> {t("Ouvrir un ordre de réparation")}
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                    <CardTitle className="text-base">{t("Coûts")}</CardTitle>
                    {manage && (
                      <Button size="sm" variant="outline" className="gap-1" onClick={() => setCostOpen(true)}>
                        <Plus className="h-4 w-4" aria-hidden="true" /> {t("Ajouter un coût")}
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-4">
                      <Fact label={t("Estimé")} value={money(d.estimatedCost)} />
                      <Fact label={t("Réel approuvé")} value={money(view.approvedCosts)} />
                      <Fact label={t("Remboursé")} value={money(d.refundAmount)} />
                      <Fact label={t("Coût net")} value={money(view.netCost)} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("L'estimation et le remboursement ne touchent pas le budget : seuls les coûts réels approuvés y sont imputés.")}
                    </p>
                    {view.costs.length > 0 && (
                      <ul className="divide-y rounded-lg border text-sm">
                        {view.costs.map((c) => (
                          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                            <span className="min-w-0">
                              <span className="font-medium">{c.description}</span>
                              {c.rejectionReason ? <span className="block text-xs text-destructive">{c.rejectionReason}</span> : null}
                            </span>
                            <span className="flex items-center gap-2">
                              <span className="font-medium tabular-nums">{money(c.amount)}</span>
                              <Badge variant={c.status === "APPROVED" ? "success" : c.status === "REJECTED" ? "destructive" : "warning"}>{codeLabel(c.status)}</Badge>
                              {c.receiptUrl && (
                                <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={t("Ouvrir le justificatif")} onClick={() => void openSecureFile(c.receiptUrl).catch(() => undefined)}>
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {c.status === "PENDING" && c.approvalLevel === "ADMIN" && (
                                <span className="text-xs text-muted-foreground">{t("À valider par l'administrateur")}</span>
                              )}
                              {manage && c.status === "PENDING" && c.approvalLevel !== "ADMIN" && (
                                <>
                                  <Button size="sm" disabled={busy} onClick={() => void act(async () => { await approveExpense(c.id); return fetchIncidentCase(id); })}>{t("Approuver")}</Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => {
                                      const reason = askReason(t("Motif du rejet"));
                                      if (reason) void act(async () => { await rejectExpense(c.id, reason); return fetchIncidentCase(id); });
                                    }}
                                  >
                                    {t("Rejeter")}
                                  </Button>
                                </>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                    <CardTitle className="text-base">{t("Photos et pièces")}</CardTitle>
                    {!frozen && (
                      <>
                        <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" aria-label={t("Ajouter une photo ou une pièce")} onChange={(e) => void onAttach(e.target.files)} />
                        <Button size="sm" variant="outline" className="gap-1" disabled={busy} onClick={() => fileRef.current?.click()}>
                          <Camera className="h-4 w-4" aria-hidden="true" /> {t("Ajouter")}
                        </Button>
                      </>
                    )}
                  </CardHeader>
                  <CardContent>
                    {view.attachments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("Aucune pièce pour l'instant.")}</p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {view.attachments.map((a) => <AttachmentThumb key={a.id} url={a.fileUrl} mime={a.mimeType} name={a.fileName} />)}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {canManage && !frozen && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-base"><MessageSquare className="h-4 w-4" aria-hidden="true" /> {t("Échanger avec le chauffeur")}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <textarea
                        aria-label={t("Votre message")}
                        rows={3}
                        className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                        placeholder={t("Message ou question au chauffeur…")}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" className="gap-1" disabled={busy || !message.trim()} onClick={() => void send(false)}>
                          <Send className="h-4 w-4" aria-hidden="true" /> {t("Envoyer")}
                        </Button>
                        <Button size="sm" variant="outline" className="gap-1" disabled={busy || !message.trim()} onClick={() => void send(true)}>
                          <HelpCircle className="h-4 w-4" aria-hidden="true" /> {t("Demander une information")}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">{t("Le chauffeur est notifié et répond depuis son application.")}</p>
                    </CardContent>
                  </Card>
                )}

                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base">{t("Historique")}</CardTitle></CardHeader>
                  <CardContent>
                    <ol className="space-y-3 border-l pl-4 text-sm">
                      {view.timeline.map((e, i) => (
                        <li key={`${e.at}-${i}`}>
                          <p className={cn("font-medium", e.type === "INFO_REQUESTED" && "text-warning")}>{t(incidentEventTitle(e))}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateTime(e.at)}{e.actor ? ` · ${e.actor}` : ""}
                          </p>
                          {e.note ? (
                            isIncidentMessage(e) ? (
                              <p className={cn("mt-1 rounded-lg px-3 py-2 text-sm", e.byDriver ? "bg-primary/10" : "bg-muted")}>{e.note}</p>
                            ) : (
                              <p className="text-xs text-muted-foreground">{e.note}</p>
                            )
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </CardContent>
                </Card>
              </div>
            </div>

            <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader><DialogTitle>{t("Clôturer le dossier")}</DialogTitle></DialogHeader>
                <form className="space-y-4" onSubmit={(e) => void submitClose(e)}>
                  {field("rootCause", t("Cause de l'incident *"))}
                  {field("correctiveAction", t("Action corrective *"))}
                  <div className="space-y-1">
                    <Label htmlFor="f-responsibility">{t("Responsabilité *")}</Label>
                    <select
                      id="f-responsibility"
                      required
                      className={selectClass}
                      value={form.responsibility ?? ""}
                      onChange={(e) => setForm((f) => ({ ...f, responsibility: e.target.value }))}
                    >
                      <option value="">{t("Choisir…")}</option>
                      {RESPONSIBILITY.map((v) => <option key={v} value={v}>{t(LABEL[v])}</option>)}
                    </select>
                    <p className="text-xs text-muted-foreground">{t("Seule une responsabilité du chauffeur pèse sur son score.")}</p>
                  </div>
                  {actionError ? <p className="text-sm text-destructive" role="alert">{actionError}</p> : null}
                  <DialogFooter>
                    <Button type="button" variant="secondary" onClick={() => setCloseOpen(false)}>{t("Annuler")}</Button>
                    <Button type="submit" disabled={busy}>{t("Clôturer")}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={costOpen} onOpenChange={setCostOpen}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{t("Ajouter un coût réel")}</DialogTitle></DialogHeader>
                <form className="space-y-4" onSubmit={(e) => void submitCost(e)}>
                  <div className="space-y-1">
                    <Label htmlFor="c-nature">{t("Nature")}</Label>
                    <select id="c-nature" className={selectClass} value={cost.nature} onChange={(e) => setCost((c) => ({ ...c, nature: e.target.value }))}>
                      {NATURES.map((v) => <option key={v} value={v}>{v === "THIRD_PARTY" ? t("Indemnisation d'un tiers") : t(LABEL[v])}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="c-amount">{t("Montant (XAF) *")}</Label>
                    <Input id="c-amount" required type="number" min={1} value={cost.amount} onChange={(e) => setCost((c) => ({ ...c, amount: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="c-description">{t("Description")}</Label>
                    <Input id="c-description" value={cost.description} onChange={(e) => setCost((c) => ({ ...c, description: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="c-file">{t("Facture ou devis *")}</Label>
                    <Input id="c-file" ref={costFileRef} required type="file" accept="image/*,application/pdf" />
                  </div>
                  <p className="text-xs text-muted-foreground">{t("Le coût passe en dépense à approuver ; le budget n'est touché qu'à l'approbation.")}</p>
                  {actionError ? <p className="text-sm text-destructive" role="alert">{actionError}</p> : null}
                  <DialogFooter>
                    <Button type="button" variant="secondary" onClick={() => setCostOpen(false)}>{t("Annuler")}</Button>
                    <Button type="submit" disabled={busy}>{t("Ajouter")}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </>
        )}
      </DataGate>
    </div>
  );
}
