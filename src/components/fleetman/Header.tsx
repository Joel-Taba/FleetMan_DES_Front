"use client";

import { LanguageSelect } from "@/components/LanguageSelect";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useState } from "react";
import Link from "next/link";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";

const navLinks = [
  { href: "#accueil", label: "Accueil" },
  { href: "#fonctionnalites", label: "Fonctionnalités" },
  { href: "#tarifs", label: "Tarifs" },
  { href: "#faq", label: "FAQ" },
  { href: "#contact", label: "Contact" },
];

export function Header() {
  const { t } = useLang();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="fixed inset-x-0 top-4 z-50 px-4">
        <div className="mx-auto flex max-w-6xl items-center gap-2 rounded-full border border-white/50 bg-white/70 p-2 pl-4 dark:border-white/10 dark:bg-card/75 shadow-xl backdrop-blur-md">
          <Logo showTagline={false} href="/" />

          <nav className="mx-auto hidden items-center gap-1 rounded-full bg-white/40 px-1.5 py-1 dark:bg-white/5 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-full px-2.5 py-2 text-sm font-medium text-foreground/75 xl:px-4 transition-colors hover:bg-primary hover:text-white"
              >
                {t(link.label)}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSelect className="text-white hover:bg-white/10 [&_option]:text-foreground" />
            <ThemeToggle buttonClassName="flex h-9 w-9 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-white/40 hover:text-foreground dark:hover:bg-white/10" />
            <Button variant="authWhite" size="sm" asChild>
              <Link href="/login">
                {t("Connexion")}
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="authWhite" size="sm" asChild>
              <Link href="/signup">
                {t("Inscription")}
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <button
            type="button"
            className="ml-auto rounded-full p-2 lg:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? t("Fermer le menu") : t("Ouvrir le menu")}
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </header>

      <div
        className={cn(
          "fixed inset-0 z-40 bg-fleet-dark/95 backdrop-blur-sm transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <nav className="flex flex-col items-center justify-center gap-6 pt-24">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-xl font-medium text-white"
              onClick={() => setMobileOpen(false)}
            >
              {t(link.label)}
            </a>
          ))}
          <div className="flex items-center gap-3">
            <LanguageSelect className="w-fit text-white hover:bg-white/10 [&_option]:text-foreground" />
            <ThemeToggle buttonClassName="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:bg-white/10" />
          </div>
          <Button variant="authWhite" size="lg" asChild>
            <Link href="/login" onClick={() => setMobileOpen(false)}>
              {t("Connexion")}
            </Link>
          </Button>
          <Button variant="authWhite" size="lg" asChild>
            <Link href="/signup" onClick={() => setMobileOpen(false)}>
              {t("Inscription")}
            </Link>
          </Button>
        </nav>
      </div>
    </>
  );
}
