"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Camera, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SecureImage } from "@/components/ui/secure-image";

export type ProfileStat = { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode };
export type ProfileMeta = { icon: LucideIcon; text: ReactNode; mono?: boolean };

/**
 * En-tête des fiches (chauffeur, gestionnaire, véhicule) : bandeau, photo en surimpression,
 * identité, coordonnées, actions et chiffres clés dans une seule carte.
 */
export function ProfileHero({
  backHref,
  backLabel,
  media,
  title,
  subtitle,
  badges,
  meta,
  actions,
  stats,
  notice,
}: {
  backHref?: string;
  backLabel?: string;
  media: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  badges?: ReactNode;
  meta?: ProfileMeta[];
  actions?: ReactNode;
  stats?: ProfileStat[];
  notice?: ReactNode;
}) {
  return (
    <div className="space-y-4">
      {backHref && (
        <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> {backLabel}
        </Link>
      )}
      <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-dashboard">
        <div className="relative h-24 bg-gradient-to-r from-primary via-primary/90 to-sky-400 sm:h-28">
          <div
            aria-hidden
            className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:18px_18px]"
          />
          <div aria-hidden className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" />
        </div>
        <div className="flex flex-col gap-4 px-4 pb-5 sm:flex-row sm:items-end sm:px-6">
          <div className="relative z-10 -mt-12 shrink-0 self-start sm:-mt-14">{media}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words font-display text-2xl font-bold">{title}</h1>
              {badges}
            </div>
            {subtitle && <div className="mt-0.5 text-sm text-muted-foreground">{subtitle}</div>}
            {meta && meta.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {meta.map(({ icon: Icon, text, mono }, i) => (
                  <span key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-3 py-1">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className={cn("truncate", mono && "font-mono text-xs")}>{text}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{actions}</div>}
        </div>
        {notice && <div className="px-4 pb-4 sm:px-6">{notice}</div>}
        {stats && stats.length > 0 && (
          <dl className="grid grid-cols-2 border-t border-border/60 sm:grid-cols-4">
            {stats.map(({ icon: Icon, label, value, hint }, i) => (
              <div
                key={label}
                className={cn(
                  "flex items-center gap-3 px-4 py-4 sm:px-6",
                  i % 2 === 1 && "border-l border-border/60",
                  i >= 2 && "border-t border-border/60 sm:border-t-0",
                  i >= 1 && "sm:border-l"
                )}
              >
                <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary min-[420px]:flex">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <dt className="line-clamp-2 text-xs text-muted-foreground">{label}</dt>
                  <dd className="line-clamp-2 break-words font-display text-base font-semibold">{value}</dd>
                  {hint && <dd className="line-clamp-2 text-xs text-muted-foreground">{hint}</dd>}
                </div>
              </div>
            ))}
          </dl>
        )}
      </section>
    </div>
  );
}

/** Photo ronde-carrée de la fiche, ou initiales ; bouton d'envoi de photo optionnel. */
export function ProfileAvatar({
  photoUrl,
  initials,
  onUpload,
  uploadLabel,
}: {
  photoUrl?: string | null;
  initials: string;
  onUpload?: () => void;
  uploadLabel?: string;
}) {
  return (
    <div className="relative">
      {photoUrl ? (
        <SecureImage
          src={photoUrl}
          alt=""
          className="h-24 w-24 rounded-2xl object-cover shadow-lg ring-4 ring-card sm:h-28 sm:w-28"
          fallback={
            <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-card bg-gradient-to-br from-primary/10 to-primary/25 font-display text-3xl font-bold text-primary shadow-lg ring-4 ring-card sm:h-28 sm:w-28">
              {initials}
            </div>
          }
        />
      ) : (
        <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-card bg-gradient-to-br from-primary/10 to-primary/25 font-display text-3xl font-bold text-primary shadow-lg ring-4 ring-card sm:h-28 sm:w-28">
          {initials}
        </div>
      )}
      {onUpload && (
        <button
          type="button"
          onClick={onUpload}
          aria-label={uploadLabel}
          title={uploadLabel}
          className="absolute -bottom-2 -right-2 rounded-xl border bg-card p-2 shadow-md transition-colors hover:bg-muted"
        >
          <Camera className="h-4 w-4 text-primary" />
        </button>
      )}
    </div>
  );
}

/** Liste « libellé / valeur » avec icônes, pour la carte d'informations latérale. */
export function InfoList({ items }: { items: { icon: LucideIcon; label: string; value: ReactNode; mono?: boolean }[] }) {
  return (
    <dl className="divide-y divide-border/60">
      {items.map(({ icon: Icon, label, value, mono }) => (
        <div key={label} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={cn("break-words text-sm font-medium", mono && "font-mono text-xs")}>{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
