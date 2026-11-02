"use client";

import { PageHeader } from "../PageHeader";
import { DocumentDossier } from "../DocumentDossier";
import { DocumentReviewPanel } from "../DocumentReviewPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getCurrentUser } from "@/lib/auth/session";
import { useLang } from "@/lib/i18n";

export function DocumentsCompliance() {
  const { t } = useLang();
  const userId = getCurrentUser()?.id;

  return (
    <div>
      <PageHeader
        title={t("Documents & Conformité")}
        description={t("Contrôle des pièces de vos véhicules et chauffeurs, et votre propre dossier.")}
      />
      <Tabs defaultValue="fleet">
        <TabsList>
          <TabsTrigger value="fleet">{t("Ma flotte")}</TabsTrigger>
          <TabsTrigger value="mine">{t("Mon dossier")}</TabsTrigger>
        </TabsList>
        <TabsContent value="fleet">
          <DocumentReviewPanel basePath="manager" />
        </TabsContent>
        <TabsContent value="mine">
          {userId ? <DocumentDossier kind="manager" targetId={userId} canSubmit title={t("Mon dossier")} /> : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
