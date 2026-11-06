import type { UserRole } from "@/lib/types";

/** Contenu du centre d'aide (français canonique, traduit à l'affichage). */

export type HelpTopic =
  | "start"
  | "organisation"
  | "fleet"
  | "trips"
  | "planning"
  | "incidents"
  | "budget"
  | "subscription"
  | "offline";

export const HELP_TOPICS: { id: HelpTopic; title: string; description: string; icon: string }[] = [
  { id: "start", title: "Démarrage et compte", description: "Connexion, profil, rôles et premiers pas.", icon: "Rocket" },
  { id: "organisation", title: "Entreprise et personnel", description: "Fiche entreprise, sites, gestionnaires et chauffeurs.", icon: "Building2" },
  { id: "fleet", title: "Véhicules et conformité", description: "Parc, cycle de vie et documents obligatoires.", icon: "Car" },
  { id: "trips", title: "Trajets et tournées", description: "Planification, arrêts, livraison et retour à la base.", icon: "Route" },
  { id: "planning", title: "Plannings et affectations", description: "Programmes, postes et disponibilité des ressources.", icon: "CalendarClock" },
  { id: "incidents", title: "Incidents et maintenance", description: "Déclaration, dossier d'incident et immobilisation.", icon: "AlertTriangle" },
  { id: "budget", title: "Budget et dépenses", description: "Enveloppes, validations et suivi des coûts.", icon: "Wallet" },
  { id: "subscription", title: "Abonnement et facturation", description: "Plans, limites, renouvellement et paiements.", icon: "CreditCard" },
  { id: "offline", title: "Hors ligne et langues", description: "Travail sans réseau, synchronisation et langues.", icon: "WifiOff" },
];

export type HelpArticle = { topic: HelpTopic; q: string; a: string; roles?: UserRole[] };

