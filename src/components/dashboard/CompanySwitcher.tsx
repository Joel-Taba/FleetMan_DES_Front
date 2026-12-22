"use client";

import { useState } from "react";
import { Building2, Check, Loader2 } from "lucide-react";
import {
  applySwitchedSession,
  getCurrentWorkContext,
  switchWorkContext,
  type SwitchOutcome,
  type WorkContext,
  type WorkContexts,
} from "@/lib/auth/contexts";
import { useWorkContexts } from "@/lib/auth/use-work-contexts";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { usePopover } from "./use-popover";

function isCurrent(ctx: WorkContext, data: WorkContexts): boolean {
  if (ctx.current) return true;
  const organizationId = data.current?.organizationId ?? getCurrentWorkContext().organizationId;
  return !!organizationId && ctx.organizationId === organizationId;
}

/** Texte d'erreur d'un changement de contexte refusé (partagé avec le sélecteur de flotte). */
export function switchErrorText(outcome: SwitchOutcome, t: (key: string) => string): string | null {
  switch (outcome.kind) {
    case "denied":
      return outcome.message || t("Vous n'avez pas accès à cette entreprise ou à cette flotte.");
    case "pending":
      return t("Des modifications hors ligne ne sont pas encore envoyées. Attendez la synchronisation avant de changer.");
    case "error":
      return outcome.message || t("Le changement a échoué. Réessayez.");
    case "unsupported":
      return t("Le changement n'est pas disponible sur ce serveur.");
    default:
      return null;
  }
}

/**
 * « Changer d'entreprise » : visible seulement si la personne a plusieurs entreprises.
 * Les entreprises non éligibles sont grisées avec leur motif ; un choix obtient de NOUVEAUX jetons
 * (le contexte est lu dans le jeton signé) puis recharge l'espace.
 */
export function CompanySwitcher({ buttonClassName }: { buttonClassName?: string }) {
  const { t } = useLang();
  const data = useWorkContexts();
  const { open, setOpen, rootRef, buttonRef } = usePopover();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  if (hidden || !data || data.contexts.length < 2) return null;

  const choose = async (ctx: WorkContext) => {
    if (busy || ctx.eligible === false || isCurrent(ctx, data)) return;
    setBusy(ctx.organizationId);
    setError(null);
    // Espace (tenantId) pris dans la réponse de me/contexts, jamais dans la session courante.
    // Personne rattachée à des agences seulement : pas de jeton d'entreprise, on prend son agence
    // principale (ou la première) ; sinon jeton de toute l'entreprise (agencyId null).
    const agencies = ctx.agencies ?? [];
    const agencyId =
      ctx.organizationWide === false && agencies.length > 0
        ? (agencies.find((a) => a.headquarter) ?? agencies[0]).agencyId
        : null;
    const outcome = await switchWorkContext({ tenantId: ctx.tenantId, organizationId: ctx.organizationId, agencyId });
    if (outcome.kind === "ok") {
      await applySwitchedSession(outcome.session);
      return;
    }
    if (outcome.kind === "mfa") {
      window.location.assign(outcome.url);
      return;
    }
    setBusy(null);
    if (outcome.kind === "unsupported") {
      setHidden(true);
      return;
    }
    setError(switchErrorText(outcome, t));
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-label={t("Changer d'entreprise")}
        title={t("Changer d'entreprise")}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="fm-company-switcher"
        onClick={() => {
          setError(null);
          setOpen((v) => !v);
        }}
      >
        <Building2 className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <div
          id="fm-company-switcher"
          role="dialog"
          aria-label={t("Changer d'entreprise")}
          className="absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border/60 bg-card p-2 shadow-xl"
        >
          <p className="px-2 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("Changer d'entreprise")}
          </p>
          <ul className="max-h-[60vh] space-y-0.5 overflow-y-auto">
            {data.contexts.map((ctx) => {
              const current = isCurrent(ctx, data);
              const disabled = ctx.eligible === false;
              const name = ctx.organizationName || ctx.organizationCode || ctx.organizationId;
              return (
                <li key={`${ctx.tenantId}:${ctx.organizationId}`}>
                  <button
                    type="button"
                    disabled={disabled || busy != null}
                    aria-current={current ? "true" : undefined}
                    onClick={() => void choose(ctx)}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      current ? "bg-primary/10 text-primary" : "hover:bg-muted",
                      disabled && "cursor-not-allowed opacity-55 hover:bg-transparent"
                    )}
                  >
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{name}</span>
                      {current && <span className="block text-xs text-muted-foreground">{t("Entreprise actuelle")}</span>}
                      {disabled && (
                        <span className="block text-xs text-muted-foreground">
                          {ctx.reason || t("Non disponible pour FleetMan")}
                        </span>
                      )}
                    </span>
                    {busy === ctx.organizationId ? (
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-label={t("Changement en cours")} />
                    ) : current ? (
                      <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {error && (
            <p role="alert" className="mx-1 mt-1.5 rounded-lg bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
