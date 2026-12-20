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
| `LOCATION_SITE_URL` | adresse de la requête | Adresse publique du site (ex. `https://www.tecniloc.fr`) : liens canoniques, plan du site, données structurées |
| `LOCATION_AVIS_URL` | — | Lien Google « Demander des avis » de la fiche d'établissement (https) envoyé aux clients après le retour |
| `TLS_DIR`, `TLS_CERT`/`TLS_KEY`, `TLS_PFX` | — | HTTPS, comme pour Pipe-Fit |

## Site public

- **Accueil** : « Que devez-vous faire ? » (travail, diamètre, matière), bandeau urgence chauffage, kits chantier,
  familles de matériel, les plus demandés, déroulé d'une location.
- **Trouver par besoin** (`/besoin`, `/besoin/<travail>`) : 14 travaux. Chaque travail pose ses propres questions :
  diamètre et matière pour couper, sertir, souder le PE, fileter, geler ; **pression d'essai et fluide** pour éprouver un
  réseau ; **procédé de soudage, matière, épaisseur et courant disponible** pour souder l'acier ou l'inox ; poids et
  mouvement pour lever ; puissance pour chauffer en secours ; débit d'air pour les mesures de ventilation. Le site donne
  le matériel qui convient, l'accessoire à louer avec, et un conseil quand rien ne convient (essai pneumatique, plus de
  40 bar…) ; le matériel écarté reste consultable avec ses limites.
- **Kits chantier** (`/kits`, `/kits/<kit>`) : 10 ensembles prêts (sertissage cuivre, tuyauterie inox DN 200 / DN 300, vanne sans
  vidange, épreuve avec PV, mesures RE2020…), disponibilité de chaque élément aux dates choisies et ajout du kit
  entier à la réservation. Prix = somme des matériels (pas de remise kit).
- **Urgence chauffage** (`/urgence-chauffage`, bouton rouge du menu) : appel direct, formulaire court, chaufferie conseillée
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

Travaux, critères (`CRITERES`), limites de chaque matériel et kits : `location/besoins.js` (partagé par le site, le serveur et la démo).

## Référencement (SEO)

Chaque page a sa propre adresse et le serveur envoie la page déjà écrite (titre, description, contenu, lien canonique,
données structurées schema.org en JSON-LD) : Google la lit sans exécuter le JavaScript, puis le site reprend la main
pour la navigation. Pages et textes : `location/pages.js` (partagé par le serveur et le site).

| Adresse | Page | Données structurées |
|---|---|---|
| `/` | accueil | LocalBusiness (adresse, téléphone, horaires, zone desservie) |
| `/location`, `/categorie/<famille>` | catalogue | ItemList |
| `/location/<id>` | matériel | Product + offres de location jour / semaine, fil d'Ariane |
| `/besoin/<travail>`, `/kits/<kit>` | trouver par besoin, kit chantier | ItemList, fil d'Ariane |
| `/urgence-chauffage` | urgence chauffage | Service |
| `/zones`, `/zones/<secteur>` | « Location de matériel à Annonay / Saint-Étienne / Valence… » | Service + zone desservie |
| `/comment-louer`, `/conditions` | pages d'information | — |

- `/sitemap.xml` liste les pages indexables, `/robots.txt` écarte `/admin`, `/api/`, la réservation et le suivi.
  Déclarer `https://<domaine>/sitemap.xml` dans Google Search Console.
- Réservation, suivi, confirmation et fiches à imprimer sont en `noindex`. Une adresse inconnue renvoie une vraie 404 ;
  `/index.html` et les adresses finissant par `/` redirigent (301).
- Les anciens liens `#/materiel/…` sont convertis automatiquement vers la nouvelle adresse.
- Secteurs desservis (communes, distances, matériel mis en avant, textes) : `location/zones.js`. **Communes et
  distances sont approximatives : à vérifier et à compléter par des exemples de chantiers réels avant la mise en ligne.**

## Règles de prix (`location/catalogue.js`)

- Jours calendaires du retrait au retour inclus ; semaines complètes au tarif semaine, jours restants au tarif jour
  sans dépasser une semaine ; −10 % dès 28 jours, −15 % dès 90 jours, −20 % dès 180 jours ; 365 jours au plus en ligne ; remise du compte professionnel en plus.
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
- **Avis Google** : pour une location rendue depuis moins de 14 jours, « Aujourd'hui » liste les clients à qui
  demander un avis ; boutons « Avis par e-mail » / « Avis par SMS » (message prêt avec le lien `LOCATION_AVIS_URL`)
  dans le volet de la réservation. La demande est notée dans l'historique et le client sort de la liste.
