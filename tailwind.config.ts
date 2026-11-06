import type { Config } from "tailwindcss";

const config: Config = {
  // Thème sombre piloté par la classe « dark » sur <html> (voir src/lib/theme.tsx).
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        destructive: "hsl(var(--destructive))",
        "fleet-dark": "#1a2b3c",
        "fleet-primary": "#2696e4",
        // Fond crème en clair (#f7f5f0), marine profond en sombre : voir --fleet-cream dans globals.css.
        "fleet-cream": "rgb(var(--fleet-cream) / <alpha-value>)",
        "fleet-neutral": "#6B7280",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-outfit)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        soft: "0 8px 30px rgba(0, 0, 0, 0.08)",
        card: "0 4px 20px rgba(0, 0, 0, 0.05)",
        button: "0 4px 12px rgba(38, 150, 228, 0.3)",
        dashboard: "0 4px 24px rgba(26, 43, 60, 0.06)",
      },
      animation: {
        "fade-in-up": "fadeInUp 700ms ease-out forwards",
        "pulse-glow": "pulseGlow 2s ease-in-out infinite",
        "overlay-in": "overlayIn 180ms ease-out",
        "dialog-in": "dialogIn 200ms cubic-bezier(0.16, 1, 0.3, 1)",
        "sheet-in": "sheetIn 260ms cubic-bezier(0.16, 1, 0.3, 1)",
      },
      keyframes: {
        fadeInUp: {
          from: { opacity: "0", transform: "translateY(20px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        // Propriétés individuelles scale / translate : elles s'ajoutent au transform de centrage.
        overlayIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        dialogIn: {
          from: { opacity: "0", scale: "0.96" },
          to: { opacity: "1", scale: "1" },
        },
        sheetIn: {
          from: { opacity: "0", translate: "0 48px" },
          to: { opacity: "1", translate: "0 0" },
        },
        pulseGlow: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(38, 150, 228, 0.4)" },
          "50%": { boxShadow: "0 0 0 10px rgba(38, 150, 228, 0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
