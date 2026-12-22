"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Trash2, Upload, UserCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/AuthProvider";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchPublicSubscriptionPlans } from "@/lib/api/public";
import { uploadDocumentFile } from "@/lib/api/manager";
import {
  fetchOnboardingStatus,
  forgetRequestedPlan,
  readRequestedPlan,
  submitOnboardingCompany,
  type OnboardingStatus,
} from "@/lib/api/sso";
import { refreshSession } from "@/lib/auth/refresh";
import { getSession, syncSessionRolesFromToken } from "@/lib/auth/session";
import { resolvePostLoginDestination } from "@/lib/auth/post-login";
import {
  MAX_SUBSCRIPTION_DOCUMENTS,
  SUBSCRIPTION_DOC_TYPES,
  SUBSCRIPTION_REQUIRED_DOC_TYPES,
  validateDocumentFile,
} from "@/lib/documents";
import { docTypeLabel } from "@/components/dashboard/DocumentPreviewCard";
import { useLang } from "@/lib/i18n";
import { NoAccessScreen, PendingApprovalScreen } from "./AccessStatusScreens";

type PendingDoc = {
  docType: string;
  docNumber: string;
  issuer: string;
  file: File;
};

const DOC_TYPE_LABELS_FR: Record<string, string> = {
  ID_CARD: "CNI du promoteur",
  CRIMINAL_RECORD: "Extrait casier judiciaire",
  DOMICILE_PROOF: "Justificatif de domicile",
  COMPANY_REGISTRATION: "Immatriculation entreprise",
  OTHER: "Autre document",
};

type View =
  | { kind: "loading" }
  | { kind: "form"; status: OnboardingStatus }
  | { kind: "pending"; status: OnboardingStatus | null }
  | { kind: "no_access"; status: OnboardingStatus | null };

/**
 * Activation de FleetMan pour l'organisation choisie sur Yowyob One ID : le
 * compte de la personne vient du portail, il ne reste que le dossier légal de
 * l'entreprise (mêmes champs et documents que l'ancienne inscription).
 */
