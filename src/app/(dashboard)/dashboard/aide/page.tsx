"use client";

import Link from "next/link";
import { Mail, Phone, BookOpen, MessageCircle, ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { getDashboardPathForRole, getPrimaryRole } from "@/lib/auth/session";
import { useLang } from "@/lib/i18n";

const faqs = [
  {
    q: "Comment ajouter un véhicule à ma flotte ?",
    a: "Rendez-vous dans la section Véhicules, cliquez sur « Enregistrer un véhicule » et suivez l'assistant en 4 étapes.",
  },
  {
    q: "Comment planifier un trajet ?",
    a: "Dans la page Trajets, cliquez sur « Planifier un trajet », renseignez le véhicule, le conducteur, le départ et la destination puis validez.",
  },
  {
    q: "Comment recevoir des alertes sur les documents qui expirent ?",
    a: "Les documents expirant prochainement apparaissent automatiquement dans la section Documents et génèrent une notification.",
  },
  {
    q: "Puis-je changer la langue de l'interface ?",
    a: "Oui. Dans le tableau de bord, utilisez le sélecteur de langue en haut à droite pour basculer entre l'anglais, le français, l'allemand et l'espagnol.",
  },
  {
    q: "Comment contacter le support ?",
    a: "Écrivez-nous à contact@fleetman.cm ou appelez le +237 6XX XX XX XX du lundi au vendredi.",
  },
];

const channels = [
  { icon: Mail, title: "Email", value: "contact@fleetman.cm", href: "mailto:contact@fleetman.cm" },
  { icon: Phone, title: "Téléphone", value: "+237 6XX XX XX XX", href: "tel:+2376000000" },
  { icon: BookOpen, title: "Guide de démarrage", value: "Premiers pas", href: "/guide-demarrage" },
  { icon: MessageCircle, title: "Chat", value: "Bientôt disponible", href: "#" },
];

export default function DashboardAidePage() {
  const { user } = useAuth();
  const { t } = useLang();
  const backHref = user
    ? getDashboardPathForRole(getPrimaryRole(user.roles) ?? user.roles[0])
    : "/dashboard";

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("Retour")}
        </Link>
      </div>

      <section className="mb-10 rounded-2xl border border-border bg-gradient-to-b from-primary/5 to-transparent p-6 sm:p-8">
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
          {t("Centre d'aide")}
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t("Trouvez des réponses à vos questions ou contactez notre équipe.")}
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-10">
        {channels.map((c) => (
          <Link
            key={c.title}
            href={c.href}
            className="rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-primary/40 hover:shadow-md"
          >
            <c.icon className="h-6 w-6 text-primary" />
            <p className="mt-3 font-semibold text-foreground">{t(c.title)}</p>
            <p className="text-sm text-muted-foreground">{t(c.value)}</p>
          </Link>
        ))}
      </div>

      <div>
        <h3 className="font-display text-xl font-bold text-foreground mb-4">
          {t("Questions fréquentes")}
        </h3>
        <div className="space-y-3">
          {faqs.map((f) => (
            <details
              key={f.q}
              className="group rounded-2xl border border-border bg-card p-5 shadow-sm"
            >
              <summary className="cursor-pointer list-none font-semibold text-foreground hover:text-primary transition-colors">
                {t(f.q)}
              </summary>
              <p className="mt-3 text-muted-foreground leading-relaxed">{t(f.a)}</p>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
