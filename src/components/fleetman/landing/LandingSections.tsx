"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  FileCheck2,
  Fuel,
  KeyRound,
  Languages,
  MapPinned,
  Monitor,
  Route,
  ShieldAlert,
  Smartphone,
  Truck,
  UserPlus,
  Wallet,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LicensePlate } from "@/components/dashboard/LicensePlate";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Tracé de route stylisé en fond (Douala → Edéa → Kribi), sans carte réelle. */
function RoutePattern({ className }: { className?: string }) {
  return (
    <svg aria-hidden className={className} viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" fill="none">
      <path d="M-40 520 C 180 470, 260 360, 420 340 S 700 380, 820 250 S 1040 90, 1260 70" stroke="currentColor" strokeWidth="2" strokeDasharray="2 12" strokeLinecap="round" />
      <path d="M-40 170 C 160 210, 300 120, 470 150 S 760 260, 930 210 S 1120 120, 1260 160" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1 10" strokeLinecap="round" opacity="0.6" />
      {[[420, 340], [820, 250], [1040, 118]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="5" fill="currentColor" />
      ))}
    </svg>
  );
}

// ── En-tête : le produit lui-même ────────────────────────────────────────────

export function LandingHero() {
  const { t } = useLang();
  return (
    <section id="accueil" className="relative overflow-hidden bg-fleet-dark pb-20 pt-32 text-white sm:pt-36 lg:pb-28">
      {/* Fond d'origine : la Terre vue de l'espace, Afrique au centre. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <Image src="/assets/africa-globe-hero.jpg" alt="" fill priority className="object-cover opacity-70" sizes="100vw" quality={75} />
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-fleet-dark/80 via-fleet-dark/45 to-fleet-dark/20" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-fleet-dark/30 via-transparent to-fleet-dark/60" />
      <div className="relative mx-auto max-w-7xl px-4 lg:px-8">
        <div className="min-w-0 max-w-2xl py-10 motion-safe:animate-fade-in-up lg:py-20">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-white backdrop-blur-md">
            <MapPinned className="h-3.5 w-3.5" /> {t("Gestion de flotte · Cameroun et Afrique centrale")}
          </p>
          <h1 className="mt-6 font-display text-4xl font-bold leading-[1.08] tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)] [text-wrap:balance] sm:text-5xl lg:text-[3.6rem]">
            {t("Chaque camion, chaque chauffeur, chaque livraison.")}{" "}
            <span className="text-sky-300">{t("Sous vos yeux.")}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85">
            {t("FleetMan relie le bureau du gestionnaire au téléphone du chauffeur : plannings, tournées multi-arrêts, incidents, carburant et documents, suivis en direct, même là où le réseau disparaît.")}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button asChild size="lg" className="gap-2">
              <Link href="/signup">{t("Créer le compte de mon entreprise")} <ArrowRight className="h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/40 bg-white/5 text-white backdrop-blur-sm hover:bg-white/15 hover:text-white">
              <Link href="#journee">{t("Voir une journée type")}</Link>
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
            {[t("Offre Découverte gratuite, sans limite de durée"), t("Application chauffeur Android et iPhone"), t("Français, anglais, allemand, espagnol")].map((item) => (
              <li key={item} className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> {item}</li>
            ))}
          </ul>
        </div>

      </div>
    </section>
  );
}

// ── Deux écrans, une même tournée ────────────────────────────────────────────

export function RoleSplit() {
  const { t } = useLang();
  const columns = [
    {
      icon: Monitor,
      who: t("Le gestionnaire, sur le web"),
      lead: t("Il organise, contrôle et décide."),
      items: [
        t("Planifie des tournées multi-arrêts avec les seuls véhicules et chauffeurs libres de la flotte"),
        t("Publie les plannings et voit qui a confirmé son poste"),
        t("Suit les positions et l'avancement des livraisons en direct"),
        t("Valide les pièces, les pleins et les dépenses"),
        t("Pilote budgets, entretiens et indicateurs par flotte"),
      ],
      tone: "bg-primary/10 text-primary",
    },
    {
      icon: Smartphone,
      who: t("Le chauffeur, sur son téléphone"),
      lead: t("Il exécute, déclare et prouve."),
      items: [
        t("Confirme ses postes et retrouve ses trajets du jour"),
        t("Enregistre chaque arrêt : arrivée, quantités livrées, photo de preuve"),
        t("Déclare un incident, un plein ou une dépense avec photo"),
        t("Garde les papiers de son véhicule et les exporte en PDF"),
        t("Continue à travailler sans réseau : tout part dès le retour de la couverture"),
      ],
      tone: "bg-warning/15 text-warning",
    },
  ];
  return (
    <section className="bg-muted/40 py-24">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">{t("Deux écrans, une même tournée")}</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">
            {t("Ce que l'un décide au bureau arrive aussitôt dans la cabine de l'autre.")}
          </h2>
        </div>
        <div className="mt-12 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-success motion-safe:animate-pulse" /> {t("synchronisé en direct")}
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {columns.map(({ icon: Icon, who, lead, items, tone }) => (
            <article key={who} className="min-w-0 rounded-2xl border border-border/70 bg-card p-7">
              <div className="flex items-center gap-3">
                <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", tone)}><Icon className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-display text-lg font-semibold">{who}</h3>
                  <p className="text-sm text-muted-foreground">{lead}</p>
                </div>
              </div>
              <ul className="mt-6 space-y-3">
                {items.map((item) => (
                  <li key={item} className="flex gap-3 text-[15px] leading-relaxed">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-primary" /> <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Une journée avec FleetMan ────────────────────────────────────────────────

export function DayTimeline() {
  const { t } = useLang();
  const events: { time: string; who: "G" | "C"; title: string; detail: string; km?: string }[] = [
    { time: "06:45", who: "C", title: t("Poste confirmé"), detail: t("Claire ouvre l'application et confirme son poste du jour sur DL-201-CC.") },
    { time: "07:30", who: "G", title: t("Départ enregistré"), detail: t("Tournée de trois livraisons vers Kribi, manifeste joint, relevés de départ saisis."), km: "0 km" },
    { time: "09:40", who: "C", title: t("Livraison à Edéa"), detail: t("Quantités livrées et photo de preuve ; le gestionnaire voit l'arrêt passer au vert."), km: "65 km" },
    { time: "11:15", who: "C", title: t("Crevaison déclarée"), detail: t("Incident avec photo, véhicule encore roulable : la mission continue."), km: "118 km" },
    { time: "11:20", who: "G", title: t("Incident pris en charge"), detail: t("Le dossier est ouvert, la position du camion suivie sur la carte.") },
    { time: "13:05", who: "C", title: t("Plein sans réseau"), detail: t("120 L, ticket photographié hors couverture ; envoyé automatiquement à la reconnexion."), km: "160 km" },
    { time: "16:30", who: "G", title: t("Retour au dépôt"), detail: t("321 km, carburant consommé calculé, dépense validée dans l'enveloppe de la flotte."), km: "321 km" },
  ];
  return (
    <section id="journee" className="relative overflow-hidden bg-fleet-dark py-24 text-white">
      <RoutePattern className="pointer-events-none absolute inset-0 h-full w-full text-white/[0.06]" />
      <div className="relative mx-auto max-w-6xl px-4 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-sky-300">{t("Une journée avec FleetMan")}</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">
              {t("Douala, Edéa, Kribi : une tournée suivie de bout en bout.")}
            </h2>
          </div>
          <div className="flex items-center gap-4 text-sm text-white/70">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> {t("Gestionnaire")}</span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> {t("Chauffeur")}</span>
          </div>
        </div>
        <ol className="relative mt-14 space-y-0 border-l-2 border-dashed border-white/20 pl-8 lg:ml-24">
          {events.map((e) => (
            <li key={e.time + e.title} className="relative pb-9 last:pb-0">
              <span className={cn("absolute -left-[41px] top-1 h-4 w-4 rounded-full ring-4 ring-fleet-dark", e.who === "G" ? "bg-sky-400" : "bg-amber-400")} />
              <span className="absolute -left-[150px] top-0 hidden w-24 text-right font-mono text-sm tabular-nums text-white/60 lg:block">{e.time}</span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-sm tabular-nums text-white/60 lg:hidden">{e.time}</span>
                <h3 className="font-display text-lg font-semibold">{e.title}</h3>
                {e.km && <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs text-white/70">{e.km}</span>}
              </div>
              <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-white/70">{e.detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ── Modules ──────────────────────────────────────────────────────────────────

export function ModuleGrid() {
  const { t } = useLang();
  const modules = [
    { icon: Truck, title: t("Parc et conformité"), text: t("Cycle de vie des véhicules, pièces obligatoires contrôlées, alertes avant expiration. Un véhicule sans assurance valide ne part pas.") },
    { icon: Route, title: t("Tournées multi-arrêts"), text: t("Créneaux sans conflit, manifeste par arrêt, preuves de livraison, échecs motivés, retour au dépôt calculé.") },
    { icon: CalendarClock, title: t("Plannings et postes"), text: t("Programmes publiés aux chauffeurs, accusés de réception, règles de temps de travail et absences datées.") },
    { icon: ShieldAlert, title: t("Incidents"), text: t("Dossier complet de la déclaration à la clôture, immobilisation automatique si le véhicule n'est plus roulable.") },
    { icon: Fuel, title: t("Carburant et entretiens"), text: t("Pleins avec ticket, consommation par véhicule, entretiens planifiés et suivis jusqu'à la remise en service.") },
    { icon: Wallet, title: t("Budgets et dépenses"), text: t("Enveloppe mensuelle par flotte, validation à deux niveaux, justificatif obligatoire, alertes de dépassement.") },
    { icon: BarChart3, title: t("Indicateurs"), text: t("Coût au kilomètre, disponibilité, consommation, conformité documentaire et score des chauffeurs.") },
    { icon: Building2, title: t("Flottes séparées"), text: t("Chaque gestionnaire voit ses flottes ; un chauffeur ne conduit que les véhicules de sa flotte.") },
    { icon: WifiOff, title: t("Hors ligne"), text: t("Le chauffeur déclare sans réseau ; tout est synchronisé automatiquement au retour de la couverture.") },
  ];
  return (
    <section id="fonctionnalites" className="bg-background py-24">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">{t("Fonctionnalités")}</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("Tout le métier de la flotte, dans un seul outil.")}</h2>
            <p className="mt-4 text-muted-foreground">{t("Conçu avec des transporteurs camerounais : montants en francs CFA, plaques locales, réseau intermittent et équipes réparties sur plusieurs villes.")}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {["LT-892-CE", "CE-456-AB", "GR-301-AA"].map((p) => <LicensePlate key={p} plate={p} className="text-xs" />)}
            </div>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-border/70 bg-border/70 sm:grid-cols-2">
            {modules.map(({ icon: Icon, title, text }) => (
              <article key={title} className="min-w-0 bg-card p-6 transition-colors hover:bg-muted/40">
                <Icon className="h-5 w-5 text-primary" />
                <h3 className="mt-4 font-display text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            ))}
            <article className="flex min-w-0 flex-col justify-between bg-primary p-6 text-primary-foreground">
              <Languages className="h-5 w-5" />
              <div>
                <h3 className="mt-4 font-display text-base font-semibold">{t("Quatre langues, thème clair ou sombre")}</h3>
                <p className="mt-1.5 text-sm leading-relaxed opacity-90">{t("Chacun choisit sa langue et son affichage, sur le web comme sur le téléphone.")}</p>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Mise en route ────────────────────────────────────────────────────────────

export function GettingStarted() {
  const { t } = useLang();
  const steps = [
    { icon: Building2, title: t("Créez le compte de l'entreprise"), text: t("L'administrateur inscrit l'entreprise ; l'équipe FleetMan valide la demande.") },
    { icon: Truck, title: t("Organisez vos flottes"), text: t("Créez vos flottes par ville ou par activité, enregistrez vos véhicules et confiez chaque flotte à un gestionnaire.") },
    { icon: KeyRound, title: t("Faites venir vos chauffeurs"), text: t("Chaque chauffeur s'inscrit depuis l'application avec le code de sa flotte ; le gestionnaire valide et lui remet son code d'activation.") },
    { icon: UserPlus, title: t("Planifiez et suivez"), text: t("Publiez le premier planning, lancez la première tournée et suivez-la en direct.") },
  ];
  return (
    <section className="border-y border-border/60 bg-muted/40 py-24">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">{t("Mise en route")}</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("De l'inscription à la première tournée, en quatre étapes.")}</h2>
        <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative min-w-0">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                {i < steps.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-border lg:block" />}
              </div>
              <Icon className="mt-6 h-5 w-5 text-muted-foreground" />
              <h3 className="mt-2 font-display text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ── Questions fréquentes ─────────────────────────────────────────────────────

export function LandingFaq() {
  const { t } = useLang();
  const [open, setOpen] = useState<number | null>(0);
  const items = [
    { q: t("Qui voit quelles données ?"), a: t("Chaque entreprise ne voit que ses propres données. L'administrateur voit toute l'entreprise, chaque gestionnaire uniquement ses flottes, chaque chauffeur uniquement son travail et les papiers de son véhicule.") },
    { q: t("L'application du chauffeur fonctionne-t-elle sans réseau ?"), a: t("Oui. Les déclarations (arrêts, pleins, incidents) sont mises en attente sur le téléphone et envoyées automatiquement dès que le réseau revient.") },
    { q: t("Comment un chauffeur rejoint-il l'entreprise ?"), a: t("Il s'inscrit depuis l'application avec le code de sa flotte. Le gestionnaire accepte la demande et lui remet un code d'activation ; le chauffeur choisit alors lui-même son mot de passe, puis complète son profil et ses pièces.") },
    { q: t("Un chauffeur peut-il partir avec des documents expirés ?"), a: t("Non. Une pièce obligatoire manquante, non validée ou expirée bloque les nouveaux trajets et postes, pour le chauffeur comme pour le véhicule.") },
    { q: t("Qui gère l'abonnement ?"), a: t("L'administrateur de l'entreprise. Il choisit l'offre, le cycle mensuel ou annuel, et peut en changer à tout moment ; les gestionnaires ne sont pas concernés.") },
    { q: t("Peut-on commencer gratuitement ?"), a: t("Oui. L'offre Découverte est gratuite sans limite de durée pour une flotte, trois véhicules et cinq chauffeurs.") },
  ];
  return (
    <section id="faq" className="bg-background py-24">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:px-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">{t("Questions fréquentes")}</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("Les réponses aux questions qu'on nous pose le plus.")}</h2>
          <p className="mt-4 text-muted-foreground">
            {t("Une autre question ?")}{" "}
            <Link href="/aide" className="font-medium text-primary hover:underline">{t("Consultez le centre d'aide")}</Link>
          </p>
        </div>
        <div className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-card">
          {items.map((item, i) => {
            const isOpen = open === i;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-medium transition-colors hover:text-primary"
                >
                  {item.q}
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen && <p className="px-6 pb-5 text-[15px] leading-relaxed text-muted-foreground">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── Appel final ──────────────────────────────────────────────────────────────

export function LandingClosing() {
  const { t } = useLang();
  return (
    <section className="bg-background pb-24">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-fleet-dark px-6 py-14 text-white sm:px-12">
          <RoutePattern className="pointer-events-none absolute inset-0 h-full w-full text-white/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-8">
            <div className="max-w-xl">
              <FileCheck2 className="h-7 w-7 opacity-80" />
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("Votre flotte mérite mieux qu'un tableur.")}</h2>
              <p className="mt-3 text-white/80">{t("Créez le compte de votre entreprise, invitez votre premier gestionnaire et lancez une tournée dès aujourd'hui.")}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" variant="secondary" className="gap-2">
                <Link href="/signup">{t("Commencer gratuitement")} <ArrowRight className="h-4 w-4" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
                <Link href="/login">{t("Se connecter")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
