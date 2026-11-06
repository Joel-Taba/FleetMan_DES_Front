"use client";

import { useState } from "react";
import { Archive, BellRing, Check, FileClock, Pencil, RefreshCw, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiQuery } from "@/hooks/use-api-query";
import {
  approveDocument,
  archiveDocument,
  fetchDocumentChecklist,
  fetchDocumentHistory,
  fetchTargetDocuments,
  rejectDocument,
  requestPersonDocument,
  type DocumentTargetKind,
} from "@/lib/api/manager";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import type { DriverDocumentResponse } from "@/lib/api/types/manager";
import { openSecureFile } from "@/lib/files/secure-file";
import { useLang } from "@/lib/i18n";
import { codeLabel } from "@/lib/labels";
import { DocumentEditDialog } from "./DocumentEditDialog";
import { DocumentPreviewCard, docTypeLabel, type DocumentPreview } from "./DocumentPreviewCard";
import { DocumentUploadDialog } from "./DocumentUploadDialog";

const STATE_VARIANT: Record<string, "success" | "warning" | "destructive" | "muted"> = {
  OK: "success",
  EXPIRING: "warning",
  PENDING: "warning",
  EXPIRED: "destructive",
  REJECTED: "destructive",
  MISSING: "muted",
};

const STATE_LABEL: Record<string, string> = {
  OK: "En règle",
  EXPIRING: "Expire bientôt",
  EXPIRED: "Expirée",
  PENDING: "À contrôler",
  REJECTED: "Rejetée",
  MISSING: "Manquante",
};

function toPreview(d: DriverDocumentResponse): DocumentPreview {
  return {
    id: d.id,
    docType: d.docType,
    docNumber: d.docNumber,
    fileUrl: d.fileUrl,
    fileMimeType: d.fileMimeType,
    fileOriginalName: d.fileOriginalName,
    status: d.status,
    expiryDate: d.expiryDate,
  };
}

function shortDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString() : "-";
}

/**
 * Dossier documentaire d'un véhicule, d'un chauffeur ou d'un gestionnaire : checklist des pièces,
 * dépôts à contrôler, pièces en vigueur, historique des versions.
 */
