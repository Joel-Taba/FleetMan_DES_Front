# Ajouter FleetMan aux lanceurs des autres applications Yowyob

Cahier « Passer d'une application à l'autre », étape 6. Ce document prépare les PR ; **aucune PR
n'est ouverte** tant que l'équipe ne l'a pas validé (dépôts qui ne sont pas à nous).

## 1. L'entrée FleetMan

Source unique côté FleetMan : `src/lib/apps/launcher-apps.ts`, constante `FLEETMAN_LAUNCHER_ENTRY`
(même format que nos propres tuiles).

| Champ        | Valeur                                   |
|--------------|------------------------------------------|
| Nom          | FleetMan                                 |
| Description  | Gestion de flotte                        |
| Production   | `https://fleetman.yowyob.com`            |
| Dév.         | `https://fleetman-dev.yowyob.com` (déduit par le lanceur : `<app>-dev`) |
| Entrée       | SSO (`sso: true`)                        |
| Route appelée| `/api/auth/sso/start?organization_id=...&agency_id=...` sur notre domaine front |
| Service d'accès | aucun pour l'instant (ouvert à toutes les organisations) |

## 2. Où vit notre route de départ (point ouvert)

Les lanceurs des autres applications construisent toujours
`https://<app>/api/auth/sso/start` (chemin fixe, hôte réécrit en `-dev` en dév.).

Chez FleetMan, le départ SSO (PKCE, clé d'application, état en Redis, cookie `fleetman-sso`) est
fait par le **backend Spring**, sur `GET /api/v1/auth/sso/start`. Pour que les lanceurs existants
marchent sans cas particulier, le front expose la route attendue :

- `src/app/api/auth/sso/start/route.ts` : `GET /api/auth/sso/start` sur le domaine front, qui
  répond 302 vers `{API}/api/v1/auth/sso/start` en recopiant `prompt`, `organization_id`,
  `agency_id` (et `client`). Le backend vérifie le format UUID et ignore les valeurs invalides.

Question à trancher avec l'équipe noyau / les autres équipes :

1. garder cette redirection front (proposition retenue : rien à changer chez les autres) ;
2. ou faire pointer directement les lanceurs vers le chemin backend, ce qui demanderait un champ
   « chemin de départ » par application dans leurs lanceurs (leur code impose aujourd'hui
   `/api/auth/sso/start`) ;
3. dans tous les cas, l'adresse de retour `https://fleetman(-dev).yowyob.com/auth/callback` doit
   être déclarée pour notre client dans chaque environnement, et le cookie `fleetman-sso` posé par
   le backend doit rester « même site » que le front (front et API sous `yowyob.com`).

## 3. Les quatre modifications à proposer

Le format exact des listes n'est pas dans nos dépôts : les extraits ci-dessous suivent le cahier
(`{ url, sso }`) et seront ajustés aux noms de champs réels au moment de la PR.

### Stockman : `yowyob/stockman-front`, `components/AppLauncher.tsx`

Ajouter une entrée à la liste `APPS` (icône Phosphor la plus proche : `Truck`) :

```tsx
{ name: "FleetMan", description: "Gestion de flotte", url: "https://fleetman.yowyob.com", sso: true, icon: Truck },
```

### Fabric : `yowyob/production-core`, `components/AppLauncher.tsx`

Fichier identique à celui de Stockman : même ligne, même place dans `APPS`.

### KSM : `LagrangeKengfack/KSM-frontend`, `src/lib/erp/services.ts`

Si FleetMan y figure déjà, ajouter seulement `sso: true` à sa ligne ; sinon ajouter :

```ts
{ id: "fleetman", name: "FleetMan", description: "Gestion de flotte", url: "https://fleetman.yowyob.com", sso: true },
```

### Site Yowyob : `LagrangeKengfack/yowyob-frontend`, `src/lib/brand/products.ts`

Même règle que KSM : `sso: true` sur la ligne FleetMan, ou la ligne complète ci-dessus.

## 4. Avant d'ouvrir les PR

- route front `/api/auth/sso/start` déployée sur `fleetman-dev.yowyob.com` ;
- adresse de retour déclarée pour notre client en dév. ;
- tests du cahier (section 9) : aller-retour Stockman <-> FleetMan dans la même entreprise et la
  même flotte, entreprise non abonnée grisée, employé d'agence limité à son agence ;
- ajouter FleetMan aux tableaux du cahier (sections 2.2 et 6.2).