- **Matériels** et **Documents** : voir « Matériels et documents gérés dans l'administration ».
- **Parc** : unités libres aujourd'hui ; immobilisations (entretien, réparation, VGP) qui retirent du matériel de la location ;
  état des **étalonnages** des appareils de mesure (valide, à renouveler sous 30 jours, expiré, date à renseigner).
- Une demande cochée « Mesures pour un rapport » affiche dans le volet : joindre la copie des certificats d'étalonnage.

## Matériels et documents gérés dans l'administration

Sans toucher au code, depuis `/admin` :

- **Matériels** : liste avec recherche, pastilles « ajouté », « modifié », « retiré ». « Ajouter un matériel » ou
  « Modifier » ouvre la fiche complète : nom, catégorie, nombre au parc, marque, référence, prix jour, valeur d'achat
  (week-end, semaine et caution calculés si laissés vides), résumé, capacités, caractéristiques, fourni avec,
  consommables (`nom ; prix ; unité ; réf.`), note, habilitation, appareil de mesure (avec ou sans certificat),
  livraison obligatoire, porte-engin, photo (JPEG, PNG, WebP) et fiche technique (PDF). Le matériel est en ligne aussitôt :
  page, catalogue, réservation, plan du site. « Retiré de la location » le sort du site (son adresse reste, non indexée)
  sans toucher aux réservations passées. Sur une fiche d'origine, « Rétablir l'origine » annule les modifications ;
  un matériel ajouté jamais réservé peut être supprimé.
- **Documents** : dépôt d'un certificat d'étalonnage, rapport de VGP, rapport de contrôle, fiche technique, notice ou
  autre document, par matériel, avec n° de série, date, fin de validité et organisme. Le nouveau document **remplace**
  le précédent (même matériel, même type, même n° de série), archivé et toujours consultable. Les certificats d'étalonnage
  renseignent les n° de série et dates de validité affichés sur la fiche (« Étalonnage et traçabilité ») et dans
  « Parc ». Échéances à moins de 30 jours (ou dépassées) : pastille sur l'onglet, liste en tête de « Aujourd'hui »
  avec « Déposer le nouveau ».
- **Confidentialité** : certificats, VGP, rapports et documents internes ne sont jamais publics (`fichiers/prives/`,
  servis à l'agence connectée) ; fiches techniques, notices et photos sont publiques (`/fichiers/<id>`). Dans le volet
  d'une réservation, l'agence saisit les **n° de série remis** ; le client connecté à son espace pro télécharge le
  certificat en vigueur pendant sa location (le plus récent par appareil), et seulement celui-là.
- Stockage : tables `parc` et `documents` de la base, fichiers dans `fichiers/` à côté de la base (à sauvegarder avec
  elle). Dépôt : PDF, JPEG, PNG ou WebP, 20 Mo au plus, contenu contrôlé. `/catalogue.js` est servi complété du parc
  géré dans l'administration.
- Limites : un matériel ajouté n'entre pas dans « Par besoin », les kits ni l'assistant « J'ai un chantier » (règles
  écrites dans `besoins.js` et `chantiers.js`). Dans la démonstration, tout reste sur l'appareil (1,5 Mo par fichier).

## Bureaux de contrôle et diagnostic

- **Étalonnage** : renseigné en déposant les certificats dans l'onglet « Documents » (voir ci-dessus). Dans le code,
  chaque appareil de mesure porte dans `catalogue.js` un champ
  `etalonnage: { certificat, unites: [{ serie, validite }] }`. `certificat: true` quand un certificat est remis avec
  l'appareil ; `unites` : un élément par appareil du parc, numéro de série et date de fin de validité (`AAAA-MM-JJ`).
  La fiche (site, page indexée, fiche à imprimer) affiche une rubrique « Étalonnage et traçabilité » : certificat,
  puis « N° de série … : étalonnage valide jusqu'au … » (ou « en cours de réétalonnage » une fois la date passée).
  Sans date renseignée : « numéro de série et date de validité indiqués sur le bon de location ».
- **Accueil** : bandeau « Professionnels du contrôle et du diagnostic » vers la recherche `/besoin/rapport`.
- **Recherche « Réaliser des mesures pour un rapport »** : choix de la mesure (eau, air, température et humidité,
  pression, gaz, thermographie, inspection vidéo).
