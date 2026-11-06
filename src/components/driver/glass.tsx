"use client";

/**
 * « FleetMan Glass » : briques visuelles de l'espace chauffeur (fond marine, surfaces
 * givrées, pilules). Purement présentationnelles : aucune donnée, aucune règle métier.
 */

import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronRight, Minus, Plus, type LucideIcon } from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

/* ------------------------------------------------------------------ classes */

export const glassCardClass =
  "relative rounded-[24px] border border-white/[0.14] bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_40px_-20px_rgba(2,12,22,0.75)] backdrop-blur-xl";

export const glassTileClass = "rounded-2xl border border-white/10 bg-white/[0.06]";

const fieldBase =
  "w-full rounded-2xl border border-white/15 bg-[#06192A]/55 px-4 text-sm text-[#F5F9FC] placeholder:text-white/40 shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)] outline-none transition focus:border-[#2696E4] focus:ring-2 focus:ring-[#2696E4]/60 disabled:opacity-50";

export const glassInputClass = cn(fieldBase, "h-12");
export const glassSelectClass = cn(fieldBase, "h-12 cursor-pointer");
export const glassTextareaClass = cn(fieldBase, "min-h-[88px] py-3");
export const glassLabelClass = "mb-1.5 block text-sm font-medium text-white/80";

/* ------------------------------------------------------------------- tones */

export type GlassTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_BADGE: Record<GlassTone, string> = {
  success: "border-[#34D399]/30 bg-[#34D399]/15 text-[#6EE7B7]",
  warning: "border-[#FBBF24]/30 bg-[#FBBF24]/15 text-[#FCD34D]",
  danger: "border-[#F87171]/35 bg-[#F87171]/15 text-[#FCA5A5]",
  info: "border-[#8CCBF5]/30 bg-[#2696E4]/20 text-[#BFE3FB]",
  neutral: "border-white/15 bg-white/10 text-white/75",
};

export const TONE_TILE: Record<GlassTone, string> = {
  success: "bg-[#34D399]/15 text-[#6EE7B7]",
  warning: "bg-[#FBBF24]/15 text-[#FCD34D]",
  danger: "bg-[#F87171]/15 text-[#FCA5A5]",
  info: "bg-[#2696E4]/20 text-[#8CCBF5]",
  neutral: "bg-white/10 text-white/80",
};

/** Correspondance avec les variantes de Badge déjà utilisées par la logique existante. */
export function toneFromVariant(variant: string | null | undefined): GlassTone {
  switch (variant) {
    case "success":
      return "success";
    case "warning":
      return "warning";
    case "destructive":
      return "danger";
    case "default":
      return "info";
    default:
      return "neutral";
  }
}

/* -------------------------------------------------------------- primitives */

export function GlassCard({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn(glassCardClass, className)} {...props}>
      {children}
    </div>
  );
}

export function GlassBadge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: GlassTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur",
        TONE_BADGE[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-[#A9DBFB] to-[#5BB4F0] font-semibold text-[#0A2334] shadow-[0_12px_30px_-12px_rgba(91,180,240,0.85),inset_0_1px_0_rgba(255,255,255,0.6)] hover:brightness-105",
  secondary:
    "border border-white/15 bg-white/10 font-medium text-white backdrop-blur-xl hover:bg-white/15",
  danger: "border border-[#F87171]/40 bg-[#F87171]/20 font-semibold text-[#FECACA] hover:bg-[#F87171]/30",
  ghost: "font-medium text-white/70 hover:bg-white/10 hover:text-white",
};

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-14 px-6 text-base",
};

export function glassButtonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2696E4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A2334] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
    BUTTON_VARIANT[variant],
    BUTTON_SIZE[size],
    className
  );
}

type GlassButtonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /** Flèche finale dans une pastille sombre, comme le « Checkout → » de la maquette. */
  arrow?: boolean;
  href?: string;
  className?: string;
  children: React.ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">;

