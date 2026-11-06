"use client";

import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "default" | "success" | "warning" | "destructive" | "muted";

const TONE_ICON: Record<Tone, string> = {
  default: "bg-primary/10 text-primary",
  success: "bg-emerald-500/10 text-emerald-600",
  warning: "bg-warning/10 text-warning",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

const TONE_BAR: Record<Tone, string> = {
  default: "bg-primary",
  success: "bg-emerald-500",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground/40",
};

/** Bloc de page : titre sobre, contenu aéré, action facultative à droite. */
export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  children,
  className,
  flush = false,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** true : le contenu touche les bords (listes, tableaux). */
  flush?: boolean;
}) {
  return (
    <section className={cn("rounded-2xl border border-border/60 bg-card shadow-dashboard", className)}>
      <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-[18px] w-[18px]" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold leading-tight">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      <div className={flush ? "pb-2" : "px-5 pb-5"}>{children}</div>
    </section>
  );
}

/** Indicateur chiffré ; cliquable s'il a un lien. */
export function MetricTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  tone?: Tone;
  href?: string;
}) {
  const content = (
    <div
      className={cn(
        "flex h-full items-start gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-dashboard",
        href && "transition-colors hover:border-primary/40"
      )}
    >
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONE_ICON[tone])}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm leading-snug text-muted-foreground">{label}</p>
        <p className="font-display text-2xl font-bold leading-tight">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl">
      {content}
    </Link>
  ) : (
    content
  );
}

/** Jauge horizontale : le texte porte la valeur, la couleur n'est jamais seule. */
export function ProgressMeter({
  label,
  value,
  max = 100,
  display,
  tone = "default",
}: {
  label?: string;
  value: number;
  max?: number;
  display?: string;
  tone?: Tone;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div>
      {(label || display) && (
        <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
          <span className="truncate text-muted-foreground">{label}</span>
          <span className="shrink-0 font-medium tabular-nums">{display}</span>
        </div>
      )}
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className={cn("h-full rounded-full transition-all", TONE_BAR[tone])} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export type AttentionItem = {
  key: string;
  label: string;
  detail?: string;
  count?: number;
  icon: LucideIcon;
  tone: Tone;
  href?: string;
};

/** Liste de ce qui demande une action ; n'affiche que les éléments non nuls. */
export function AttentionList({ items, emptyMessage }: { items: AttentionItem[]; emptyMessage: string }) {
  if (items.length === 0) {
    return <p className="px-5 py-6 text-sm text-muted-foreground">{emptyMessage}</p>;
  }
  return (
    <ul className="divide-y divide-border/60">
      {items.map((item) => {
        const row = (
          <div className={cn("flex items-center gap-3 px-5 py-3", item.href && "transition-colors hover:bg-muted/40")}>
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONE_ICON[item.tone])}>
              <item.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{item.label}</p>
              {item.detail && <p className="truncate text-xs text-muted-foreground">{item.detail}</p>}
            </div>
            {item.count != null && <span className="font-display text-lg font-semibold tabular-nums">{item.count}</span>}
            {item.href && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
          </div>
        );
        return <li key={item.key}>{item.href ? <Link href={item.href}>{row}</Link> : row}</li>;
      })}
    </ul>
  );
}

/** Paire libellé / valeur des fiches en lecture seule. */
export function InfoRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium">{value || "-"}</dd>
    </div>
  );
}
