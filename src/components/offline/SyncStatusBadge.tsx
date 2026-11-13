"use client";

import Link from "next/link";
import { AlertTriangle, CloudOff, RefreshCw } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { getOfflineDb, isOfflineDbAvailable } from "@/lib/offline/db";
import { useOfflineOptional } from "@/lib/offline/network/OfflineProvider";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

type SyncStatusBadgeProps = {
  className?: string;
};

export function SyncStatusBadge({ className }: SyncStatusBadgeProps) {
  const { t } = useLang();
  const offline = useOfflineOptional();

  const conflictCount = useLiveQuery(async () => {
    if (!isOfflineDbAvailable()) return 0;
    return getOfflineDb().conflicts.where("status").equals("OPEN").count();
  }, []);

  if (!offline?.isOfflineMode || !offline.offlineRole) return null;

  const { isOnline, pendingCount, failedCount, isBootstrapping, isSyncing } = offline;
  const conflicts = conflictCount ?? 0;

  // Actions refusées par le serveur : visibles partout tant qu'elles ne sont pas traitées.
  if (failedCount > 0 && conflicts === 0) {
    return (
      <Link
        href="/dashboard/sync"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-900 hover:bg-red-200/80 dark:bg-red-500/15 dark:text-red-200 dark:hover:bg-red-500/25",
          className
        )}
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        {failedCount === 1
          ? t("1 action refusée")
          : t("{n} actions refusées").replace("{n}", String(failedCount))}
      </Link>
    );
  }

  if (conflicts > 0) {
    return (
      <Link
        href="/dashboard/sync"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-900 hover:bg-red-200/80 dark:bg-red-500/15 dark:text-red-200 dark:hover:bg-red-500/25",
          className
        )}
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        {conflicts === 1 ? t("1 conflit") : t("{n} conflits").replace("{n}", String(conflicts))}
      </Link>
    );
  }

  if (isSyncing) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900 dark:bg-sky-500/15 dark:text-sky-200",
          className
        )}
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        {t("Sync…")}
      </span>
    );
  }

  if (isBootstrapping) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground",
          className
        )}
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        {t("Préparation offline…")}
      </span>
    );
  }

  if (!isOnline) {
    return (
      <Link
        href="/dashboard/sync"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200/80 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25",
          className
        )}
      >
        <CloudOff className="h-3.5 w-3.5" />
        {t("Hors ligne")}
        {pendingCount > 0 ? ` · ${pendingCount}` : ""}
      </Link>
    );
  }

  if (pendingCount > 0) {
    return (
      <Link
        href="/dashboard/sync"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-200/80 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25",
          className
        )}
      >
        <RefreshCw className="h-3.5 w-3.5" />
        {t("À synchroniser")} · {pendingCount}
      </Link>
    );
  }

  return null;
}