export const HELP_ARTICLES: HelpArticle[] = [
  // Démarrage
  { topic: "start", q: "Comment me connecter ?", a: "Saisissez votre identifiant Yowyob et votre mot de passe sur la page de connexion. Préférez l'identifiant à l'adresse e-mail : c'est plus rapide et cela évite des e-mails de rappel inutiles." },
  { topic: "start", q: "J'ai oublié mon mot de passe, que faire ?", a: "Cliquez sur « Mot de passe oublié ? » sur la page de connexion. Un lien de réinitialisation vous est envoyé s'il existe un compte pour cet identifiant. Pensez à vérifier vos courriers indésirables." },
  { topic: "start", q: "Quels sont les différents rôles ?", a: "Le super administrateur gère la plateforme et les abonnements. L'administrateur représente l'entreprise cliente : il structure l'organisation, crée les gestionnaires et fixe les budgets. Le gestionnaire exploite ses flottes au quotidien. Le chauffeur suit ses postes et ses tournées depuis son téléphone." },
  { topic: "start", q: "Comment modifier mon profil ou mon mot de passe ?", a: "Ouvrez « Mon compte » dans le menu. Vous pouvez y changer votre photo, vos coordonnées et votre mot de passe (au moins 10 caractères avec majuscule, minuscule, chiffre et symbole)." },
  { topic: "start", q: "Où trouver les notifications ?", a: "La cloche en haut de l'écran affiche le nombre de notifications non lues. Elles signalent les validations à faire, les incidents, les documents qui expirent et l'avancement des tournées." },
  // Organisation
  { topic: "organisation", q: "Comment compléter la fiche de mon entreprise ?", a: "L'administrateur ouvre « Organisation » puis l'onglet « Fiche entreprise » : raison sociale, forme juridique, numéros RCCM et NIU, secteur, coordonnées et logo. Un indicateur montre ce qu'il reste à compléter.", roles: ["FLEET_ADMIN"] },
  { topic: "organisation", q: "À quoi servent les sites ?", a: "Les sites représentent le siège, les dépôts, les agences et les ateliers. Chaque flotte peut être rattachée à un site depuis l'organigramme. Un site qui accueille encore une flotte ne peut être ni désactivé ni supprimé." },
  { topic: "organisation", q: "Comment créer un gestionnaire et lui confier des flottes ?", a: "Dans « Gestionnaires », l'administrateur crée le compte puis transfère les flottes au gestionnaire. Une flotte avec des trajets ou des postes en cours ne peut pas être transférée tant qu'ils ne sont pas terminés.", roles: ["FLEET_ADMIN"] },
  { topic: "organisation", q: "Que se passe-t-il quand un gestionnaire est suspendu ?", a: "Il ne peut plus se connecter et ses flottes sont gelées : aucun nouveau trajet ni poste, mais les trajets déjà partis peuvent se terminer. L'administrateur réactive le compte ou transfère les flottes." },
  { topic: "organisation", q: "Comment ajouter un chauffeur ?", a: "Le chauffeur s'inscrit lui-même depuis l'application mobile FleetMan Chauffeur avec le code d'inscription de votre flotte (page « Inscriptions »). Vous recevez une notification : acceptez ou refusez la demande, puis envoyez-lui le code d'activation ou remettez-le en main propre. Il choisit son mot de passe, complète son profil et dépose ses pièces obligatoires avant d'accéder à son interface. Il ne pourra être engagé qu'une fois son permis validé et son dossier en règle.", roles: ["FLEET_MANAGER"] },
  { topic: "organisation", q: "Comment déclarer l'absence d'un chauffeur ?", a: "Dans la fiche du chauffeur, déclarez une absence datée (congé, arrêt maladie, suspension). Pendant l'absence, il n'est plus proposé au planning et redevient disponible automatiquement à la date de fin." },
  // Véhicules
  { topic: "fleet", q: "Comment ajouter un véhicule ?", a: "Dans « Véhicules », cliquez sur « Enregistrer un véhicule » et suivez l'assistant : immatriculation, type (qui fixe la catégorie de permis exigée), réservoir, consommation de référence et compteur d'entrée." },
  { topic: "fleet", q: "Quelle différence entre immobilisé et retiré du parc ?", a: "Un véhicule immobilisé (non conforme ou inutilisable) ne peut pas être engagé mais reste dans le parc. Un véhicule retiré du parc (vente, réforme, vol) quitte définitivement l'exploitation ; son historique est conservé." },
  { topic: "fleet", q: "Quels documents sont obligatoires ?", a: "Pour un véhicule : assurance, visite technique et carte grise. Pour un chauffeur : permis de conduire, et selon la politique de l'entreprise visite médicale ou carte professionnelle. Une pièce manquante, non validée ou expirée bloque les nouveaux trajets et postes." },
  { topic: "fleet", q: "Comment déposer et valider un document ?", a: "Le document est déposé avec son fichier puis contrôlé : le gestionnaire valide les pièces des véhicules et des chauffeurs, l'administrateur celles des gestionnaires. Une pièce rejetée l'est avec un motif." },
  { topic: "fleet", q: "Quand suis-je prévenu de l'expiration d'un document ?", a: "Des alertes sont envoyées 30, 15 et 7 jours avant l'échéance, puis à l'expiration. Les pièces concernées apparaissent aussi dans « À traiter » sur le tableau de bord." },
  // Trajets
  { topic: "trips", q: "Comment planifier une tournée ?", a: "Dans « Trajets », cliquez sur « Planifier un trajet ». Indiquez d'abord le créneau (départ et retour prévus) : seuls les véhicules et chauffeurs libres sur ce créneau sont alors proposés. Ajoutez ensuite les arrêts dans l'ordre de passage, les relevés de départ et le manifeste.", roles: ["FLEET_MANAGER"] },
  { topic: "trips", q: "Pourquoi un véhicule ou un chauffeur n'apparaît-il pas dans la liste ?", a: "Il n'est pas libre sur le créneau choisi : déjà engagé sur un trajet ou un poste qui se chevauche, en maintenance ou immobilisé, document manquant ou expiré, chauffeur absent ou permis ne couvrant pas la catégorie du véhicule. Le nombre de ressources masquées est indiqué sous chaque liste." },
  { topic: "trips", q: "Qu'est-ce qu'un arrêt de livraison ou de ramassage ?", a: "Chaque arrêt est un point de la tournée. À un arrêt de livraison, le chauffeur remet la marchandise et fait signer un réceptionnaire. À un arrêt de ramassage, il collecte la marchandise prévue (ou davantage) pour la ramener ou la livrer plus loin." },
  { topic: "trips", q: "Comment le chauffeur sert-il un arrêt ?", a: "Sur son écran de tournée, il appuie sur « Je suis arrivé », puis valide la livraison avec les quantités, le nom du réceptionnaire et éventuellement une photo de preuve. Un écart de quantité exige un motif (refus, avarie, manquant)." },
  { topic: "trips", q: "Que faire si un arrêt ne peut pas être servi ?", a: "Le chauffeur choisit « Impossible de servir » et indique le motif : client absent, établissement fermé, refus, adresse introuvable… Le gestionnaire est prévenu immédiatement. Le gestionnaire peut aussi passer un arrêt en route, avec un motif." },
  { topic: "trips", q: "Peut-on modifier une tournée déjà partie ?", a: "Oui, en partie : le gestionnaire peut ajouter un arrêt en route (il se place après les arrêts déjà servis) ou passer un arrêt. L'ordre et la suppression des arrêts ne se changent qu'avant le départ." },
  { topic: "trips", q: "Quand la tournée est-elle terminée ?", a: "Quand tous les arrêts sont clos, le trajet passe « Livraisons terminées » et le gestionnaire est prévenu. Le retour à la base, avec les relevés de kilométrage et de carburant, est ensuite enregistré au dépôt par le gestionnaire." },
  { topic: "trips", q: "Comment est calculée la consommation de carburant ?", a: "Consommation = carburant au départ + pleins enregistrés pendant le trajet − carburant au retour. Un niveau de retour supérieur au carburant disponible est refusé : il manque alors un plein à enregistrer." },
  { topic: "trips", q: "Que signifie un trajet « manqué » ?", a: "Un trajet planifié qui n'est pas parti dans les 2 heures suivant l'heure prévue est marqué manqué automatiquement, et le gestionnaire en est averti." },
  // Planning
  { topic: "planning", q: "Quelle différence entre programme, poste et trajet ?", a: "Un programme est le planning d'une période publié aux chauffeurs. Un poste réserve un chauffeur et un véhicule sur une plage horaire. Un trajet est une mission réelle effectuée pendant un poste." },
  { topic: "planning", q: "Quand les chauffeurs voient-ils leurs postes ?", a: "À la publication du programme : chaque chauffeur concerné reçoit une notification avec ses postes. Un programme en brouillon reste invisible des chauffeurs." },
  { topic: "planning", q: "Comment sont évités les doubles réservations ?", a: "Un véhicule ou un chauffeur ne peut pas être engagé sur deux trajets ou postes qui se chevauchent. Un poste réserve le binôme : un véhicule en poste n'est proposé qu'avec son chauffeur pour un trajet." },
  // Incidents
  { topic: "incidents", q: "Comment déclarer un incident ?", a: "Le chauffeur ou le gestionnaire déclare l'incident en précisant le type, la gravité, le lieu et si le véhicule peut encore rouler. Les photos peuvent être ajoutées au dossier." },
  { topic: "incidents", q: "Que devient le véhicule après un incident grave ?", a: "S'il ne peut plus rouler, il est immobilisé et la mission en cours est interrompue : le gestionnaire réaffecte un autre véhicule ou annule. Le véhicule est remis en service une fois le dossier traité." },
  { topic: "incidents", q: "Comment suivre un dossier d'incident ?", a: "Le dossier suit les étapes Déclaré → Pris en charge → En traitement → Résolu → Clôturé. On y consigne le tiers, l'assurance, les coûts estimés et réels, et la cause pour clôturer." },
  // Budget
  { topic: "budget", q: "Qui fixe les budgets ?", a: "L'administrateur fixe l'enveloppe mensuelle de chaque flotte ; le gestionnaire la répartit entre ses véhicules sans dépasser l'enveloppe." },
  { topic: "budget", q: "Comment une dépense est-elle validée ?", a: "Toute dépense manuelle exige un justificatif. Le gestionnaire valide les dépenses de ses chauffeurs ; au-delà du seuil fixé par l'administrateur, ou en cas de dépassement de budget, la validation remonte à l'administrateur." },
  { topic: "budget", q: "Les carburants et réparations sont-ils comptés automatiquement ?", a: "Oui : les pleins, les maintenances et les coûts d'incident approuvés sont imputés au budget depuis leur opération, sans double saisie." },
  // Abonnement
  { topic: "subscription", q: "Comment changer de plan ?", a: "L'administrateur ouvre « Abonnement », choisit un plan et un cycle (mensuel ou annuel). Un plan gratuit s'active immédiatement ; un plan payant crée une commande à régler.", roles: ["FLEET_ADMIN"] },
  { topic: "subscription", q: "Que se passe-t-il quand je dépasse les limites du plan ?", a: "Vous ne pouvez plus ajouter de flotte, de véhicule ou de chauffeur au-delà des limites ; les données existantes restent accessibles. Passez à un plan supérieur pour lever la limite.", roles: ["FLEET_ADMIN"] },
  { topic: "subscription", q: "Que se passe-t-il à l'échéance ?", a: "Des rappels sont envoyés 30, 15, 7 et 1 jour avant. Après l'échéance, une période de grâce laisse le temps de renouveler ; ensuite les fonctions de gestion sont bloquées, mais la connexion reste possible pour renouveler.", roles: ["FLEET_ADMIN"] },
  { topic: "subscription", q: "Comment régler hors ligne (virement, espèces) ?", a: "Contactez le support : le règlement est enregistré par l'équipe FleetMan avec sa référence et votre abonnement est prolongé dès sa confirmation.", roles: ["FLEET_ADMIN"] },
  // Hors ligne
  { topic: "offline", q: "Puis-je travailler sans réseau ?", a: "Oui. Le mode hors ligne garde vos données en cache : vous pouvez consulter et saisir (trajets, arrêts, déclarations). Les actions sont envoyées automatiquement au retour du réseau." },
  { topic: "offline", q: "Que se passe-t-il en cas de conflit à la synchronisation ?", a: "Si le serveur refuse une action différée (ressource déjà prise entre-temps, par exemple), un écran de conflit vous propose de garder la version du serveur ou de corriger votre saisie." },
  { topic: "offline", q: "Puis-je changer la langue de l'interface ?", a: "Oui. Dans le tableau de bord, utilisez le sélecteur de langue en haut à droite pour basculer entre l'anglais, le français, l'allemand et l'espagnol." },
];

