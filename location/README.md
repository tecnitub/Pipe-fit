# Tecniloc — site de location de matériel (TECNITUB)

Site public de location de matériel (sertissage, coupe, soudage, assemblage, essais, mesure, froid, levage, chaufferies mobiles) avec
disponibilités en direct, et administration de l'agence (réservations, départs et retours, planning du parc,
immobilisations).

## Démarrer

```bash
npm run start:location        # http://localhost:3300 — administration : http://localhost:3300/admin
LOCATION_ADMIN_PASSWORD=MonMotDePasse LOCATION_PORT=3300 npm run start:location
```

Sans `LOCATION_ADMIN_PASSWORD`, un mot de passe d'administration est tiré au hasard au premier démarrage et affiché
une seule fois dans la console.

| Variable | Défaut | Rôle |
|---|---|---|
| `LOCATION_PORT` | `3300` | Port d'écoute |
| `LOCATION_DB_FILE` | `location/data/location.db` | Base SQLite (réservations, immobilisations) |
| `LOCATION_ADMIN_PASSWORD` | — | Mot de passe de l'administration |
| `TLS_DIR`, `TLS_CERT`/`TLS_KEY`, `TLS_PFX` | — | HTTPS, comme pour Pipe-Fit |

## Site public

- **Accueil** : « Que devez-vous faire ? » (travail, diamètre, matière), bandeau urgence chauffage, kits chantier,
  familles de matériel, les plus demandés, déroulé d'une location.
- **Trouver par besoin** (`#/besoin`) : 13 travaux (couper, sertir, souder le PE, fileter, geler, éprouver, mesurer,
  lever, chauffer en secours…). Avec un diamètre extérieur et une matière, le site donne le matériel qui convient, la
  raison (« mors de base », « pince profil M ») et l'accessoire à louer avec ; le matériel écarté reste consultable.
- **Kits chantier** (`#/kits`) : 10 ensembles prêts (sertissage cuivre, tuyauterie inox DN 200 / DN 300, vanne sans
  vidange, épreuve avec PV, mesures RE2020…), disponibilité de chaque élément aux dates choisies et ajout du kit
  entier à la réservation. Prix = somme des matériels (pas de remise kit).
- **Urgence chauffage** (`#/urgence`, bouton rouge du menu) : appel direct, formulaire court, chaufferie conseillée
  d'après la puissance de la chaudière ou la surface chauffée (100 W/m², à confirmer) avec sa disponibilité ; la
  demande arrive en tête de l'administration. Numéro et engagement de rappel : constante `URGENCE` de `public/js/location.js`.
- **Catalogue** : filtres par catégorie et par tube (diamètre, matière) ; avec des dates, prix de la période et
  pastille de disponibilité sur chaque carte.
