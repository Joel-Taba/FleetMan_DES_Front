"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BudgetTooltip, CHART_AXIS, CHART_GRID, CHART_SERIES, compactAmount } from "./budget-chart-style";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";

/** Montants mensuels : une seule série, nommée par le titre de la carte. */
export function CostTrendChart({ data, seriesName }: { data: { month: string; amount: number }[]; seriesName?: string }) {
  const { t } = useLang();
  const points = data.map((p) => ({
    amount: p.amount,
    label: new Date(`${p.month}-01T00:00:00`).toLocaleDateString(appLocale(), { month: "short", year: "2-digit" }),
  }));
  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} barCategoryGap="32%">
          <CartesianGrid vertical={false} stroke={CHART_GRID} />
          <XAxis dataKey="label" tick={CHART_AXIS} tickLine={false} axisLine={{ stroke: CHART_GRID }} />
          <YAxis tick={CHART_AXIS} tickFormatter={compactAmount} tickLine={false} axisLine={false} width={48} />
          <Tooltip content={<BudgetTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.5 }} />
          <Bar dataKey="amount" name={seriesName ?? t("Dépenses")} fill={CHART_SERIES.consumed} radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
