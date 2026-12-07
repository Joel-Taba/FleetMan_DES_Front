"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Car,
  Gauge,
  LogIn,
  ShieldCheck,
  Users,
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
import { fetchPublicStats, type PublicStats } from "@/lib/api/public";
import { useReveal } from "@/hooks/use-reveal";

// ── En-tête : le produit lui-même ────────────────────────────────────────────


export function LandingHero() {
  const { t } = useLang();
  return (
    <section id="accueil" className="relative overflow-hidden bg-fleet-dark pb-28 pt-32 text-white sm:pt-36 lg:pb-36">
      {/* Fond d'origine : la Terre vue de l'espace, Afrique au centre. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <Image src="/assets/africa-globe-hero.jpg" alt="" fill priority className="object-cover opacity-70" sizes="100vw" quality={75} />
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-fleet-dark/85 via-fleet-dark/45 to-fleet-dark/10" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-fleet-dark/30 via-transparent to-fleet-dark/70" />
      {/* Grand arc bleu derrière le texte, comme la vague du modèle. */}
      <div aria-hidden className="absolute -left-1/3 top-0 h-full w-[85%] rounded-r-[50%] bg-gradient-to-br from-primary/25 via-primary/10 to-transparent blur-2xl" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:px-8">
        <div className="min-w-0 motion-safe:animate-fade-in-up">
          <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)] sm:text-6xl lg:text-[4.2rem]">
            Fleet<span className="text-sky-300">Man</span>
            <span className="block text-[0.82em]">{t("la gestion de flotte")}</span>
            <span className="block text-[0.82em] text-sky-300">{t("réinventée")}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85">
            {t("FleetMan relie le bureau du gestionnaire au téléphone du chauffeur : plannings, tournées multi-arrêts, incidents, carburant et documents, suivis en direct, même là où le réseau disparaît.")}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="gap-2 rounded-full px-7">
              <Link href="#solution">{t("Découvrir la plateforme")} <ArrowRight className="h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="gap-3 rounded-full border-white/50 bg-white/5 pl-2 text-white backdrop-blur-sm hover:bg-white/15 hover:text-white">
              <Link href="/login">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/60"><LogIn className="h-4 w-4" /></span>
                {t("Connexion")}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Bandeau des atouts, à cheval sur l'en-tête ───────────────────────────────

