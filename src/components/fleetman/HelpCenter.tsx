"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarClock,
  Car,
  ChevronDown,
  Clock,
  CreditCard,
  LifeBuoy,
  Mail,
  Phone,
  Rocket,
  Route,
  Search,
  Wallet,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { GLOSSARY, HELP_ARTICLES, HELP_TOPICS, ROLE_GUIDES, ROLE_TITLES, type HelpTopic } from "@/lib/help/content";
import type { UserRole } from "@/lib/types";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = { Rocket, Building2, Car, Route, CalendarClock, AlertTriangle, Wallet, CreditCard, WifiOff };
const ROLES: UserRole[] = ["FLEET_ADMIN", "FLEET_MANAGER", "FLEET_DRIVER", "FLEET_SUPER_ADMIN"];
const SUPPORT_EMAIL = "contact@fleetman.cm";

function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Centre d'aide : recherche, guide de démarrage par rôle, rubriques, questions fréquentes,
 * glossaire et contact. Dans le tableau de bord, le guide du rôle connecté s'ouvre en premier
 * et les liens mènent directement aux écrans concernés.
 */
export function HelpCenter({ role, inDashboard = false }: { role?: UserRole | null; inDashboard?: boolean }) {
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<HelpTopic | null>(null);
  const [guideRole, setGuideRole] = useState<UserRole>(role ?? "FLEET_MANAGER");
  const [open, setOpen] = useState<string | null>(null);

  // Dans le tableau de bord, chaque rôle ne voit que les questions qui le concernent
  // (l'abonnement, par exemple, ne regarde que l'administrateur de l'entreprise).
  const visibleArticles = useMemo(
    () => HELP_ARTICLES.filter((a) => !inDashboard || !role || !a.roles || a.roles.includes(role)),
    [inDashboard, role]
  );
  const articles = useMemo(() => {
    const q = normalize(query.trim());
    return visibleArticles.filter((a) => !topic || a.topic === topic).filter(
      (a) => !q || normalize(`${t(a.q)} ${t(a.a)}`).includes(q) || normalize(`${a.q} ${a.a}`).includes(q)
    );
  }, [query, topic, t, visibleArticles]);

  const grouped = HELP_TOPICS.map((tp) => ({ ...tp, items: articles.filter((a) => a.topic === tp.id) })).filter((g) => g.items.length > 0);
  const counts = useMemo(() => {
    const map = new Map<HelpTopic, number>();
    visibleArticles.forEach((a) => map.set(a.topic, (map.get(a.topic) ?? 0) + 1));
    return map;
  }, [visibleArticles]);
  const filtering = query.trim().length > 0 || topic !== null;
  const reportHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t("Signalement FleetMan"))}${role ? encodeURIComponent(` · ${t(ROLE_TITLES[role])}`) : ""}`;

  return (
    <div className="space-y-12">
      {/* Recherche */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-fleet-dark px-6 py-10 text-white shadow-dashboard sm:px-10 sm:py-14">
        <LifeBuoy className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 text-white/10" strokeWidth={1} aria-hidden="true" />
        <p className="text-sm font-medium uppercase tracking-wider text-white/70">{t("Centre d'aide")}</p>
        <h1 className="mt-2 max-w-2xl font-display text-3xl font-bold sm:text-4xl">{t("Comment pouvons-nous vous aider ?")}</h1>
        <p className="mt-2 max-w-2xl text-white/80">
          {t("Guides pas à pas, réponses aux questions fréquentes et contact avec notre équipe.")}
        </p>
        <div className="relative mt-6 max-w-2xl">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={inDashboard && role && role !== "FLEET_ADMIN" ? t("Rechercher : tournée, document, budget…") : t("Rechercher : tournée, document, budget, abonnement…")}
            aria-label={t("Rechercher dans l'aide")}
            className="h-14 w-full rounded-2xl border-0 bg-white pl-12 dark:bg-card pr-12 text-base text-foreground shadow-lg outline-none ring-0 placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-white/40"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label={t("Effacer")} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Planifier une tournée", "Documents obligatoires", "Hors ligne", ...(inDashboard && role && role !== "FLEET_ADMIN" ? [] : ["Changer de plan"])].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setQuery(t(chip).split(" ").slice(0, 2).join(" "))}
              className="rounded-full bg-white/15 px-3 py-1 text-sm text-white backdrop-blur transition hover:bg-white/25"
            >
              {t(chip)}
            </button>
          ))}
        </div>
      </section>

      {/* Par où commencer */}
      {!filtering && (
        <section>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold">{t("Par où commencer ?")}</h2>
              <p className="text-muted-foreground">{t("Les étapes clés selon votre rôle.")}</p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1" role="tablist">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={guideRole === r}
                  onClick={() => setGuideRole(r)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition",
                    guideRole === r ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t(ROLE_TITLES[r])}
                </button>
              ))}
            </div>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ROLE_GUIDES[guideRole].map((step, i) => {
              const content = (
                <div className="flex h-full gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-dashboard transition hover:border-primary/40">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display font-bold text-primary">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="font-semibold">{t(step.title)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{t(step.text)}</p>
                    {inDashboard && step.href && role === guideRole && (
                      <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary">
                        {t("Ouvrir")} <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              );
              return (
                <li key={step.title}>
                  {inDashboard && step.href && role === guideRole ? <Link href={step.href} className="block h-full">{content}</Link> : content}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Rubriques */}
      <section>
        <h2 className="mb-5 font-display text-2xl font-bold">{t("Parcourir par rubrique")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HELP_TOPICS.filter((tp) => (counts.get(tp.id) ?? 0) > 0).map((tp) => {
            const Icon = ICONS[tp.icon] ?? BookOpen;
            const active = topic === tp.id;
            return (
              <button
                key={tp.id}
                type="button"
                onClick={() => setTopic(active ? null : tp.id)}
                aria-pressed={active}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border bg-card p-4 text-left shadow-dashboard transition",
                  active ? "border-primary ring-2 ring-primary/20" : "border-border/60 hover:border-primary/40"
                )}
              >
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", active ? "bg-primary text-white" : "bg-primary/10 text-primary")}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{t(tp.title)}</span>
                  <span className="block text-sm text-muted-foreground">{t(tp.description)}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{counts.get(tp.id) ?? 0} {t("articles")}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Questions fréquentes */}
      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">{t("Questions fréquentes")}</h2>
            <p className="text-muted-foreground">
              {articles.length} {t("réponse(s)")}
              {topic ? ` · ${t(HELP_TOPICS.find((x) => x.id === topic)!.title)}` : ""}
            </p>
          </div>
          {filtering && (
            <button type="button" onClick={() => { setQuery(""); setTopic(null); }} className="text-sm font-medium text-primary hover:underline">
              {t("Réinitialiser")}
            </button>
          )}
        </div>
        {grouped.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <p className="font-medium">{t("Aucune réponse ne correspond à votre recherche.")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("Reformulez, ou écrivez-nous : nous répondons sous un jour ouvré.")}</p>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map((group) => (
              <div key={group.id}>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t(group.title)}</h3>
                <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-dashboard">
                  {group.items.map((a) => {
                    const key = `${a.topic}-${a.q}`;
                    const expanded = open === key;
                    return (
                      <div key={key}>
                        <button
                          type="button"
                          onClick={() => setOpen(expanded ? null : key)}
                          aria-expanded={expanded}
                          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium transition hover:bg-muted/40"
                        >
                          <span>{t(a.q)}</span>
                          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                        </button>
                        {expanded && <p className="px-5 pb-5 leading-relaxed text-muted-foreground">{t(a.a)}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Glossaire */}
      {!filtering && (
        <section>
          <h2 className="mb-5 font-display text-2xl font-bold">{t("Glossaire")}</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            {GLOSSARY.map((g) => (
              <div key={g.term} className="rounded-2xl border border-border/60 bg-card p-4 shadow-dashboard">
                <dt className="font-semibold">{t(g.term)}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{t(g.definition)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* Contact */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-dashboard lg:col-span-2">
          <h2 className="font-display text-2xl font-bold">{t("Besoin d'un coup de main ?")}</h2>
          <p className="mt-1 text-muted-foreground">{t("Notre équipe vous répond du lundi au vendredi, de 8 h à 18 h (heure de Douala).")}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="rounded-xl border border-border/60 p-4 transition hover:border-primary/40">
              <Mail className="h-5 w-5 text-primary" />
              <p className="mt-2 font-semibold">{t("Email")}</p>
              <p className="text-sm text-muted-foreground">{SUPPORT_EMAIL}</p>
            </a>
            <a href="tel:+2376000000" className="rounded-xl border border-border/60 p-4 transition hover:border-primary/40">
              <Phone className="h-5 w-5 text-primary" />
              <p className="mt-2 font-semibold">{t("Téléphone")}</p>
              <p className="text-sm text-muted-foreground">+237 6XX XX XX XX</p>
            </a>
            <Link href="/guide-demarrage" className="rounded-xl border border-border/60 p-4 transition hover:border-primary/40">
              <BookOpen className="h-5 w-5 text-primary" />
              <p className="mt-2 font-semibold">{t("Guide de démarrage")}</p>
              <p className="text-sm text-muted-foreground">{t("Premiers pas")}</p>
            </Link>
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-2xl bg-fleet-dark p-6 text-white shadow-dashboard">
          <div>
            <Clock className="h-6 w-6 text-white/80" />
            <p className="mt-3 font-display text-xl font-bold">{t("Un problème bloquant ?")}</p>
            <p className="mt-1 text-sm text-white/70">
              {t("Décrivez ce que vous faisiez et ce qui s'est passé : nous traitons les incidents bloquants en priorité, sous 4 heures ouvrées.")}
            </p>
          </div>
          <a href={reportHref} className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-fleet-dark transition hover:bg-white/90">
            {t("Signaler un problème")} <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
