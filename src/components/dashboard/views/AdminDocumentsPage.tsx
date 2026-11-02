"use client";

import { useState } from "react";
import { PageHeader } from "../PageHeader";
import { DocumentReviewPanel } from "../DocumentReviewPanel";
import { docTypeLabel } from "../DocumentPreviewCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchDocumentCatalog, setDocumentPolicy } from "@/lib/api/manager";
import { useLang } from "@/lib/i18n";

const GROUPS = [
  { target: "VEHICLE", title: "Véhicules" },
  { target: "DRIVER", title: "Chauffeurs" },
  { target: "MANAGER", title: "Gestionnaires" },
];

/** Administrateur : conformité de toute l'entreprise, contrôle des dossiers des gestionnaires, pièces exigées. */
export function AdminDocumentsPage() {
  const { t } = useLang();
  const { data: catalog, refetch } = useApiQuery(fetchDocumentCatalog, []);
  const [error, setError] = useState<string | null>(null);

  async function toggle(targetType: string, docType: string, mandatory: boolean) {
    setError(null);
    try {
      await setDocumentPolicy(targetType, docType, mandatory);
      refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Action impossible."));
    }
  }

  return (
    <div>
      <PageHeader
        title={t("Documents & Conformité")}
        description={t("Toute l'entreprise : contrôle des pièces et règles documentaires.")}
      />
      <Tabs defaultValue="control">
        <TabsList>
          <TabsTrigger value="control">{t("Contrôle")}</TabsTrigger>
          <TabsTrigger value="policy">{t("Pièces exigées")}</TabsTrigger>
        </TabsList>
        <TabsContent value="control">
          <DocumentReviewPanel basePath="admin" />
        </TabsContent>
        <TabsContent value="policy">
          <p className="mb-4 text-sm text-muted-foreground">
            {t("Une pièce obligatoire manquante, non approuvée ou expirée bloque les nouveaux trajets et postes du véhicule ou du chauffeur. Les pièces des gestionnaires n'ont pas d'effet sur l'exploitation.")}
          </p>
          {error ? <p className="mb-4 text-sm text-destructive">{error}</p> : null}
          <div className="grid gap-4 md:grid-cols-3">
            {GROUPS.map((group) => (
              <Card key={group.target}>
                <CardHeader><CardTitle className="text-base">{t(group.title)}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {(catalog ?? [])
                    .filter((e) => e.targetType === group.target && e.docType !== "OTHER")
                    .map((e) => (
                      <label key={e.docType} className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2">
                          <Checkbox
                            checked={e.mandatory}
                            disabled={e.legal}
                            onCheckedChange={(c) => void toggle(e.targetType, e.docType, c === true)}
                          />
                          {docTypeLabel(e.docType, t)}
                        </span>
                        {e.legal && <Badge variant="muted">{t("Légale")}</Badge>}
                      </label>
                    ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
