"use client";

// Paire validée pour les daltonismes et le contraste sur la surface des cartes.
export const CHART_SERIES = { budget: "#eb6834", consumed: "#2696e4" };
export const CHART_GRID = "hsl(var(--border))";
export const CHART_AXIS = { fontSize: 12, fill: "hsl(var(--muted-foreground))" };

export function compactAmount(value: number) {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} M`;
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)} k`;
  return String(value);
}

type TooltipPayload = { name?: string; value?: number; color?: string };

/** Infobulle commune : le texte reste à l'encre normale, seule la pastille porte la couleur. */
export function BudgetTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipPayload[]; label?: string | number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-muted-foreground">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden="true" />
          {p.name} : <span className="font-medium text-foreground">{Number(p.value ?? 0).toLocaleString()} XAF</span>
        </p>
      ))}
    </div>
  );
}
