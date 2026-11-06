"use client";

import Link from "next/link";
import { Cloud, RefreshCw } from "lucide-react";
import { SyncStatusBadge } from "@/components/offline/SyncStatusBadge";
import { useOfflineOptional } from "@/lib/offline/network/OfflineProvider";
import { useLang } from "@/lib/i18n";
import { GlassCard, IconTile, glassButtonClass } from "@/components/driver/glass";

export function DriverOfflineSection() {
  const { t } = useLang();
  const offline = useOfflineOptional();

  if (!offline?.isOfflineMode || !offline.offlineRole) return null;

  return (
    <GlassCard className="mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <IconTile icon={Cloud} />
        <div>
          <p className="font-semibold text-[#F5F9FC]">{t("Mode hors ligne")}</p>
          <p className="text-sm text-white/60">
            {t("Consultez la file de synchronisation et résolvez les conflits.")}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-auto">
        <SyncStatusBadge />
        <Link href="/dashboard/sync" className={glassButtonClass("primary", "sm")}>
          <RefreshCw className="h-4 w-4" />
          {t("Sync")}
        </Link>
      </div>
    </GlassCard>
  );
}