export function OnboardingCompanyForm() {
  const { t } = useLang();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: plans } = useApiQuery(fetchPublicSubscriptionPlans, []);

  const [view, setView] = useState<View>({ kind: "loading" });
  const [requested, setRequested] = useState<ReturnType<typeof readRequestedPlan>>(null);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");

  const [docType, setDocType] = useState<string>(SUBSCRIPTION_DOC_TYPES[0]);
  const [docNumber, setDocNumber] = useState("");
  const [issuer, setIssuer] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [documents, setDocuments] = useState<PendingDoc[]>([]);

  const selectedPlan = plans?.find((p) => p.id === requested?.planId);
  const hasRequiredDocs = SUBSCRIPTION_REQUIRED_DOC_TYPES.every((type) =>
    documents.some((d) => d.docType === type)
  );

  useEffect(() => {
    if (isLoading) return;
    if (!getSession()) {
      router.replace("/login");
      return;
    }
    if (view.kind !== "loading") return;
    let cancelled = false;
    setRequested(readRequestedPlan());
    fetchOnboardingStatus()
      .then(async (status) => {
        if (cancelled) return;
        if (status.state === "NEEDS_COMPANY") {
          setCompanyName((prev) => prev || status.organizationName || "");
          setPhone((prev) => prev || getSession()?.user.phone || "");
          setView({ kind: "form", status });
          return;
        }
        const current = getSession();
        if (!current) return;
        const destination = await resolvePostLoginDestination(current.user);
        if (cancelled) return;
        if (destination.kind === "redirect") router.replace(destination.path);
        else setView({ kind: destination.kind, status: destination.status });
      })
      .catch(() => {
        if (!cancelled) setView({ kind: "no_access", status: null });
      });
    return () => {
      cancelled = true;
    };
  }, [isLoading, router, view.kind]);

  function addDocument() {
    if (!pendingFile) {
      setError(t("Sélectionnez un fichier."));
      return;
    }
    const fileError = validateDocumentFile(pendingFile);
    if (fileError) {
      setError(fileError);
      return;
    }
    if (documents.length >= MAX_SUBSCRIPTION_DOCUMENTS) {
      setError(`Maximum ${MAX_SUBSCRIPTION_DOCUMENTS} documents.`);
      return;
    }
    setDocuments((prev) => [
      ...prev,
      { docType, docNumber: docNumber || `DOC-${prev.length + 1}`, issuer, file: pendingFile },
    ]);
    setDocNumber("");
    setIssuer("");
    setPendingFile(null);
    if (fileRef.current) fileRef.current.value = "";
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!accepted) return;
    if (!hasRequiredDocs) {
      setError(t("La CNI et l'extrait de casier judiciaire sont obligatoires."));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const uploaded = await Promise.all(
        documents.map(async (d) => {
          const up = await uploadDocumentFile(d.file, "subscription");
          return {
            docType: d.docType,
            docNumber: d.docNumber,
            fileUrl: up.fileUrl,
            fileMimeType: up.mimeType,
            fileOriginalName: up.originalName,
            issuer: d.issuer || undefined,
          };
        })
      );
      const free = selectedPlan ? selectedPlan.monthlyPrice <= 0 : false;
      await submitOnboardingCompany({
        companyName: companyName.trim(),
        phone: phone.trim(),
        requestedPlanId: requested?.planId,
        requestedBillingCycle: requested && !free ? requested.cycle : undefined,
        documents: uploaded,
      });
      forgetRequestedPlan();
      // Les rôles FleetMan arrivent dans un nouveau jeton.
      await refreshSession().catch(() => undefined);
      syncSessionRolesFromToken();
      const current = getSession();
      const destination = current
        ? await resolvePostLoginDestination(current.user)
        : ({ kind: "pending", status: null } as const);
      if (destination.kind === "redirect" && destination.path !== "/onboarding") {
        router.replace(destination.path);
      } else if (destination.kind === "no_access") {
        setView({ kind: "no_access", status: destination.status });
      } else {
        setView({ kind: "pending", status: destination.kind === "pending" ? destination.status : null });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Erreur lors de l'inscription."));
    } finally {
      setLoading(false);
    }
  }

  if (view.kind === "loading") {
    return (
      <div role="status" className="flex w-full flex-col items-center py-6 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="mt-4 text-muted-foreground">{t("Chargement…")}</p>
      </div>
    );
  }

  if (view.kind === "pending") {
    return (
      <PendingApprovalScreen
        organizationName={view.status?.organizationName ?? (companyName || null)}
        onRecheck={async () => {
          await refreshSession().catch(() => undefined);
          syncSessionRolesFromToken();
          const current = getSession();
          if (!current) return;
          const destination = await resolvePostLoginDestination(current.user);
          if (destination.kind === "redirect") router.replace(destination.path);
        }}
      />
    );
  }

  if (view.kind === "no_access") {
    return <NoAccessScreen organizationName={view.status?.organizationName} />;
  }

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username;

  return (
    <div className="w-full">
      <h1 className="font-display text-3xl font-bold text-foreground">{t("Activez FleetMan pour votre entreprise")}</h1>
      <p className="mt-2 text-muted-foreground">
        {t("Votre compte Yowyob One ID est prêt. Complétez le dossier de votre entreprise : vous en serez l'administrateur et créerez ensuite vos flottes et vos gestionnaires.")}
      </p>
      {selectedPlan && (
        <Badge className="mt-3" variant="default">
          {t("Plan choisi")} : {selectedPlan.name}
          {selectedPlan.monthlyPrice > 0 && requested && (
            <> · {t(requested.cycle === "ANNUAL" ? "facturation annuelle" : "facturation mensuelle")}</>
          )}
        </Badge>
      )}

      {user && (
        <div className="mt-6 flex items-center gap-3 rounded-xl border bg-muted/20 px-4 py-3 text-sm">
          <UserCircle2 className="h-8 w-8 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <p className="font-medium text-foreground">{fullName}</p>
            <p className="truncate text-muted-foreground">
              {user.email}
              {user.email && " · "}
              {t("compte Yowyob One ID")}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <div className="space-y-2">
          <Label htmlFor="company">{t("Nom entreprise *")}</Label>
          <Input
            id="company"
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder={t("Transport Express CM")}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone">{t("Téléphone *")}</Label>
          <Input
            id="phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t("+237 6XX XX XX XX")}
          />
        </div>

        <div className="rounded-xl border bg-muted/20 p-4 space-y-4">
          <div>
            <h2 className="font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4" />
              {t("Documents de conformité")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("Fournissez jusqu'à")} {MAX_SUBSCRIPTION_DOCUMENTS} {t("documents (CNI et casier judiciaire obligatoires).")}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="docType">{t("Type de document")}</Label>
              <select
                id="docType"
                className="h-10 w-full rounded-lg border px-3 text-sm"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
              >
                {SUBSCRIPTION_DOC_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(DOC_TYPE_LABELS_FR[type] ?? docTypeLabel(type, t))}
                    {SUBSCRIPTION_REQUIRED_DOC_TYPES.includes(type as (typeof SUBSCRIPTION_REQUIRED_DOC_TYPES)[number]) ? " *" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="docNumber">{t("N° document")}</Label>
              <Input id="docNumber" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder={t("Référence")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="docIssuer">{t("Émetteur")}</Label>
              <Input id="docIssuer" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder={t("Organisme")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="docFile">{t("Fichier (PDF, JPEG, PNG)")}</Label>
              <Input
                id="docFile"
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setPendingFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="gap-1"
            onClick={addDocument}
            disabled={documents.length >= MAX_SUBSCRIPTION_DOCUMENTS}
          >
            <Upload className="h-4 w-4" />
            {t("Ajouter le document")} ({documents.length}/{MAX_SUBSCRIPTION_DOCUMENTS})
          </Button>

          {documents.length > 0 && (
            <ul className="space-y-2">
              {documents.map((d, i) => (
                <li key={i} className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-sm">
                  <span>
                    <span className="font-medium">{t(DOC_TYPE_LABELS_FR[d.docType] ?? d.docType)}</span>
                    <span className="mx-2 text-muted-foreground">·</span>
                    <span className="text-muted-foreground">{d.file.name}</span>
                  </span>
                  <button
                    type="button"
                    className="text-destructive hover:bg-destructive/10 rounded p-1"
                    aria-label={t("Retirer le document")}
                    onClick={() => setDocuments((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-start gap-2">
          <Checkbox id="terms" checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} />
          <label htmlFor="terms" className="text-sm text-muted-foreground leading-snug">
            {t("J'accepte les CGU et la politique de confidentialité")}
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <Button type="submit" className="w-full" disabled={loading || !accepted || !hasRequiredDocs || !companyName.trim() || !phone.trim()}>
          {loading ? t("Envoi en cours…") : t("Soumettre ma demande")}
        </Button>
      </form>
    </div>
  );
}
