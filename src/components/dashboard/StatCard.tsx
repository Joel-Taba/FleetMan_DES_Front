"use client";

import type { LucideIcon } from "lucide-react";
import { MetricTile } from "./DashboardKit";
import { useLang } from "@/lib/i18n";

type StatCardProps = {
  title: string;
  value: string | number;
  trend?: string;
  up?: boolean;
  icon: LucideIcon;
  href?: string;
  accent?: "default" | "success" | "warning" | "destructive";
};

export function StatCard({ title, value, trend, icon, href, accent = "default" }: StatCardProps) {
  const { t } = useLang();
  return (
    <MetricTile
      label={title}
      value={value}
      icon={icon}
      tone={accent}
      href={href}
      hint={trend ? `${trend} ${t("vs mois dernier")}` : undefined}
    />
  );
}