export type HelpStep = { title: string; text: string; href?: string };

export const ROLE_GUIDES: Record<UserRole, HelpStep[]> = {
  FLEET_ADMIN: [
    { title: "Complétez la fiche de l'entreprise", text: "Identité légale, coordonnées, logo et siège.", href: "/dashboard/admin/organization" },
    { title: "Créez vos flottes et vos sites", text: "Rattachez chaque flotte à un site de l'entreprise.", href: "/dashboard/admin/fleets" },
    { title: "Ajoutez vos gestionnaires", text: "Confiez-leur les flottes qu'ils exploiteront.", href: "/dashboard/admin/managers" },
    { title: "Fixez les enveloppes budgétaires", text: "Enveloppe mensuelle par flotte et seuil de validation.", href: "/dashboard/admin/budget" },
    { title: "Suivez l'activité", text: "Tableau de bord, documents à contrôler et abonnement.", href: "/dashboard/admin" },
  ],
  FLEET_MANAGER: [
    { title: "Enregistrez vos véhicules", text: "Avec leur type, réservoir et compteur d'entrée.", href: "/dashboard/manager/vehicles" },
    { title: "Accueillez vos chauffeurs", text: "Code d'inscription, demandes à valider et dossiers à contrôler.", href: "/dashboard/manager/registrations" },
    { title: "Mettez les dossiers en règle", text: "Déposez et validez les documents obligatoires.", href: "/dashboard/manager/documents" },
    { title: "Publiez votre programme", text: "Créez les postes et publiez-les aux chauffeurs.", href: "/dashboard/manager/schedules" },
    { title: "Planifiez vos tournées", text: "Créneau, ressources libres, arrêts et manifeste.", href: "/dashboard/manager/trips/plan" },
    { title: "Enregistrez les retours", text: "Relevés kilométrage et carburant au dépôt.", href: "/dashboard/manager/trips/return" },
  ],
  FLEET_DRIVER: [
    { title: "Consultez vos postes", text: "Vos plages de travail publiées par le gestionnaire.", href: "/dashboard/driver/assignments" },
    { title: "Déposez vos documents", text: "Permis et pièces demandées par l'entreprise.", href: "/dashboard/driver/documents" },
    { title: "Suivez votre tournée", text: "Arrivée, livraison et preuve à chaque arrêt.", href: "/dashboard/driver/trips/active" },
    { title: "Déclarez un incident ou une dépense", text: "Même sans réseau : l'envoi est différé.", href: "/dashboard/driver/declarations" },
  ],
  FLEET_SUPER_ADMIN: [
    { title: "Traitez les demandes", text: "Vérifiez les documents et approuvez les entreprises.", href: "/dashboard/super-admin/subscriptions" },
    { title: "Configurez les plans", text: "Prix, limites, fonctionnalités et période de grâce.", href: "/dashboard/super-admin/plans" },
    { title: "Suivez le portefeuille", text: "États des abonnements, échéances et relances.", href: "/dashboard/super-admin/companies" },
    { title: "Enregistrez les règlements", text: "Virements et espèces reçus hors ligne.", href: "/dashboard/super-admin/orders" },
  ],
};

