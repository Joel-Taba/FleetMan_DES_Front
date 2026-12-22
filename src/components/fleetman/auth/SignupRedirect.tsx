"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IS_MOCK_MODE, rememberRequestedPlan, ssoStartUrl } from "@/lib/api/sso";
import { useLang } from "@/lib/i18n";

/**
 * Les comptes se créent sur Yowyob One ID : on garde le plan choisi sur la page
 * tarifs (repris par /onboarding au retour) et on part sur le portail.
 */
export function SignupRedirect() {
  const { t } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const createUrl = ssoStartUrl({ prompt: "create" });

  useEffect(() => {
    rememberRequestedPlan(searchParams.get("plan"), searchParams.get("cycle"));
    if (IS_MOCK_MODE) {
      // Mode maquette : pas de portail, seule la connexion simulée existe.
      router.replace("/login");
      return;
    }
    window.location.replace(createUrl);
  }, [searchParams, router, createUrl]);

  return (
    <div role="status" className="flex w-full flex-col items-center py-6 text-center">
      <Loader2 className="h-10 w-10 animate-spin text-primary" />
      <p className="mt-4 text-muted-foreground">{t("Redirection vers Yowyob One ID…")}</p>
      {!IS_MOCK_MODE && (
        <div className="mt-8 w-full space-y-3">
          <Button asChild className="w-full">
            <a href={createUrl}>
              <UserPlus />
              {t("Créer un compte")}
            </a>
          </Button>
          <Button asChild variant="authOutline" className="w-full">
            <Link href="/login">{t("Retour à la connexion")}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
