"use client";

import { Boxes, BriefcaseBusiness, CircleUserRound, Factory, Grip, Truck, type LucideIcon } from "lucide-react";
import { LAUNCHER_APPS, launcherHref, type LauncherApp, type LauncherIcon } from "@/lib/apps/launcher-apps";
import { getCurrentWorkContext } from "@/lib/auth/contexts";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { usePopover } from "./use-popover";

const ICONS: Record<LauncherIcon, { icon: LucideIcon; tone: string }> = {
  inventory: { icon: Boxes, tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  factory: { icon: Factory, tone: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  erp: { icon: BriefcaseBusiness, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  account: { icon: CircleUserRound, tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  fleet: { icon: Truck, tone: "bg-primary/10 text-primary" },
};

function hrefOf(app: LauncherApp): string {
  return launcherHref(app, getCurrentWorkContext(), window.location.hostname);
}

/** Grille des applications Yowyob : ouvre l'application voulue dans la même entreprise et la même flotte. */
export function AppLauncher({ buttonClassName }: { buttonClassName?: string }) {
  const { t } = useLang();
  const { open, setOpen, rootRef, buttonRef } = usePopover();

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-label={t("Applications Yowyob")}
        title={t("Applications Yowyob")}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="fm-app-launcher"
        onClick={() => setOpen((v) => !v)}
      >
        <Grip className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <div
          id="fm-app-launcher"
          role="dialog"
          aria-label={t("Applications Yowyob")}
          className="absolute right-0 top-full z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-border/60 bg-card p-3 shadow-xl"
        >
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("Applications Yowyob")}
          </p>
          <ul className="grid grid-cols-3 gap-1.5">
            {LAUNCHER_APPS.map((app) => {
              const { icon: Icon, tone } = ICONS[app.icon];
              return (
                <li key={app.id}>
                  <a
                    href={app.url}
                    // Adresse calculée AU CLIC, avec l'entreprise et la flotte de la session à cet instant.
                    // (clic, clic milieu et menu contextuel « ouvrir dans un nouvel onglet »).
                    // Le menu reste monté : un lien retiré du DOM pendant le clic ne navigue pas.
                    onClick={(e) => {
                      e.currentTarget.href = hrefOf(app);
                    }}
                    onAuxClick={(e) => {
                      e.currentTarget.href = hrefOf(app);
                    }}
                    onContextMenu={(e) => {
                      e.currentTarget.href = hrefOf(app);
                    }}
                    title={t(app.description)}
                    className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-center outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", tone)}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="w-full truncate text-xs font-medium text-foreground">{t(app.name)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
