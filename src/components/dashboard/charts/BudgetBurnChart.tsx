"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BudgetTooltip, CHART_AXIS, CHART_GRID, CHART_SERIES, compactAmount } from "./budget-chart-style";
import { useLang } from "@/lib/i18n";

type Point = { date: string; cumulative: number };

/** Consommé cumulé jour par jour, à lire contre le plafond du mois. */
export function BudgetBurnChart({ data, budget, daysInMonth }: { data: Point[]; budget: number | null; daysInMonth: number }) {
  const { t } = useLang();
  const points = data.map((p) => ({ ...p, day: Number(p.date.slice(8, 10)) }));
  const max = Math.max(budget ?? 0, ...data.map((p) => p.cumulative));
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points}>
          <CartesianGrid vertical={false} stroke={CHART_GRID} />
          <XAxis dataKey="day" type="number" domain={[1, daysInMonth]} tickCount={7} allowDecimals={false} tick={CHART_AXIS} tickLine={false} axisLine={{ stroke: CHART_GRID }} />
          <YAxis domain={[0, max || 1]} tick={CHART_AXIS} tickFormatter={compactAmount} tickLine={false} axisLine={false} width={48} />
          <Tooltip content={<BudgetTooltip />} cursor={{ stroke: CHART_GRID }} />
          {budget != null && (
            <ReferenceLine
              y={budget}
              stroke={CHART_SERIES.budget}
              strokeWidth={2}
              label={{ value: t("Plafond"), position: "insideTopRight", fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            />
          )}
          <Line
            type="linear"
            dataKey="cumulative"
            name={t("Consommé cumulé")}
            stroke={CHART_SERIES.consumed}
            strokeWidth={2}
            strokeLinecap="round"
            dot={false}
            activeDot={{ r: 5, stroke: "hsl(var(--card))", strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
