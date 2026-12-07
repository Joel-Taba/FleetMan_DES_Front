import type { Metadata, Viewport } from "next";
import { AppProviders } from "./providers";
import { DevServiceWorkerCleanup } from "@/components/DevServiceWorkerCleanup";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "FleetMan | Vehicle fleet management",
  description:
    "Fleet management solution for transport companies in Africa",
  applicationName: "FleetMan",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FleetMan",
  },
  icons: {
    icon: "/assets/logo-fleetman-192.png",
    shortcut: "/assets/logo-fleetman-192.png",
    apple: "/assets/logo-fleetman-192.png",
  },
  // L'application a son propre sélecteur de langue : la traduction automatique du
  // navigateur (Google Traduction) remplace les nœuds texte par des <font>, ce qui fait
  // planter React (« removeChild … is not a child of this node »).
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1e3a5f" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1620" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" translate="no" className="notranslate" suppressHydrationWarning>
      <head>
        {/* Pose la classe « dark » avant la première peinture (pas de flash du mauvais thème). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <DevServiceWorkerCleanup />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
