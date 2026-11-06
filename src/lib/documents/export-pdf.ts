"use client";

import { authorizedFetch, throwApiError } from "@/lib/api/client";
import { resolveFileUrl } from "@/lib/documents";
import { protectedFilePath } from "@/lib/files/secure-file";
import { tr } from "@/lib/i18n-messages";

/**
 * Export des papiers d'un véhicule pour impression : un PDF est téléchargé tel quel, une
 * image est mise en page sur une feuille A4 (en-tête FleetMan) puis la boîte d'impression
 * du navigateur s'ouvre (« Enregistrer au format PDF » ou imprimante).
 */

export type ExportablePaper = {
  docType: string;
  /** Libellé déjà traduit (ex. « Assurance »). */
  label: string;
  docNumber?: string | null;
  issuer?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  /** Statut déjà traduit (ex. « Valide »). */
  statusLabel?: string | null;
  fileUrl: string;
  fileMimeType?: string | null;
  fileOriginalName?: string | null;
};

export type PaperVehicle = { licensePlate: string; label?: string | null };

export function isPdfPaper(p: Pick<ExportablePaper, "fileMimeType" | "fileOriginalName" | "fileUrl">) {
  if (p.fileMimeType?.toLowerCase().includes("pdf")) return true;
  return /\.pdf($|\?)/i.test(p.fileOriginalName ?? "") || /\.pdf($|\?)/i.test(p.fileUrl ?? "");
}

export function isImagePaper(p: Pick<ExportablePaper, "fileMimeType" | "fileOriginalName" | "fileUrl">) {
  if (p.fileMimeType?.toLowerCase().startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|gif)($|\?)/i.test(p.fileOriginalName ?? p.fileUrl ?? "");
}

/** Télécharge le fichier (Bearer + renouvellement silencieux si protégé). */
async function fetchPaperBlob(fileUrl: string): Promise<Blob> {
  const path = protectedFilePath(fileUrl);
  if (path) {
    const res = await authorizedFetch(path, { method: "GET" });
    if (!res.ok) await throwApiError(res);
    return res.blob();
  }
  const res = await fetch(resolveFileUrl(fileUrl));
  if (!res.ok) throw new Error(tr("Fichier introuvable."));
  return res.blob();
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error(tr("Lecture du fichier impossible.")));
    reader.readAsDataURL(blob);
  });
}

function safeName(value: string) {
  return value.replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
}

export function pdfFileName(paper: ExportablePaper, vehicle: PaperVehicle) {
  const original = paper.fileOriginalName?.trim();
  if (original) return /\.pdf$/i.test(original) ? original : `${original}.pdf`;
  return safeName(`${paper.docType}-${vehicle.licensePlate}.pdf`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function esc(value: string | null | undefined) {
  return (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString() : "-";
}

const PRINT_CSS = `
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0a2334; background: #fff; }
  .sheet { max-width: 182mm; margin: 0 auto; padding: 16px; }
  header.brand { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #1d6fae; padding-bottom: 8px; margin-bottom: 16px; }
  header.brand .logo { font-size: 22px; font-weight: 700; color: #1d6fae; letter-spacing: -0.02em; }
  header.brand .meta { font-size: 11px; color: #4b5d6b; text-align: right; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h2 { font-size: 16px; margin: 0 0 8px; }
  .sub { font-size: 13px; color: #4b5d6b; margin: 0 0 12px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; font-size: 13px; margin: 0 0 16px; }
  dt { color: #4b5d6b; }
  dd { margin: 0; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
  th, td { border: 1px solid #c9d6e0; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eef4f9; }
  img.doc { display: block; width: 100%; height: auto; max-height: 230mm; object-fit: contain; border: 1px solid #c9d6e0; }
  .note { font-size: 12px; color: #4b5d6b; font-style: italic; }
  .page { page-break-before: always; break-before: page; padding-top: 4px; }
  .toolbar { position: sticky; top: 0; background: #0a2334; color: #fff; padding: 8px 16px; display: flex; gap: 12px; align-items: center; justify-content: flex-end; font-size: 13px; }
  .toolbar button { background: #5bb4f0; color: #0a2334; border: 0; border-radius: 999px; padding: 6px 14px; font-weight: 600; cursor: pointer; }
  @media print {
    .toolbar { display: none; }
    .sheet { padding: 0; max-width: none; }
  }
`;

function brandHeader(vehicle: PaperVehicle) {
  const vehicleText = [vehicle.licensePlate, vehicle.label].filter(Boolean).join(" · ");
  return `<header class="brand"><span class="logo">FleetMan</span><span class="meta">${esc(vehicleText)}<br/>${esc(
    tr("Édité le")
  )} ${esc(new Date().toLocaleDateString())}</span></header>`;
}

function paperFacts(paper: ExportablePaper, vehicle: PaperVehicle) {
  const rows: [string, string][] = [
    [tr("Véhicule"), [vehicle.licensePlate, vehicle.label].filter(Boolean).join(" · ")],
    [tr("Numéro"), paper.docNumber || "-"],
  ];
  if (paper.issuer) rows.push([tr("Émetteur"), paper.issuer]);
  rows.push([tr("Délivré le"), fmtDate(paper.issueDate)], [tr("Expire le"), fmtDate(paper.expiryDate)]);
  if (paper.statusLabel) rows.push([tr("Statut"), paper.statusLabel]);
  return `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
}

function htmlDocument(title: string, body: string) {
  return `<!doctype html><html lang="${esc(document.documentElement.lang || "fr")}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${esc(
    title
  )}</title><style>${PRINT_CSS}</style></head><body><div class="toolbar"><button type="button" onclick="window.print()">${esc(
    tr("Imprimer ou enregistrer en PDF")
  )}</button></div><div class="sheet">${body}</div></body></html>`;
}

/** Ouvre la fenêtre d'impression. À appeler directement dans le gestionnaire de clic (bloqueur de popups). */
function openPrintWindow(): Window {
  const win = window.open("", "_blank");
  if (!win) throw new Error(tr("Fenêtre bloquée par le navigateur : autorisez les fenêtres surgissantes puis réessayez."));
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"/><title>FleetMan</title></head><body style="font-family:system-ui;padding:24px">${esc(
      tr("Préparation du document…")
    )}</body></html>`
  );
  return win;
}

