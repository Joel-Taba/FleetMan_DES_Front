"use client";

import { Badge } from "@/components/ui/badge";
import type { MutationStatus } from "@/lib/offline/db";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

const labels: Partial<Record<MutationStatus, { text: string; className: string }>> = {
  PENDING: { text: "En attente", className: "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30" },
  IN_FLIGHT: { text: "Sync…", className: "bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/30" },
  CONFLICT: { text: "Conflit", className: "bg-red-100 text-red-900 border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/30" },
  FAILED: { text: "Échec", className: "bg-red-100 text-red-900 border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/30" },
};

type EntitySyncBadgeProps = {
  status: MutationStatus | null;
  className?: string;
};

export function EntitySyncBadge({ status, className }: EntitySyncBadgeProps) {
  const { t } = useLang();
  if (!status || status === "SYNCED") return null;
  const config = labels[status];
  if (!config) return null;

  return (
    <Badge
      variant="outline"
      className={cn("ml-2 text-[10px] font-medium", config.className, className)}
    >
      {t(config.text)}
    </Badge>
  );
}