export function FeatureStrip() {
  const { t } = useLang();
  const items = [
    { icon: Truck, title: t("Tous vos véhicules"), text: t("Voitures, utilitaires, camions, bus, motos") },
    { icon: ShieldCheck, title: t("Gestion simplifiée"), text: t("Pilotez votre flotte en un clic") },
    { icon: MapPinned, title: t("Suivi en temps réel"), text: t("Positions et livraisons en direct") },
    { icon: WifiOff, title: t("Même sans réseau"), text: t("Le chauffeur continue hors couverture") },
    { icon: FileCheck2, title: t("Conformité contrôlée"), text: t("Pièces vérifiées avant chaque départ") },
  ];
  return (
    <section className="relative z-10 -mt-16 px-4 lg:px-8">
      <ul className="mx-auto grid max-w-7xl gap-y-6 rounded-2xl border border-border/60 bg-card p-6 shadow-xl sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-border/70 lg:p-7">
        {items.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex min-w-0 items-center gap-3 lg:px-5 lg:first:pl-0 lg:last:pr-0">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block font-display text-[15px] font-semibold">{title}</span>
              <span className="block text-sm text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Les chiffres, lus dans la base ───────────────────────────────────────────

export function StatsBand() {
  const { t, lang } = useLang();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchPublicStats()
      .then((s) => alive && setStats(s))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  if (failed) return null;
  const format = (n: number) => new Intl.NumberFormat(lang === "en" ? "en-US" : lang === "de" ? "de-DE" : lang === "es" ? "es-ES" : "fr-FR").format(n);
  const figures = [
    { icon: Car, value: stats?.vehicles, label: t("Véhicules suivis") },
    { icon: Users, value: stats?.drivers, label: t("Chauffeurs") },
    { icon: Route, value: stats?.completedTrips, label: t("Trajets réalisés") },
    { icon: Gauge, value: stats?.kilometers, label: t("Kilomètres parcourus") },
  ];
  return (
    <section className="px-4 pt-14 lg:px-8">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-gradient-to-r from-fleet-dark via-[#173e5e] to-fleet-dark px-6 py-10 text-white shadow-xl sm:px-10">
        <Image src="/assets/landing/world-dots.png" alt="" aria-hidden width={1836} height={800} className="pointer-events-none absolute -left-10 top-1/2 w-[55%] max-w-none -translate-y-1/2 opacity-20" />
        <div aria-hidden className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary/30 blur-3xl" />
        <dl className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-white/15">
          {figures.map(({ icon: Icon, value, label }) => (
            <div key={label} className="flex items-center justify-center gap-4 lg:px-4">
              <Icon className="h-10 w-10 shrink-0 text-sky-300" />
              <div>
                <dd className="font-display text-3xl font-bold tabular-nums">
                  {value == null ? <span className="inline-block h-8 w-20 animate-pulse rounded bg-white/15 align-middle" /> : format(value)}
                </dd>
                <dt className="text-sm text-white/75">{label}</dt>
              </div>
            </div>
          ))}
        </dl>
        <p className="relative mt-6 text-center text-xs text-white/55">{t("Chiffres réels de la plateforme, mis à jour automatiquement.")}</p>
      </div>
    </section>
  );
}

// ── Une solution complète : l'ordinateur et le téléphone ─────────────────────

function LaptopMockup({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="relative w-full">
      <div className="rounded-t-2xl border-[10px] border-b-[14px] border-[#11161d] bg-[#11161d] shadow-2xl">
        <div className="relative aspect-[16/10] overflow-hidden rounded-md bg-muted">
          <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 40vw, 90vw" className="object-cover object-top" />
        </div>
      </div>
      <div className="relative mx-[-6%] h-4 rounded-b-2xl bg-gradient-to-b from-[#d5dbe2] to-[#9aa5b1] shadow-lg">
        <span className="absolute left-1/2 top-0 h-1.5 w-24 -translate-x-1/2 rounded-b-md bg-[#7c8794]" />
      </div>
    </div>
  );
}

function PhoneMockup({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="relative rounded-[2rem] border-[7px] border-[#11161d] bg-[#11161d] shadow-2xl">
      <span className="absolute left-1/2 top-1 z-10 h-3 w-14 -translate-x-1/2 rounded-full bg-[#11161d]" />
      <div className="relative aspect-[9/19] overflow-hidden rounded-[1.55rem] bg-muted">
        <Image src={src} alt={alt} fill sizes="200px" className="object-cover object-top" />
      </div>
    </div>
  );
}

export function SolutionShowcase() {
  const { t } = useLang();
  const points = [
    { icon: Route, text: t("Planification des tournées multi-arrêts") },
    { icon: MapPinned, text: t("Suivi de la flotte en temps réel") },
    { icon: BarChart3, text: t("Analyses et indicateurs détaillés") },
    { icon: Smartphone, text: t("Application chauffeur, même hors ligne") },
  ];
  return (
    <section id="solution" className="relative overflow-hidden bg-background pb-24 pt-20 lg:pb-32">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[70%]">
        <Image src="/assets/landing/solution-city-mist.jpg" alt="" fill sizes="100vw" className="object-cover object-bottom opacity-80 dark:opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/40 to-background/10" />
      </div>
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,0.75fr)] lg:px-8">
        <div className="min-w-0">
          <p className="flex items-center gap-3 font-display text-lg font-semibold text-primary">
            <span className="h-0.5 w-10 bg-primary" /> {t("Une solution complète pour")}
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("une mobilité plus intelligente")}</h2>
          <p className="mt-4 text-muted-foreground">
            {t("Que vous dirigiez une PME de livraison, une société de transport ou la flotte d'une institution, FleetMan vous accompagne à chaque étape.")}
          </p>
          <Button asChild size="lg" className="mt-8 gap-2 rounded-full px-7">
            <Link href="/signup">{t("Commencer maintenant")} <ArrowRight className="h-4 w-4" /></Link>
          </Button>
        </div>
        <div className="relative min-w-0 pb-6 pr-10 sm:pr-16">
          <LaptopMockup src="/assets/landing/screen-dashboard.png" alt={t("Tableau de bord du gestionnaire FleetMan")} />
          <div className="absolute bottom-0 right-0 w-[26%] min-w-[96px]">
            <PhoneMockup src="/assets/landing/screen-mobile.png" alt={t("FleetMan sur téléphone")} />
          </div>
        </div>
        <ul className="min-w-0 space-y-5">
          {points.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-[15px] font-medium">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fleet-dark text-white dark:bg-primary"><Icon className="h-4 w-4" /></span>
              {text}
            </li>
          ))}
        </ul>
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
      tone: "bg-primary text-white",
      image: "/assets/landing/manager-depot.jpg",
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
      tone: "bg-primary text-white",
      image: "/assets/landing/driver-mirror.jpg",
    },
  ];
  return (
    <section className="bg-muted/40 py-24">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <div className="max-w-2xl">
          <p className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.14em] text-primary"><span className="h-0.5 w-8 bg-primary" />{t("Deux écrans, une même tournée")}</p>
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
          {columns.map(({ icon: Icon, who, lead, items, tone, image }) => (
            <article key={who} className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-shadow hover:shadow-lg">
              <div className="relative h-52 sm:h-60">
                <Image src={image} alt="" fill sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-fleet-dark/85 via-fleet-dark/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 p-6 text-white">
                  <span className={cn("flex h-11 w-11 items-center justify-center rounded-full shadow-lg", tone)}><Icon className="h-5 w-5" /></span>
                  <div>
                    <h3 className="font-display text-lg font-semibold">{who}</h3>
                    <p className="text-sm text-white/80">{lead}</p>
                  </div>
                </div>
              </div>
              <ul className="space-y-3 p-7">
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

// ── Modules : cartes de part et d'autre d'une ligne directrice ───────────────

type Module = { icon: typeof Truck; title: string; text: string; highlight?: boolean };

/** Une étape de la ligne : la carte glisse depuis son côté quand elle entre à l'écran. */
function ModuleStep({ module, index }: { module: Module; index: number }) {
  const { ref, isVisible } = useReveal<HTMLLIElement>();
  const left = index % 2 === 0;
  const Icon = module.icon;
  return (
    <li ref={ref} className="relative grid pb-10 pl-16 last:pb-0 lg:grid-cols-2 lg:gap-24 lg:pl-0">
      <span
        aria-hidden
        className={cn(
          "absolute left-6 top-5 z-10 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-white shadow-[0_0_24px_rgba(38,150,228,0.55)] ring-8 ring-fleet-dark transition-transform duration-500 lg:left-1/2",
          !isVisible && "motion-safe:scale-50"
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span
        aria-hidden
        className={cn(
          "hidden self-center font-display text-6xl font-bold tabular-nums text-white/10 transition-opacity duration-700 lg:row-start-1 lg:block",
          left ? "lg:col-start-2" : "lg:col-start-1 lg:text-right",
          !isVisible && "motion-safe:opacity-0"
        )}
      >
        {String(index + 1).padStart(2, "0")}
      </span>
      <article
        className={cn(
          "min-w-0 rounded-2xl border p-6 shadow-xl backdrop-blur-md transition-all duration-700 ease-out lg:row-start-1",
          left ? "lg:col-start-1 lg:text-right" : "lg:col-start-2",
          module.highlight ? "border-primary/60 bg-primary/90" : "border-white/10 bg-white/[0.06] hover:border-sky-300/40 hover:bg-white/[0.09]",
          !isVisible && (left ? "motion-safe:-translate-x-12 motion-safe:opacity-0" : "motion-safe:translate-x-12 motion-safe:opacity-0")
        )}
      >
        <h3 className="font-display text-lg font-semibold">{module.title}</h3>
        <p className={cn("mt-1.5 text-[15px] leading-relaxed", module.highlight ? "text-white/90" : "text-white/70")}>{module.text}</p>
      </article>
    </li>
  );
}

export function ModuleGrid() {
  const { t } = useLang();
  const modules: Module[] = [
    { icon: Truck, title: t("Parc et conformité"), text: t("Cycle de vie des véhicules, pièces obligatoires contrôlées, alertes avant expiration. Un véhicule sans assurance valide ne part pas.") },
    { icon: Route, title: t("Tournées multi-arrêts"), text: t("Créneaux sans conflit, manifeste par arrêt, preuves de livraison, échecs motivés, retour au dépôt calculé.") },
    { icon: CalendarClock, title: t("Plannings et postes"), text: t("Programmes publiés aux chauffeurs, accusés de réception, règles de temps de travail et absences datées.") },
    { icon: ShieldAlert, title: t("Incidents"), text: t("Dossier complet de la déclaration à la clôture, immobilisation automatique si le véhicule n'est plus roulable.") },
    { icon: Fuel, title: t("Carburant et entretiens"), text: t("Pleins avec ticket, consommation par véhicule, entretiens planifiés et suivis jusqu'à la remise en service.") },
    { icon: Wallet, title: t("Budgets et dépenses"), text: t("Enveloppe mensuelle par flotte, validation à deux niveaux, justificatif obligatoire, alertes de dépassement.") },
    { icon: BarChart3, title: t("Indicateurs"), text: t("Coût au kilomètre, disponibilité, consommation, conformité documentaire et score des chauffeurs.") },
    { icon: Building2, title: t("Flottes séparées"), text: t("Chaque gestionnaire voit ses flottes ; un chauffeur ne conduit que les véhicules de sa flotte.") },
    { icon: WifiOff, title: t("Hors ligne"), text: t("Le chauffeur déclare sans réseau ; tout est synchronisé automatiquement au retour de la couverture.") },
    { icon: Languages, title: t("Quatre langues, thème clair ou sombre"), text: t("Chacun choisit sa langue et son affichage, sur le web comme sur le téléphone."), highlight: true },
  ];
  return (
    <section id="fonctionnalites" className="relative overflow-hidden bg-fleet-dark py-24 text-white lg:py-28">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <Image src="/assets/landing/day-night-road.jpg" alt="" fill sizes="100vw" className="object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-b from-fleet-dark via-fleet-dark/85 to-fleet-dark" />
      </div>
      <div className="relative mx-auto max-w-6xl px-4 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-sky-300">{t("Fonctionnalités")}</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("Tout le métier de la flotte, dans un seul outil.")}</h2>
          <p className="mt-4 text-white/70">{t("Conçu avec des transporteurs camerounais : montants en francs CFA, plaques locales, réseau intermittent et équipes réparties sur plusieurs villes.")}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {["LT-892-CE", "CE-456-AB", "GR-301-AA"].map((p) => <LicensePlate key={p} plate={p} className="text-xs" />)}
          </div>
        </div>
        <ol className="relative mt-16">
          <span aria-hidden className="absolute bottom-0 left-6 top-0 border-l-2 border-dashed border-white/20 lg:left-1/2 lg:-translate-x-px" />
          {modules.map((m, i) => <ModuleStep key={m.title} module={m} index={i} />)}
        </ol>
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
    <section className="border-y border-border/60 bg-muted/40 py-24 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">{t("Mise en route")}</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:text-4xl">{t("De l'inscription à la première tournée, en quatre étapes.")}</h2>
        </div>
        <ol className="relative mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-10">
          {/* Fil qui relie les numéros, visible entre les cartes. */}
          <span aria-hidden className="absolute left-0 right-0 top-[56px] hidden border-t-2 border-dashed border-primary/30 lg:block" />
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative flex min-w-0 flex-col rounded-2xl border border-border/70 bg-card p-8 shadow-sm transition-shadow hover:shadow-lg">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-base font-bold text-primary-foreground shadow-md">{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              </div>
              <h3 className="mt-7 font-display text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{text}</p>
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
        <div className="relative overflow-hidden rounded-3xl bg-fleet-dark px-6 py-16 text-white shadow-xl sm:px-12">
          <Image src="/assets/landing/cta-sunset-city.jpg" alt="" aria-hidden fill sizes="(min-width: 1152px) 1152px, 100vw" className="pointer-events-none object-cover object-right" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-fleet-dark via-fleet-dark/85 to-primary/30" />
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
