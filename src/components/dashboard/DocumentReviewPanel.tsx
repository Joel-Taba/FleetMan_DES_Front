"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, BellRing, Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/hooks/use-api-query";
import { useFleetScope } from "@/lib/fleets/scope";
import { useManagerDrivers, useManagerVehicles } from "@/lib/offline/hooks/useManagerResources";
import {
  approveDocument,
  fetchComplianceReport,
  fetchExpiredDocuments,
  fetchExpiringDocuments,
  fetchMissingDocuments,
  fetchPendingDocuments,
  rejectDocument,
  requestPersonDocument,
} from "@/lib/api/manager";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DataGate } from "./DataGate";
import { DocumentPreviewCard, docTypeLabel } from "./DocumentPreviewCard";

const STATE_LABEL: Record<string, string> = {
  MISSING: "Manquante",
  PENDING: "À contrôler",
  REJECTED: "Rejetée",
};

/**
 * Centre de contrôle documentaire, commun au gestionnaire et à l'administrateur : taux calculé
 * sur les pièces exigées, file de contrôle, pièces manquantes, échéances.
 */
export function DocumentReviewPanel({ basePath }: { basePath: "manager" | "admin" }) {
  const { t } = useLang();
  const { data: report, loading, error, refetch: refetchReport } = useApiQuery(fetchComplianceReport, []);
  const { data: pending, refetch: refetchPending } = useApiQuery(fetchPendingDocuments, []);
  const { data: missing, refetch: refetchMissing } = useApiQuery(fetchMissingDocuments, []);
  const { data: expiringPage } = useApiQuery(() => fetchExpiringDocuments(30, 0, 50), []);
  const { data: expiredPage } = useApiQuery(() => fetchExpiredDocuments(0, 50), []);
  // Gestionnaire : la flotte de travail limite les pièces aux véhicules et chauffeurs de cette flotte.
  const { fleetId: scopeFleet } = useFleetScope();
  const { data: scopeVehicles } = useManagerVehicles();
  const { data: scopeDrivers } = useManagerDrivers();
  const fleetOfTarget = useMemo(() => {
    const m = new Map<string, string | null | undefined>();
    (scopeVehicles ?? []).forEach((v) => m.set(v.id, v.fleetId));
    (scopeDrivers ?? []).forEach((d) => m.set(d.userId, d.fleetId));
    return m;
  }, [scopeVehicles, scopeDrivers]);
  const inScope = (targetType: string | null | undefined, targetId: string | null | undefined) =>
    basePath !== "manager" || !scopeFleet || targetType === "MANAGER" || fleetOfTarget.get(targetId ?? "") === scopeFleet;
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  // Nouveaux dépôts arrivés pendant que la file reste ouverte.
  useRefetchOnFocus(refetchPending, refetchMissing, refetchReport);

  async function requestPiece(entityType: string, entityId: string, docType: string) {
    const message = window.prompt(t("Message pour la personne (facultatif)"));
    if (message === null) return;
    setActionError(null);
    setActionInfo(null);
    try {
      await requestPersonDocument(entityType === "MANAGER" ? "manager" : "driver", entityId, docType, message.trim() || null);
      setActionInfo(t("Demande envoyée : la personne est notifiée."));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  function entityHref(type: string, id: string) {
    if (type === "VEHICLE") return basePath === "manager" ? `/dashboard/manager/vehicles/${id}` : null;
    if (type === "DRIVER") return basePath === "manager" ? `/dashboard/manager/drivers/${id}` : null;
    return basePath === "admin" ? `/dashboard/admin/managers/${id}` : null;
  }

  function entity(type: string, id: string, name?: string | null) {
    const href = entityHref(type, id);
    const label = name || "-";
    return href ? <Link href={href} className="text-primary hover:underline">{label}</Link> : <span>{label}</span>;
  }

  async function act(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      refetchPending();
      refetchMissing();
      refetchReport();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  function reject(id: string) {
    const reason = window.prompt(t("Motif du rejet (il sera transmis au déposant)"));
    if (!reason?.trim()) return;
    void act(() => rejectDocument(id, reason.trim()));
  }

  const score = Math.round(report?.complianceRate ?? 0);
  const scoreColor = score >= 90 ? "text-success" : score >= 70 ? "text-warning" : "text-destructive";
  const expiring = (expiringPage?.content ?? []).filter((i) => inScope(i.entityType, i.entityId));
  const expired = (expiredPage?.content ?? []).filter((i) => inScope(i.entityType, i.entityId));
  const pendingShown = (pending ?? []).filter((d) => inScope(d.targetType, d.targetId));
  const missingShown = (missing ?? []).filter((m) => inScope(m.entityType, m.entityId));
  const stats = report
    ? [
        { label: t("Pièces exigées"), value: report.totalDocuments, className: "" },
        { label: t("Valides"), value: report.validDocuments + report.expiringSoonDocuments, className: "text-success" },
        { label: t("Manquantes"), value: report.missingDocuments ?? 0, className: "text-destructive" },
        { label: t("À contrôler"), value: report.pendingDocuments ?? 0, className: "text-warning" },
        { label: t("Expirées"), value: report.expiredDocuments, className: "text-destructive" },
      ]
    : [];

  return (
    <div>
      <DataGate loading={loading} error={error}>
        {report && (
          <div className="mb-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <Card className="sm:col-span-3 lg:col-span-1">
              <CardContent className="flex flex-col items-center p-6 text-center">
                <p className={cn("font-display text-4xl font-bold", scoreColor)}>{score}%</p>
                <p className="text-sm text-muted-foreground">{t("Conformité globale")}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {report.compliantTargets ?? 0}/{report.totalTargets ?? 0} {t("dossiers en règle")}
                </p>
              </CardContent>
            </Card>
            {stats.map((s) => (
              <Card key={s.label}>
                <CardContent className="p-4 text-center">
                  <p className={cn("text-2xl font-bold", s.className)}>{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </DataGate>

      {actionError ? <p className="mb-4 text-sm text-destructive">{actionError}</p> : null}
      {actionInfo ? <p className="mb-4 text-sm text-success">{actionInfo}</p> : null}

      <Tabs defaultValue="pending">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="pending">{t("À contrôler")} ({pendingShown.length})</TabsTrigger>
          <TabsTrigger value="missing">{t("Manquantes")} ({missingShown.length})</TabsTrigger>
          <TabsTrigger value="expiring">{t("Expirent sous 30 jours")} ({expiring.length})</TabsTrigger>
          <TabsTrigger value="expired">{t("Expirées")} ({expired.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          {pendingShown.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              {t("Aucune pièce à contrôler.")}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pendingShown.map((d) => (
                <div key={d.id} className="space-y-2">
                  <DocumentPreviewCard
                    doc={{
                      id: d.id,
                      docType: d.docType,
                      docNumber: d.docNumber,
                      fileUrl: d.fileUrl,
                      fileMimeType: d.fileMimeType,
                      fileOriginalName: d.fileOriginalName,
                      status: d.status,
                      expiryDate: d.expiryDate,
                    }}
                    readOnly
                  />
                  <p className="text-sm">{entity(d.targetType ?? "", d.targetId ?? "", d.targetName)}</p>
                  {d.licenseCategories ? (
                    <p className="text-xs text-muted-foreground">{t("Catégories")} : {d.licenseCategories}</p>
                  ) : null}
                  <div className="flex gap-2">
                    <Button size="sm" className="gap-1" onClick={() => void act(() => approveDocument(d.id))}>
                      <Check className="h-3.5 w-3.5" /> {t("Approuver")}
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => reject(d.id)}>
                      <X className="h-3.5 w-3.5" /> {t("Rejeter")}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="missing">
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3">{t("Véhicule ou personne")}</th>
                  <th className="px-4 py-3">{t("Pièce")}</th>
                  <th className="px-4 py-3">{t("État")}</th>
                  <th className="px-4 py-3 text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {missingShown.map((m) => (
                  <tr key={`${m.entityId}-${m.docType}`} className="border-t">
                    <td className="px-4 py-2">{entity(m.entityType, m.entityId, m.entityName)}</td>
                    <td className="px-4 py-2">{docTypeLabel(m.docType, t)}</td>
                    <td className="px-4 py-2">
                      <Badge variant={m.state === "REJECTED" ? "destructive" : m.state === "PENDING" ? "warning" : "muted"}>
                        {t(STATE_LABEL[m.state] ?? m.state)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {(m.entityType === "DRIVER" || m.entityType === "MANAGER") && (
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => void requestPiece(m.entityType, m.entityId, m.docType)}>
                          <BellRing className="h-3.5 w-3.5" /> {t("Demander")}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {missingShown.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">{t("Aucune pièce manquante.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {([["expiring", expiring], ["expired", expired]] as const).map(([value, items]) => (
          <TabsContent key={value} value={value}>
            <Card className={value === "expired" ? "border-destructive/30" : undefined}>
              <CardContent className="p-4">
                {items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("Aucun document.")}</p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li key={item.documentId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2 truncate">
                          {value === "expired" && <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />}
                          {docTypeLabel(item.docType, t)} · {entity(item.entityType, item.entityId, item.entityName)}
                        </span>
                        <Badge variant={value === "expired" ? "destructive" : "warning"} className="shrink-0">
                          {new Date(item.expiryDate).toLocaleDateString()}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
