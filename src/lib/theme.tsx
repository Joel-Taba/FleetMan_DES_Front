"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Thème clair / sombre de l'application web.
 *
 * - La préférence (« light », « dark » ou « system ») est gardée par navigateur dans localStorage.
 * - La classe `dark` est posée sur <html> AVANT le premier rendu par THEME_INIT_SCRIPT (layout racine),
 *   ce qui évite le flash du mauvais thème ; le provider prend ensuite le relais (changement de
 *   préférence, bascule du système, synchronisation entre onglets).
 * - Les couleurs passent par les jetons CSS de globals.css (`:root` et `.dark`) : un composant qui
 *   utilise bg-card, text-foreground, border-border... suit le thème sans rien faire. Pour un cas
 *   précis, utiliser la variante Tailwind `dark:` ou lire `resolvedTheme` via useTheme().
 */
export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "fleetman-theme";

/** Script inline exécuté dans <head> avant la peinture : même logique que applyTheme(). */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var d=p==="dark"||((p!=="light")&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

type ThemeValue = {
  /** Choix de l'utilisateur. */
  theme: ThemePreference;
  /** Thème réellement affiché (le système est résolu). */
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

function isPreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function readPreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isPreference(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Valeurs initiales neutres (identiques serveur / client) ; la vraie préférence est lue au montage.
  const [theme, setThemeState] = useState<ThemePreference>("system");
  const [systemDark, setSystemDark] = useState(false);
  // Tant que la préférence n'est pas lue, on ne touche pas à <html> (le script inline a déjà posé la classe).
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setThemeState(readPreference());
    setSystemDark(systemPrefersDark());
    setReady(true);

    let media: MediaQueryList | null = null;
    try {
      media = window.matchMedia("(prefers-color-scheme: dark)");
    } catch {
      media = null;
    }
    const onMedia = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    media?.addEventListener("change", onMedia);

    // Un autre onglet a changé le thème : on suit.
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) setThemeState(isPreference(e.newValue) ? e.newValue : "system");
    };
    window.addEventListener("storage", onStorage);
    return () => {
      media?.removeEventListener("change", onMedia);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    if (ready) applyTheme(resolvedTheme);
  }, [ready, resolvedTheme]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Stockage indisponible (navigation privée...) : le choix vaut pour la session en cours.
    }
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
