"use client";

import { useOfflineOptional } from "@/lib/offline/network/OfflineProvider";
import { useLang } from "@/lib/i18n";

export function OfflineBanner() {
  const { t } = useLang();
  const offline = useOfflineOptional();
  if (!offline?.isOfflineMode || offline.isOnline) return null;

  const pending = offline.pendingCount;

  return (
    <div
      role="status"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          {t("Mode hors ligne : vos données locales sont disponibles.")}
        </span>
        {pending > 0 ? (
          <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-semibold dark:bg-amber-500/20">
            {pending === 1
              ? t("1 action en attente de synchronisation")
              : t("{n} actions en attente de synchronisation").replace("{n}", String(pending))}
          </span>
        ) : (
          <span className="text-xs text-amber-800 dark:text-amber-200/80">{t("Aucune action en attente")}</span>
        )}
      </div>
    </div>
  );
}