- **Réservation** : case « Mesures pour un rapport » proposée dès qu'un appareil étalonnable est dans la réservation.

## Services (`location/services.js`)

Page `/services` (menu « Services ») et pages indexées, chacune avec son formulaire de demande. Les demandes
(`POST /api/demandes`, numéros `DEM-AAAA-NNNN`) arrivent dans l'onglet **Demandes** de l'administration (statuts
nouvelle, client contacté, devis envoyé, acceptée, sans suite ; note interne) et en tête de « Aujourd'hui ».

- **Prestations avec technicien** (`/prestations`, `/prestations/<id>`) : équilibrage aéraulique, équilibrage hydraulique,
  thermographie, inspection vidéo, contrôle de combustion, désembouage. Prix « dès » indicatifs dans `PRESTATIONS`
  (à ajuster), déroulement, livrables, matériel utilisé (lien vers la location).
- **Compte professionnel** (`/compte-pro`) : demande avec raison sociale, SIRET et e-mail. L'agence indique la remise
  (30 % au plus) puis « Ouvrir le compte » et crée le code d'accès à l'espace pro : seules les réservations faites
  par le client **connecté à son espace pro** (avec l'adresse e-mail du compte) reçoivent la remise, calculée par le serveur sur le montant de la location (ligne « Remise compte professionnel » ; compte pro affiché
  dans le volet de la réservation). Fermer un compte : passer la demande en « Sans suite ».
- **Location longue durée** (`/location-longue-duree`) : −10 % dès 4 semaines, −15 % dès 3 mois, −20 % dès 6 mois
  (`REMISES_LONGUES` dans `catalogue.js`), réservation en ligne jusqu'à 365 jours ; au-delà ou pour plusieurs
  matériels, demande de devis.
- **Matériel d'occasion** (`/occasion`) : annonces créées dans l'onglet **Occasion** de l'administration (matériel du
  parc pour la photo, prix HT, année, état, description ; statuts en vente, réservée, vendue). Le visiteur envoie
  « Je suis intéressé » (avec une offre) ou une alerte pour un matériel recherché.
- **Contrat chauffage saisonnier** (`/chauffage-saisonnier`) : chaufferie réservée d'octobre à avril pour les syndics,
  bailleurs et collectivités ; demande avec type de bâtiment, nombre de sites, puissance, astreinte.

## Assistant « J'ai un chantier » (`location/chantiers.js`)

