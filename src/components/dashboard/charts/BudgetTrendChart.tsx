"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BudgetTooltip, CHART_AXIS, CHART_GRID, CHART_SERIES, compactAmount } from "./budget-chart-style";
import { useLang } from "@/lib/i18n";
import { appLocale } from "@/lib/i18n-messages";

type Point = { month: string; budget: number; consumed: number };

/** Plafond et consommé des 6 derniers mois : deux séries, une seule échelle. */
export function BudgetTrendChart({ data }: { data: Point[] }) {
  const { t } = useLang();
  const points = data.map((p) => ({
    ...p,
    label: new Date(`${p.month}T00:00:00`).toLocaleDateString(appLocale(), { month: "short", year: "2-digit" }),
  }));
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} barGap={2} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={CHART_GRID} />
          <XAxis dataKey="label" tick={CHART_AXIS} tickLine={false} axisLine={{ stroke: CHART_GRID }} />
          <YAxis tick={CHART_AXIS} tickFormatter={compactAmount} tickLine={false} axisLine={false} width={48} />
          <Tooltip content={<BudgetTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.5 }} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="budget" name={t("Plafond")} fill={CHART_SERIES.budget} radius={[4, 4, 0, 0]} maxBarSize={24} />
          <Bar dataKey="consumed" name={t("Consommé")} fill={CHART_SERIES.consumed} radius={[4, 4, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