function ButtonInner({
  icon: Icon,
  arrow,
  variant,
  size,
  children,
}: Pick<GlassButtonProps, "icon" | "arrow" | "variant" | "size" | "children">) {
  return (
    <>
      {Icon ? <Icon className={size === "lg" ? "h-5 w-5" : "h-4 w-4"} aria-hidden="true" /> : null}
      <span className={cn("truncate", arrow && "flex-1 text-left")}>{children}</span>
      {arrow ? (
        <span
          className={cn(
            "-mr-3 flex items-center justify-center rounded-full",
            size === "lg" ? "h-10 w-10" : "h-8 w-8",
            variant === "primary" ? "bg-[#0A2334] text-[#A9DBFB]" : "bg-white/15 text-white"
          )}
          aria-hidden="true"
        >
          <ArrowRight className="h-4 w-4" />
        </span>
      ) : null}
    </>
  );
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(function GlassButton(
  { variant = "primary", size = "md", icon, arrow, href, className, children, type, ...props },
  ref
) {
  const classes = glassButtonClass(variant, size, className);
  const inner = (
    <ButtonInner icon={icon} arrow={arrow} variant={variant} size={size}>
      {children}
    </ButtonInner>
  );
  if (href) {
    return (
      <Link href={href} className={classes}>
        {inner}
      </Link>
    );
  }
  return (
    <button ref={ref} type={type ?? "button"} className={classes} {...props}>
      {inner}
    </button>
  );
});

/** Bouton rond givré (retour, menu, cloche). Badge numérique facultatif. */
export function GlassIconButton({
  icon: Icon,
  label,
  href,
  onClick,
  badge,
  external,
  className,
}: {
  icon: LucideIcon;
  label: string;
  href?: string;
  onClick?: () => void;
  badge?: number;
  external?: boolean;
  className?: string;
}) {
  const classes = cn(
    "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] backdrop-blur-xl transition hover:bg-white/15 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2696E4]",
    className
  );
  const content = (
    <>
      <Icon className="h-5 w-5" aria-hidden="true" />
      {badge && badge > 0 ? (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#2696E4] px-1 text-[10px] font-bold text-white ring-2 ring-[#0F3552]">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </>
  );
  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={classes} aria-label={label}>
        {content}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={classes} aria-label={label}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={classes} aria-label={label}>
      {content}
    </button>
  );
}

/* ---------------------------------------------------------------- headings */

/** Titre de page d'onglet : grand titre, sous-titre en bleu doux. */
export function PageIntro({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? <p className="text-sm font-medium text-[#8CCBF5]">{eyebrow}</p> : null}
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight text-[#F5F9FC]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-white/60">{subtitle}</p> : null}
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}

/** Titre centré avec bouton retour rond, pour les écrans de détail. */
export function ScreenTitle({
  title,
  subtitle,
  backHref,
  right,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  backHref?: string;
  right?: React.ReactNode;
}) {
  const { t } = useLang();
  return (
    <div className="flex items-center gap-3">
      {backHref ? <GlassIconButton icon={ArrowLeft} label={t("Retour")} href={backHref} /> : <span className="w-11 shrink-0" />}
      <div className="min-w-0 flex-1 text-center">
        <h1 className="truncate font-display text-lg font-semibold text-[#F5F9FC]">{title}</h1>
        {subtitle ? <p className="line-clamp-2 text-xs text-[#8CCBF5]">{subtitle}</p> : null}
      </div>
      {right ?? <span className="w-11 shrink-0" />}
    </div>
  );
}

export function SectionTitle({
  title,
  href,
  linkLabel,
  className,
}: {
  title: React.ReactNode;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  const { t } = useLang();
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-3", className)}>
      <h2 className="font-display text-lg font-semibold text-[#F5F9FC]">{title}</h2>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-[#8CCBF5] hover:text-white">
          {linkLabel ?? t("Voir tout")}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ blocks */

/** Pastille d'action rapide : tuile arrondie + libellé, comme les catégories de la maquette. */
export function IconChip({
  href,
  icon: Icon,
  label,
  active,
  badge,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  active?: boolean;
  badge?: number;
}) {
  return (
    <Link href={href} className="group flex min-w-0 flex-col items-center gap-2 text-center">
      <span
        className={cn(
          "relative flex h-[58px] w-[58px] items-center justify-center rounded-[20px] border shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] backdrop-blur-xl transition group-hover:-translate-y-0.5 group-active:scale-95",
          active
            ? "border-[#8CCBF5]/50 bg-gradient-to-b from-[#A9DBFB] to-[#5BB4F0] text-[#0A2334]"
            : "border-white/15 bg-white/[0.08] text-[#8CCBF5] group-hover:bg-white/[0.12]"
        )}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
        {badge && badge > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FBBF24] px-1 text-[10px] font-bold text-[#0A2334] ring-2 ring-[#0F3552]">
            {badge > 9 ? "9+" : badge}
          </span>
        ) : null}
      </span>
      <span className="line-clamp-2 text-[11px] font-medium leading-tight text-white/80">{label}</span>
    </Link>
  );
}

export type StatItem = { icon: LucideIcon; label: string; value: React.ReactNode };

/** Rangée de chiffres séparés par de fins traits verticaux. */
export function StatRow({ items, className }: { items: StatItem[]; className?: string }) {
  return (
    <GlassCard className={cn("flex divide-x divide-white/10 px-1 py-4", className)}>
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 text-center">
          <item.icon className="h-5 w-5 text-[#8CCBF5]" aria-hidden="true" />
          <span className="max-w-full truncate font-display text-[15px] font-semibold text-[#F5F9FC]">{item.value}</span>
          <span className="max-w-full truncate text-[11px] text-white/55">{item.label}</span>
        </div>
      ))}
    </GlassCard>
  );
}

/** Tuile d'icône teintée (début de ligne de liste). */
export function IconTile({
  icon: Icon,
  tone = "info",
  className,
}: {
  icon: LucideIcon;
  tone?: GlassTone;
  className?: string;
}) {
  return (
    <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", TONE_TILE[tone], className)}>
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

/** Ligne de liste givrée : tuile, titre, sous-titre, élément final. */
export function GlassListItem({
  leading,
  title,
  subtitle,
  trailing,
  href,
  highlight,
  className,
  children,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  highlight?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center gap-3">
        {leading}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold text-[#F5F9FC]">{title}</div>
          {subtitle ? <div className="mt-0.5 truncate text-xs text-white/55">{subtitle}</div> : null}
        </div>
        {trailing}
        {href ? <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden="true" /> : null}
      </div>
      {children}
    </>
  );
  const classes = cn(
    glassCardClass,
    "block rounded-[20px] p-3 pr-4",
    highlight && "border-[#8CCBF5]/45 bg-[#2696E4]/[0.14]",
    href && "transition hover:bg-white/[0.1] active:scale-[0.99]",
    className
  );
  if (href) {
    return (
      <Link href={href} className={classes}>
        {body}
      </Link>
    );
  }
  return <div className={classes}>{body}</div>;
}

export function GlassEmpty({
  icon: Icon,
  title,
  text,
  action,
  className,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  text?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <GlassCard className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="flex h-16 w-16 items-center justify-center rounded-[22px] border border-white/15 bg-white/10 text-[#8CCBF5]">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </span>
      <p className="mt-4 font-display text-base font-semibold text-[#F5F9FC]">{title}</p>
      {text ? <p className="mt-1 max-w-xs text-sm text-white/60">{text}</p> : null}
      {action ? <div className="mt-5 w-full max-w-xs">{action}</div> : null}
    </GlassCard>
  );
}

/** Pilule − / valeur / + pour les quantités ; la saisie directe reste possible. */
export function GlassStepper({
  value,
  placeholder,
  min,
  max,
  onChange,
  ariaLabel,
}: {
  /** Valeur saisie ("" = valeur par défaut, affichée en placeholder). */
  value: string;
  placeholder: number;
  min?: number;
  max?: number;
  onChange: (next: string) => void;
  ariaLabel?: string;
}) {
  const { t } = useLang();
  const current = value !== "" ? Number(value) : placeholder;
  const clamp = (n: number) => Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
  const step = "flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 active:scale-95 disabled:opacity-40";
  return (
    <div className="flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-[#06192A]/55 p-1">
      <button type="button" className={step} onClick={() => onChange(String(clamp(current - 1)))} disabled={min !== undefined && current <= min} aria-label={t("Diminuer")}>
        <Minus className="h-4 w-4" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        aria-label={ariaLabel}
        placeholder={String(placeholder)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-12 bg-transparent text-center font-display text-base font-semibold text-[#F5F9FC] outline-none placeholder:text-white/70 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button type="button" className={step} onClick={() => onChange(String(clamp(current + 1)))} disabled={max !== undefined && current >= max} aria-label={t("Augmenter")}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Message de retour (succès ou erreur) en verre teinté. */
export function GlassNotice({ tone, children, className }: { tone: GlassTone; children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("rounded-2xl border px-4 py-3 text-sm", TONE_BADGE[tone], className)} role={tone === "danger" ? "alert" : "status"}>
      {children}
    </p>
  );
}