- **Fiche matériel** : tarifs jour / week-end / semaine, caution, caractéristiques, accessoires fournis, autorisations
  demandées (CACES…), **calendrier des disponibilités** (libre / peu d'unités / complet), choix des dates au calendrier,
  quantité et prix calculé en direct.
- **Réservation** : plusieurs matériels avec des dates différentes, retrait à l'agence ou livraison par zone
  (supplément porte-engin pour les engins lourds, livraison obligatoire pour les chaufferies), garantie casse-vol (10 %) ou attestation d'assurance, coordonnées,
  conditions générales. Aucun paiement en ligne : la demande bloque le matériel, l'agence confirme.
- **Ma réservation** : suivi par numéro + e-mail, historique, annulation en ligne jusqu'à la veille du retrait.

Travaux, plages de diamètres et kits : `location/besoins.js` (partagé par le site, le serveur et la démo).

## Règles de prix (`location/catalogue.js`)

- Jours calendaires du retrait au retour inclus ; semaines complètes au tarif semaine, jours restants au tarif jour
  sans dépasser une semaine ; −10 % dès 28 jours ; 180 jours au plus en ligne.
- Forfait week-end : retrait vendredi ou samedi, retour dimanche ou lundi (4 jours au plus).
- Pas de retrait le dimanche ni le jour même.
- Le serveur recalcule toujours prix et disponibilités ; la réservation est enregistrée dans une transaction, deux
  clients ne peuvent pas obtenir la même dernière unité.

Le parc (modèles, quantités, tarifs, cautions) et les zones de livraison se modifient dans `location/catalogue.js`.

## Administration (`/admin`)

- **Aujourd'hui** : demandes à confirmer, matériels en location, retours en retard, chiffre du mois ; listes des départs,
  retours, demandes et départs du lendemain avec boutons Confirmer / Matériel sorti / Matériel rendu.
- **Réservations** : filtre par statut, recherche ; volet de détail avec coordonnées, prolongation ligne par ligne
  (disponibilité contrôlée, prix recalculé), état au retour, note interne, historique.
- **Planning** : occupation du parc jour par jour sur 4 semaines (unités occupées / parc), immobilisations hachurées.
- **Urgences** : demandes d'urgence chauffage (aussi en tête de « Aujourd'hui » tant qu'elles sont ouvertes) :
  coordonnées, site, puissance, chaufferie conseillée, note interne, statuts nouvelle / client rappelé / traitée / sans suite.
- **Parc** : unités libres aujourd'hui ; immobilisations (entretien, réparation, VGP) qui retirent du matériel de la location.

## Démonstration sans serveur

`node location/build-demo.js` produit `dist/location-demo/index.html` (site) et `admin.html` (administration, mot de
passe au choix) : tout fonctionne dans le navigateur, les réservations restent sur l'appareil. Des réservations
d'exemple datées autour d'aujourd'hui remplissent l'administration.

## Logo

Fichiers dans `location/public/logo/` :

| Fichier | Usage |
|---|---|
| `logo-tecniloc.svg` / `.png` (1600 px) | Logo complet sur fond clair (site, devis, e-mails, impression) |
| `logo-tecniloc-blanc.svg` / `.png` | Logo complet sur fond foncé (pied de page, véhicules, vêtements) |
| `icone-tecniloc.svg`, `-512.png`, `-180.png` | Pictogramme seul : icône d'onglet, téléphone, réseaux sociaux |
| `icone-tecniloc-blanc.svg` | Pictogramme sur fond foncé |

Couleurs : bleu marine `#1F3864` et orange `#E0701B` (celles de TECNITUB). Police : Inter Display ExtraBold, en tracés
(aucune police à installer). Le pictogramme est un « T » dessiné en tuyauterie : barre à brides et jambe coudée.
Les SVG se régénèrent avec `python3 location/outils/logo.py location/public/logo` (paquet `fonttools`, police Inter).

## Parc et fiches produit

Le parc reprend le fichier « Materiel_location_liens_achat.xlsx » (51 matériels), complété des machines de coupe orbitale Axxair 222 et 322 (catalogue Axxair, `public/fiches/`) : 53 matériels, 65 unités, 9 catégories :
quantité, valeur d'achat et tarif jour. Week-end = 1,5 jour, semaine = 4 jours, caution = 30 % de la valeur
(arrondie, 100 € au moins). Tout se règle matériel par matériel dans `location/catalogue.js` (`jour`, `weekend`,
`semaine`, `caution` peuvent être fixés à la main).

Chaque matériel a une **fiche produit imprimable** (`#/fiche-produit/<id>`, bouton « Fiche produit à imprimer » sur sa
page) : tarifs, plage d'utilisation, caractéristiques, contenu, accessoires à louer avec, consommables et options avec
leurs prix, lien vers la fiche technique du fabricant. Impression A4 ou enregistrement PDF depuis le navigateur.

**Photos** : `location/public/photos/<id>.jpg`, extraites des fiches techniques des fabricants (images des PDF,
détourées sur fond blanc). Elles sont déclarées par le champ `photo` du matériel dans `catalogue.js` et remplacent le
pictogramme sur la carte du catalogue, la page du matériel et la fiche produit (avec la mention de la source). Sans
photo, le pictogramme reste affiché. Pour en ajouter une : déposer le JPEG (fond blanc, 800 px max) et renseigner
`photo: 'photos/<id>.jpg'`. Une galerie de photos complémentaires (`galerie: [{ src, legende }]`) s'affiche sous la fiche : c'est le cas des machines de coupe Axxair (8 photos du catalogue). La démo intègre les photos directement dans la page.

- Fiches relevées sur la documentation du fabricant : sertisseuse REMS Akku-Press 22 V ACC (et ses pinces), REMS Cento,
  REMS Frigo 2 F-Zero, Virax Phénix IV, Virax 2408, Virax 2620, cônes Kimo Si-CONESKIT1, coupe orbitale Axxair 222 et 322. Prix d'accessoires marqués ¹ :
  prix publics HT conseillés REMS.
- Autres matériels (`modeleAConfirmer`) : caractéristiques types de la catégorie, en attendant le choix du modèle acheté.
  Les prix de consommables non marqués ¹ sont indicatifs.
- Chaufferies mobiles : livraison et mise en service par l'agence obligatoires (`livraisonObligatoire`).
