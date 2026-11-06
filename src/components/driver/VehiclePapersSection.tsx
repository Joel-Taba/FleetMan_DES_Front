"use client";

import { useState } from "react";
import { Car, Download, FileText, ImageIcon, Loader2, Printer } from "lucide-react";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchVehiclePapersInForce, type OperatedVehicle, type OperatedVehicleReason } from "@/lib/api/driver-vehicles";
import type { VehicleDocumentResponse } from "@/lib/api/types/manager";
import { docTypeLabel } from "@/components/dashboard/DocumentPreviewCard";
import {
  exportPaperToPdf,
  exportVehiclePapersToPdf,
  isImagePaper,
  type ExportablePaper,
} from "@/lib/documents/export-pdf";
import { useLang } from "@/lib/i18n";
import { useRefetchOnFocus } from "@/lib/workforce/useRefetchOnFocus";
import { cn } from "@/lib/utils";

const REASON_LABEL: Record<OperatedVehicleReason, string> = {
  REGULAR: "Véhicule attitré",
  TRIP: "Trajet en cours",
  SHIFT: "Poste du jour",
};

const STATUS: Record<string, { label: string; className: string }> = {
  VALID: { label: "Valide", className: "border-success/30 bg-success/15 text-success" },
  EXPIRING_SOON: { label: "Expire bientôt", className: "border-warning/30 bg-warning/15 text-warning" },
  EXPIRED: { label: "Expirée", className: "border-destructive/35 bg-destructive/15 text-destructive" },
};

function statusOf(d: VehicleDocumentResponse) {
  return STATUS[d.status] ?? { label: d.status, className: "border-border bg-muted text-muted-foreground" };
}

function shortDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString() : "-";
}

const buttonClass =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border bg-muted px-4 text-xs font-medium text-foreground transition hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50";

/** Papiers en vigueur d'un véhicule exploité par le chauffeur, exportables pour impression. */
export function VehiclePapersSection({ vehicle }: { vehicle: OperatedVehicle }) {
  const { t } = useLang();
  const { data, loading, error, refetch } = useApiQuery(() => fetchVehiclePapersInForce(vehicle.vehicleId), [vehicle.vehicleId]);
  useRefetchOnFocus(refetch);
  const [busy, setBusy] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const docs = data ?? [];
  const target = { licensePlate: vehicle.licensePlate, label: vehicle.label };

  function toPaper(d: VehicleDocumentResponse): ExportablePaper {
    return {
      docType: d.docType,
      label: docTypeLabel(d.docType, t),
      docNumber: d.docNumber,
      issuer: d.issuer,
      issueDate: d.issueDate,
      expiryDate: d.expiryDate,
      statusLabel: t(statusOf(d).label),
      fileUrl: d.fileUrl,
      fileMimeType: d.fileMimeType,
      fileOriginalName: d.fileOriginalName,
    };
  }

  async function run(key: string, action: () => Promise<void>) {
    setExportError(null);
    setBusy(key);
    try {
      await action();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : t("Export impossible."));
    } finally {
      setBusy(null);
    }
  }

  const reasons = vehicle.reasons.map((r) => t(REASON_LABEL[r] ?? r)).join(" · ");

  return (
    <section className="rounded-[24px] border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-primary">
            <Car className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-foreground">
              {t("Papiers du véhicule")} {vehicle.licensePlate}
            </h2>
            <p className="text-xs text-muted-foreground">
              {[vehicle.label, reasons].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        {docs.length > 0 && (
          <button
            type="button"
            className={cn(buttonClass, "h-9")}
            disabled={busy !== null}
            onClick={() => void run("all", () => exportVehiclePapersToPdf(docs.map(toPaper), target))}
          >
            {busy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            {t("Tout exporter en PDF")}
          </button>
        )}
      </div>

      {exportError ? <p className="mt-3 text-sm text-destructive">{exportError}</p> : null}

      <div className="mt-4">
        {loading && !data ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("Chargement…")}
          </p>
        ) : error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Aucune pièce en vigueur pour ce véhicule.")}</p>
        ) : (
          <ul className="space-y-3">
            {docs.map((d) => {
              const paper = toPaper(d);
              const status = statusOf(d);
              const Icon = isImagePaper(paper) ? ImageIcon : FileText;
              return (
                <li key={d.id} className="rounded-2xl border border-border bg-background p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{paper.label}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {t("N°")} {d.docNumber || "-"}
                          {d.issuer ? ` · ${d.issuer}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", status.className)}>
                      {t(status.label)}
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <div>
                      <dt className="text-muted-foreground">{t("Délivré le")}</dt>
                      <dd className="font-medium text-foreground">{shortDate(d.issueDate)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("Expire le")}</dt>
                      <dd className="font-medium text-foreground">{shortDate(d.expiryDate)}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      className={cn(buttonClass, "h-8")}
                      disabled={busy !== null}
                      onClick={() => void run(d.id, () => exportPaperToPdf(paper, target))}
                    >
                      {busy === d.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                      {t("Exporter en PDF")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