function writeAndPrint(win: Window, html: string) {
  win.document.open();
  win.document.write(html);
  win.document.close();
  const images = Array.from(win.document.images);
  const ready = images.map((img) =>
    img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    })
  );
  void Promise.all(ready).then(() => {
    win.focus();
    win.print();
  });
}

/**
 * Exporte une pièce : PDF → téléchargement ; image → feuille A4 imprimable ;
 * autre format → téléchargement du fichier d'origine.
 */
export async function exportPaperToPdf(paper: ExportablePaper, vehicle: PaperVehicle): Promise<void> {
  if (!isImagePaper(paper)) {
    const blob = await fetchPaperBlob(paper.fileUrl);
    const name = isPdfPaper(paper) ? pdfFileName(paper, vehicle) : paper.fileOriginalName || safeName(`${paper.docType}-${vehicle.licensePlate}`);
    downloadBlob(blob, name);
    return;
  }
  const win = openPrintWindow();
  try {
    const src = await blobToDataUrl(await fetchPaperBlob(paper.fileUrl));
    const title = `${paper.label} ${vehicle.licensePlate}`;
    const body = `${brandHeader(vehicle)}<h1>${esc(paper.label)}</h1><p class="sub">${esc(vehicle.licensePlate)}</p>${paperFacts(
      paper,
      vehicle
    )}<img class="doc" src="${src}" alt="${esc(paper.label)}"/>`;
    writeAndPrint(win, htmlDocument(title, body));
  } catch (err) {
    win.close();
    throw err;
  }
}

/**
 * Feuille unique pour tous les papiers d'un véhicule : tableau récapitulatif puis une
 * page par image. Les pièces PDF sont signalées (à télécharger séparément).
 */
export async function exportVehiclePapersToPdf(papers: ExportablePaper[], vehicle: PaperVehicle): Promise<void> {
  const win = openPrintWindow();
  try {
    const images = await Promise.all(
      papers.map(async (p) => {
        if (!isImagePaper(p)) return null;
        try {
          return await blobToDataUrl(await fetchPaperBlob(p.fileUrl));
        } catch {
          return "";
        }
      })
    );
    const rows = papers
      .map((p, i) => {
        const fileNote = isPdfPaper(p)
          ? tr("Fichier PDF joint, téléchargez-le séparément")
          : images[i]
            ? tr("Image en page suivante")
            : tr("Fichier indisponible");
        return `<tr><td>${esc(p.label)}</td><td>${esc(p.docNumber || "-")}</td><td>${esc(fmtDate(p.issueDate))}</td><td>${esc(
          fmtDate(p.expiryDate)
        )}</td><td>${esc(p.statusLabel || "-")}</td><td class="note">${esc(fileNote)}</td></tr>`;
      })
      .join("");
    const summary = `${brandHeader(vehicle)}<h1>${esc(tr("Papiers du véhicule"))} ${esc(vehicle.licensePlate)}</h1>${
      vehicle.label ? `<p class="sub">${esc(vehicle.label)}</p>` : ""
    }<table><thead><tr><th>${esc(tr("Pièce"))}</th><th>${esc(tr("Numéro"))}</th><th>${esc(tr("Délivré le"))}</th><th>${esc(
      tr("Expire le")
    )}</th><th>${esc(tr("Statut"))}</th><th>${esc(tr("Fichier"))}</th></tr></thead><tbody>${rows}</tbody></table>`;
    const pages = papers
      .map((p, i) =>
        images[i]
          ? `<section class="page">${brandHeader(vehicle)}<h2>${esc(p.label)}</h2>${paperFacts(p, vehicle)}<img class="doc" src="${
              images[i]
            }" alt="${esc(p.label)}"/></section>`
          : ""
      )
      .join("");
    writeAndPrint(win, htmlDocument(`${tr("Papiers du véhicule")} ${vehicle.licensePlate}`, summary + pages));
  } catch (err) {
    win.close();
    throw err;
  }
}