Pages `/chantier` et `/chantier/<id>` (menu « J'ai un chantier ») : réseau serti, tuyauterie soudée TIG, acier fileté,
vanne sans vidange, PE / PP-R soudé, épreuve avec PV, équilibrage aéraulique et hydraulique, désembouage. Le client
décrit son chantier (matière, Ø, épaisseur, nombre de raccords ou de soudures, équipes) ; l'assistant propose le lot
de matériel (quantités bornées au parc), une **durée conseillée** (cadences moyennes) et une **estimation des
consommables** chiffrée avec les prix du catalogue (`conso` de chaque matériel) : molettes, lames, baguettes, argon,
électrodes, huile, rapport d'épreuve… Les règles (ordres de grandeur) sont affichées au client et modifiables dans
`CHANTIERS`. « Tout ajouter à ma réservation » remplit le panier ; les consommables cochés partent avec la réservation
(`consommables`, contrôlés et rechiffrés par le serveur), apparaissent dans le volet de l'administration pour être
préparés, et sont **facturés au réel** : ils ne s'ajoutent pas au total de la location.

## Avis et références (onglet « Avis et références » de l'administration)

L'agence saisit les avis clients (auteur, note, texte, date, source Google ou client) et les références de chantiers
(titre, client avec son accord, lieu, année, prestation, matériels utilisés, description), qu'elle peut masquer ou
supprimer, ainsi que la note de la fiche Google (note, nombre d'avis, lien), recopiée à la main : les avis Google ne
sont pas lus automatiquement. Publication : bloc « Ils nous font confiance » de l'accueil, page `/references`,
références liées sur les fiches matériel et les pages de prestation. Pas de note agrégée en données structurées
(Google ignore les avis publiés par l'entreprise sur son propre site).

## Espace client pro (`/espace-pro`)

Pour un compte pro ouvert, l'agence crée un **code d'accès** (panneau « Comptes professionnels » de l'onglet
Demandes) : affiché une seule fois, avec un lien pour l'envoyer par e-mail ; seule son empreinte est gardée. Un nouveau
code remplace l'ancien et ferme les sessions ; un compte passé « Sans suite » ne se connecte plus. Le client se
connecte avec l'e-mail du compte et le code (`POST /api/pro/login`, limité à 10 essais / 15 min, cookie `pro_sid`
HttpOnly de 30 jours) et retrouve : remise et mode de facturation, réservations en cours et passées (chantier, bon de
commande, consommables), bouton « Relouer », appareils de mesure loués et certificats, demandes, **synthèse mensuelle**
et export CSV. Connecté, ses coordonnées sont reprises (e-mail du compte non modifiable) et la remise s'affiche dans le récapitulatif ;
sans connexion, aucune remise, même avec l'adresse e-mail du compte.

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

Chaque matériel a une **fiche produit imprimable** (`/location/<id>/fiche-produit`, bouton « Fiche produit à imprimer » sur sa
page) : tarifs, plage d'utilisation, caractéristiques, contenu, accessoires à louer avec, consommables et options avec
leurs prix, lien vers la fiche technique du fabricant. Impression A4 ou enregistrement PDF depuis le navigateur.

**Photos** : `location/public/photos/<id>.jpg`, extraites des fiches techniques des fabricants (images des PDF,
détourées sur fond blanc). Elles sont déclarées par le champ `photo` du matériel dans `catalogue.js` et remplacent le
pictogramme sur la carte du catalogue, la page du matériel et la fiche produit (avec la mention de la source). Sans
photo, le pictogramme reste affiché. Pour en ajouter une : déposer le JPEG (fond blanc, 800 px max) et renseigner
`photo: 'photos/<id>.jpg'`. Une galerie de photos complémentaires (`galerie: [{ src, legende }]`) s'affiche sous la fiche : c'est le cas des machines de coupe Axxair (8 photos du catalogue). La démo intègre les photos directement dans la page.

- Fiches relevées sur la documentation du fabricant : sertisseuse REMS Akku-Press 22 V ACC (et ses pinces), REMS Cento,
  REMS Frigo 2 F-Zero, Virax Phénix IV, Virax 2408, Virax 2620, cônes Kimo Si-CONESKIT1, coupe orbitale Axxair 222 et 322, centrale de désembouage Virax Virafal 295050 (prix des additifs sur demande), manomètre numérique enregistreur RS PRO (code RS 854-196, fiche RS traduite en français), poste TIG EWM Picotig 180 puls DC 5P (brochure EWM), machine bout à bout Tecnodue Euro 160 manuelle sur pieds (Ø 40 à 160), fileteuse RIDGID 300 Compact avec outil de rainurage DN 150 (sans photo), chanfreineuses Stinger 76E et 120E (photos fournies par TECNITUB), module de chanfrein orbital Axxair GA122 (outil et moteur, loué uniquement avec une coupe orbitale : contrôle `seulementAvec` dans `totaliser`), cric à griffe Tractel Hydrofor H5 5 t (SELM 154-243269), patins rouleurs LEVAC 6135AS20 2 t (jeu de 4) , patin orientable à timon LEVAC 6135SS40 4 t, portique d'atelier alu Huchez 1 000 kg portée 4 m (réf. LJ25546N, Manutan A910361), lève-charge manuel KSF BD 1 180 kg (réf. KTBD1), monte-escalier à chenilles Compartec CT310 300 kg (art. DA15931), chariot de transport électrique JUNG JLA-e 15/30 G, grue d'atelier pliante LEVAC 6028C 2 t, grue d'atelier pliable à porte-à-faux SCH075 750 kg (Transpalette Direct), détecteur 4 gaz MSA ALTAIR 4X, dresseuse de tubes Protem SE65 (Ø 12,7 à 60,3), affûteuse d'électrodes Orbitalum ESG Plus, enregistreur Kimo Kistock KH50, débitmètre à ultrasons Portaflow PF330 V2 (GF, ex-Micronics), valise de mesure d'équilibrage Tecofi RCC, thermo-anémo-manomètre Kimo MP 210, caméra d'inspection Tubicam Trio HD (Ø 20 à 400), balomètre Kimo DBM 620, analyseur de combustion Testo 300 Longlife, caméra thermique Testo 872s (fiche traduite de l'allemand). Prix d'accessoires marqués ¹ :
  prix publics HT conseillés REMS.
- Autres matériels (`modeleAConfirmer`) : caractéristiques types de la catégorie, en attendant le choix du modèle acheté.
  Les prix de consommables non marqués ¹ sont indicatifs.
- Chaufferies mobiles : livraison et mise en service par l'agence obligatoires (`livraisonObligatoire`).