export function DocumentDossier({
  kind,
  targetId,
  canSubmit = false,
  canReview = false,
  title,
}: {
  kind: DocumentTargetKind;
  targetId: string;
  canSubmit?: boolean;
  canReview?: boolean;
  title?: string;
}) {
  const { t } = useLang();
  const { data: checklist, refetch: refetchChecklist } = useApiQuery(() => fetchDocumentChecklist(kind, targetId), [kind, targetId]);
  const { data: page, refetch: refetchDocs } = useApiQuery(() => fetchTargetDocuments(kind, targetId), [kind, targetId]);
  const [history, setHistory] = useState<DriverDocumentResponse[] | null>(null);
  const [editDoc, setEditDoc] = useState<DriverDocumentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Dépôt ou décision de l'autre rôle pendant que la page reste ouverte.
  useRefetchOnFocus(refetchChecklist, refetchDocs);
  const canRequest = canReview && (kind === "driver" || kind === "manager");

  const docs = page?.content ?? [];
  const waiting = docs.filter((d) => d.reviewStatus === "PENDING" || d.reviewStatus === "REJECTED");
  const inForce = docs.filter((d) => d.current);
  const blocking = (checklist ?? []).filter(
    (i) => i.mandatory && ["MISSING", "EXPIRED", "PENDING", "REJECTED"].includes(i.state)
  );

  function refresh() {
    refetchChecklist();
    refetchDocs();
  }

  async function act(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  function reject(d: DriverDocumentResponse) {
    const reason = window.prompt(t("Motif du rejet (il sera transmis au déposant)"));
    if (reason === null) return;
    if (!reason.trim()) {
      setError(t("Indiquez le motif."));
      return;
    }
    void act(() => rejectDocument(d.id, reason.trim()));
  }

  async function requestPiece(docType: string) {
    const message = window.prompt(t("Message pour la personne (facultatif)"));
    if (message === null) return;
    setError(null);
    setInfo(null);
    try {
      await requestPersonDocument(kind === "manager" ? "manager" : "driver", targetId, docType, message.trim() || null);
      setInfo(t("Demande envoyée : la personne est notifiée."));
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  function archive(d: DriverDocumentResponse) {
    const reason = window.prompt(t("Motif du retrait (la pièce reste dans l'historique)"));
    if (reason === null) return;
    if (!reason.trim()) {
      setError(t("Indiquez le motif."));
      return;
    }
    void act(() => archiveDocument(d.id, reason.trim()));
  }

  async function openHistory() {
    setError(null);
    try {
      setHistory(await fetchDocumentHistory(kind, targetId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  return (
    <Card className={blocking.length > 0 && kind !== "manager" ? "border-destructive/40" : undefined}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="text-base">{title ?? t("Dossier documentaire")}</CardTitle>
          {kind !== "manager" && (
            <p className={`text-xs ${blocking.length > 0 ? "text-destructive" : "text-muted-foreground"}`}>
              {blocking.length > 0
                ? t("Dossier incomplet : aucun nouveau trajet ni poste possible.")
                : t("Pièces obligatoires en règle.")}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="gap-2" onClick={() => void openHistory()}>
            <FileClock className="h-4 w-4" /> {t("Historique")}
          </Button>
          {canSubmit && <DocumentUploadDialog entityKind={kind} entityId={targetId} onUploaded={refresh} />}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {info ? <p className="text-sm text-success">{info}</p> : null}

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2">{t("Pièce")}</th>
                <th className="px-3 py-2">{t("Exigence")}</th>
                <th className="px-3 py-2">{t("État")}</th>
                <th className="px-3 py-2">{t("Expiration")}</th>
                {(canSubmit || canRequest) && <th className="px-3 py-2 text-right">{t("Actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {(checklist ?? []).map((item) => (
                <tr key={item.docType} className="border-t">
                  <td className="px-3 py-2 font-medium">{docTypeLabel(item.docType, t)}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {item.legal ? t("Légale") : item.mandatory ? t("Entreprise") : t("Facultative")}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={STATE_VARIANT[item.state] ?? "muted"}>{t(STATE_LABEL[item.state] ?? item.state)}</Badge>
                    {item.renewalPending && (
                      <span className="ml-2 text-xs text-muted-foreground">{t("Renouvellement à contrôler")}</span>
                    )}
                    {item.requestedAt && (
                      <span className="mt-1 flex items-center gap-1 text-xs text-warning" title={item.requestMessage ?? undefined}>
                        <BellRing className="h-3 w-3" />
                        {t("Demandée le")} {shortDate(item.requestedAt)}
                        {item.requestMessage ? ` : ${item.requestMessage}` : ""}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{shortDate(item.expiryDate)}</td>
                  {(canSubmit || canRequest) && (
                    <td className="px-3 py-2 text-right">
                      {canRequest && ["MISSING", "REJECTED", "EXPIRED", "EXPIRING"].includes(item.state) && !item.renewalPending && (
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => void requestPiece(item.docType)}>
                          <BellRing className="h-3.5 w-3.5" /> {item.requestedAt ? t("Relancer") : t("Demander")}
                        </Button>
                      )}
                      {canSubmit && item.state !== "PENDING" && !item.renewalPending && (
                        <DocumentUploadDialog
                          entityKind={kind}
                          entityId={targetId}
                          defaultDocType={item.docType}
                          onUploaded={refresh}
                          trigger={
                            <Button size="sm" variant="ghost" className="gap-1">
                              {item.state === "MISSING" || item.state === "REJECTED" ? (
                                <><Upload className="h-3.5 w-3.5" /> {t("Déposer")}</>
                              ) : (
                                <><RefreshCw className="h-3.5 w-3.5" /> {t("Renouveler")}</>
                              )}
                            </Button>
                          }
                        />
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {waiting.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t("Dépôts à traiter")}</h3>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {waiting.map((d) => (
                <div key={d.id} className="space-y-2">
                  <DocumentPreviewCard doc={toPreview(d)} readOnly />
                  {d.licenseCategories ? (
                    <p className="text-xs text-muted-foreground">{t("Catégories")} : {d.licenseCategories}</p>
                  ) : null}
                  {d.rejectionReason ? (
                    <p className="text-xs text-destructive">{t("Motif du rejet")} : {d.rejectionReason}</p>
                  ) : null}
                  {d.reviewStatus === "PENDING" && (
                    <div className="flex flex-wrap gap-2">
                      {canReview && (
                        <>
                          <Button size="sm" className="gap-1" onClick={() => void act(() => approveDocument(d.id))}>
                            <Check className="h-3.5 w-3.5" /> {t("Approuver")}
                          </Button>
                          <Button size="sm" variant="outline" className="gap-1" onClick={() => reject(d)}>
                            <X className="h-3.5 w-3.5" /> {t("Rejeter")}
                          </Button>
                        </>
                      )}
                      {canSubmit && (
                        <>
                          <Button size="sm" variant="ghost" className="gap-1" onClick={() => setEditDoc(d)}>
                            <Pencil className="h-3.5 w-3.5" /> {t("Corriger")}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void act(() => archiveDocument(d.id, t("Dépôt retiré")))}>
                            {t("Retirer")}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {inForce.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{t("Pièces en vigueur")}</h3>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {inForce.map((d) => (
                <div key={d.id} className="space-y-2">
                  <DocumentPreviewCard doc={toPreview(d)} readOnly />
                  {canReview && (
                    <Button size="sm" variant="ghost" className="gap-1 text-muted-foreground" onClick={() => archive(d)}>
                      <Archive className="h-3.5 w-3.5" /> {t("Retirer du dossier")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </CardContent>

      <Dialog open={history !== null} onOpenChange={(o) => !o && setHistory(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{t("Historique du dossier")}</DialogTitle></DialogHeader>
          {(history ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Aucun document.")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {(history ?? []).map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <span className="min-w-0">
                    <span className="font-medium">{docTypeLabel(d.docType, t)}</span>
                    <span className="text-muted-foreground"> · v{d.version} · {shortDate(d.createdAt)}</span>
                    {d.rejectionReason ? <span className="block text-xs text-destructive">{d.rejectionReason}</span> : null}
                    {d.archiveReason ? <span className="block text-xs text-muted-foreground">{d.archiveReason}</span> : null}
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge variant="outline">{codeLabel(d.status)}</Badge>
                    <Button size="sm" variant="ghost" onClick={() => void openSecureFile(d.fileUrl).catch(() => undefined)}>
                      {t("Ouvrir")}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      {editDoc && (
        <DocumentEditDialog
          entityKind={kind}
          document={toPreview(editDoc)}
          licenseCategories={editDoc.licenseCategories}
          issuer={editDoc.issuer}
          issueDate={editDoc.issueDate}
          notes={editDoc.notes}
          open
          onOpenChange={(o) => !o && setEditDoc(null)}
          onUpdated={refresh}
        />
      )}
    </Card>
  );
}
