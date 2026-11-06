"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Fine barre de progression en haut de l'écran, dès le clic sur un lien interne et jusqu'à
 * l'affichage de la page suivante : un retour immédiat, même quand la page met du temps à charger.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [progress, setProgress] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      const next = new URL(href, window.location.origin);
      if (next.pathname === window.location.pathname && next.search === window.location.search) return;
      setProgress(8);
      if (timer.current) clearInterval(timer.current);
      // Avance vite au début puis ralentit : elle ne se complète qu'à l'arrivée de la page.
      timer.current = setInterval(() => setProgress((p) => (p == null ? p : Math.min(p + (90 - p) * 0.12, 90))), 200);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setProgress((p) => (p == null ? null : 100));
    const done = setTimeout(() => setProgress(null), 250);
    return () => clearTimeout(done);
  }, [pathname, search]);

  if (progress == null) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-primary shadow-[0_0_8px_hsl(var(--primary))] transition-[width] duration-200 ease-out" style={{ width: `${progress}%` }} />
    </div>
  );
}
