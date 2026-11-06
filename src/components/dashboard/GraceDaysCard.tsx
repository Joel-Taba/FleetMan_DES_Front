"use client";

import { useEffect, useState } from "react";
import { Settings2 } from "lucide-react";
import { SectionCard } from "./DashboardKit";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NumericInput } from "@/components/ui/numeric-input";
import { useApiQuery } from "@/hooks/use-api-query";
import { fetchSubscriptionGraceDays } from "@/lib/api/admin";
import { useLang } from "@/lib/i18n";
import { updateSubscriptionGraceDaysOfflineAware } from "@/lib/offline/mutations/admin-mutations";
import { parseIntegerInput } from "@/lib/numeric-input";

/** Délai commun à tous les plans entre l'échéance et le blocage des fonctions. */
export function GraceDaysCard() {
  const { t } = useLang();
  const { data, refetch } = useApiQuery(fetchSubscriptionGraceDays, []);
  const [value, setValue] = useState("7");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (data?.graceDays != null) setValue(String(data.graceDays));
  }, [data]);

  async function save() {
    const days = parseIntegerInput(value);
    if (days == null || days > 365) return;
    setSaving(true);
    setMessage(null);
    try {
      await updateSubscriptionGraceDaysOfflineAware(days);
      await refetch();
      setMessage({ ok: true, text: t("Modification enregistrée") });
    } catch {
      setMessage({ ok: false, text: t("Échec de l'enregistrement. Veuillez réessayer.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard title={t("Période de grâce après expiration")} icon={Settings2} className="mb-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="max-w-xs flex-1 space-y-1.5">
          <Label htmlFor="grace-days">{t("Nombre de jours après expiration")}</Label>
          <NumericInput id="grace-days" mode="integer" min={0} max={365} value={value} onValueChange={setValue} />
          <p className="text-xs text-muted-foreground">
            {t("L'abonnement reste accessible pendant ce délai, puis se résilie automatiquement.")}
          </p>
        </div>
        <Button onClick={() => void save()} disabled={saving}>
          {saving ? t("Enregistrement…") : t("Valider")}
        </Button>
        {message && <p role="status" className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>{message.text}</p>}
      </div>
    </SectionCard>
  );
}