export const ROLE_TITLES: Record<UserRole, string> = {
  FLEET_ADMIN: "Administrateur",
  FLEET_MANAGER: "Gestionnaire de flotte",
  FLEET_DRIVER: "Chauffeur",
  FLEET_SUPER_ADMIN: "Super administrateur",
};

export const GLOSSARY: { term: string; definition: string }[] = [
  { term: "Planifié", definition: "Trajet créé, en attente de départ." },
  { term: "En cours", definition: "Départ enregistré : le chauffeur dessert ses arrêts." },
  { term: "Livraisons terminées", definition: "Tous les arrêts sont clos ; retour à la base en cours." },
  { term: "Terminé", definition: "Retour à la base enregistré avec les relevés." },
  { term: "Manqué", definition: "Non parti dans les 2 heures suivant l'heure prévue." },
  { term: "Poste", definition: "Réservation d'un chauffeur et d'un véhicule sur une plage horaire." },
  { term: "Manifeste", definition: "Liste des marchandises ou passagers transportés, par arrêt." },
  { term: "Enveloppe", definition: "Budget mensuel alloué à une flotte par l'administrateur." },
  { term: "Période de grâce", definition: "Délai après l'échéance de l'abonnement avant le blocage des fonctions." },
  { term: "Immobilisé", definition: "Véhicule non utilisable, exclu de toute nouvelle mission." },
];
