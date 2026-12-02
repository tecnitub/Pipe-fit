# Tecnologie — site de location de matériel (TECNITUB)

Site public de location de matériel (outillage de tuyauterie, soudage, élévation, perçage, essais, énergie) avec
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

- **Accueil** : recherche par catégorie et par dates, familles de matériel, les plus demandés, déroulé d'une location.
- **Catalogue** : filtres par catégorie ; avec des dates, prix de la période et pastille de disponibilité sur chaque carte.
- **Fiche matériel** : tarifs jour / week-end / semaine, caution, caractéristiques, accessoires fournis, autorisations
  demandées (CACES…), **calendrier des disponibilités** (libre / peu d'unités / complet), choix des dates au calendrier,
  quantité et prix calculé en direct.
- **Réservation** : plusieurs matériels avec des dates différentes, retrait à l'agence ou livraison par zone
  (supplément porte-engin pour la nacelle), garantie casse-vol (10 %) ou attestation d'assurance, coordonnées,
  conditions générales. Aucun paiement en ligne : la demande bloque le matériel, l'agence confirme.
- **Ma réservation** : suivi par numéro + e-mail, historique, annulation en ligne jusqu'à la veille du retrait.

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
- **Parc** : unités libres aujourd'hui ; immobilisations (entretien, réparation, VGP) qui retirent du matériel de la location.

## Démonstration sans serveur

`node location/build-demo.js` produit `dist/location-demo/index.html` (site) et `admin.html` (administration, mot de
passe au choix) : tout fonctionne dans le navigateur, les réservations restent sur l'appareil. Des réservations
d'exemple datées autour d'aujourd'hui remplissent l'administration.

## Logo

Fichiers dans `location/public/logo/` :

| Fichier | Usage |
|---|---|
| `logo-tecnologie.svg` / `.png` (1600 px) | Logo complet sur fond clair (site, devis, e-mails, impression) |
| `logo-tecnologie-blanc.svg` / `.png` | Logo complet sur fond foncé (pied de page, véhicules, vêtements) |
| `icone-tecnologie.svg`, `-512.png`, `-180.png` | Pictogramme seul : icône d'onglet, téléphone, réseaux sociaux |
| `icone-tecnologie-blanc.svg` | Pictogramme sur fond foncé |

Couleurs : bleu marine `#1F3864` et orange `#E0701B` (celles de TECNITUB). Police : Inter Display ExtraBold, en tracés
(aucune police à installer). Le pictogramme est un « T » dessiné en tuyauterie : barre à brides et jambe coudée.
Les SVG se régénèrent avec `python3 location/outils/logo.py location/public/logo` (paquet `fonttools`, police Inter).
