// Location de matériel TECNITUB : parc, tarifs et règles de calcul (prix, durée, disponibilités).
// Partagé par le serveur (location/server.js), la démonstration sans serveur et les pages du site :
// le serveur recalcule toujours le prix et la disponibilité, les montants du navigateur ne sont qu'indicatifs.
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Catalogue = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TVA = 0.20;
  const ASSURANCE = 0.10;            // garantie casse-vol : 10 % du montant de location HT
  // Location longue durée : remise sur l'ensemble de la ligne selon la durée (palier le plus élevé atteint)
  const REMISES_LONGUES = [{ jours: 28, taux: 0.10, nom: '4 semaines' }, { jours: 90, taux: 0.15, nom: '3 mois' }, { jours: 180, taux: 0.20, nom: '6 mois' }];
  const REMISE_LONGUE = REMISES_LONGUES[0]; // premier palier (textes courts « dès 4 semaines »)
  const DUREE_MAX = 365;             // au-delà : sur devis
  const REMISE_PRO_MAX = 0.30;       // remise d'un compte professionnel : 30 % au plus
  const DELAI_MIN_JOURS = 1;         // retrait au plus tôt le lendemain de la réservation

  // Parc repris du fichier « Materiel_location_liens_achat.xlsx » (mise à jour du 02/12/2026) :
  // quantité, valeur d'achat HT et tarif jour. Week-end = 1,5 jour, semaine = 4 jours, caution = 30 % de la valeur.
  // Fiches marquées « fiche » : caractéristiques et prix d'accessoires relevés sur la fiche technique du fabricant.
  // Les autres : caractéristiques types de la catégorie, modèle exact à confirmer à l'achat (modeleAConfirmer).
  // Consommables : prix HT de vente au client. « fab » = prix public HT conseillé du fabricant, sinon prix indicatif.
  const CATEGORIES = [
    { id: 'sertissage', nom: 'Sertissage', desc: 'Sertisseuse REMS, pinces et boucles.' },
    { id: 'preparation', nom: 'Coupe et préparation', desc: 'Coupe-tube, chanfreineuse.' },
    { id: 'soudage', nom: 'Soudage', desc: 'TIG, MMA, MIG, orbital, motosoudeuse.' },
    { id: 'assemblage', nom: 'Assemblage, filetage, cintrage', desc: 'Polyfusion, PE, filière, cintreuse, rainureuse.' },
    { id: 'essais', nom: 'Essais et contrôle', desc: 'Épreuve, enregistreur, caméra, congélation, désembouage.' },
    { id: 'mesure', nom: 'Mesure et mise en service', desc: 'Débit, équilibrage, aéraulique, combustion, thermographie.' },
    { id: 'froid', nom: 'Froid', desc: 'Manifold, récupération, détection de fuite.' },
    { id: 'manutention', nom: 'Manutention et levage', desc: 'Palans, portique, lève-gaines, gerbeur, rouleurs.' },
    { id: 'chaufferie', nom: 'Chaufferies mobiles', desc: 'De 50 à 1 000 kW, chauffage de secours.' },
  ];

  const ATT_FLUIDES = 'Attestation de capacité fluides frigorigènes du client exigée au retrait.';
  const VGP = 'Matériel de levage : vérification générale périodique à jour, rapport fourni.';
  const GENERIQUE = 'Caractéristiques types de la catégorie : marque et modèle exacts indiqués à la réservation.';

  // Photos du catalogue Axxair (coupe orbitale 122 à 322), communes aux machines 222 et 322
  const GALERIE_AXXAIR = [
    { src: 'photos/axxair-atelier.jpg', legende: 'Machine en place sur son support, en atelier' },
    { src: 'photos/axxair-serrage.jpg', legende: 'Mise en place du tube : serrage concentrique' },
    { src: 'photos/axxair-coupe.jpg', legende: 'Coupe d\'équerre, sans déformation ni bavure' },
    { src: 'photos/axxair-mors.jpg', legende: 'Mors de serrage en inox' },
    { src: 'photos/axxair-lame.jpg', legende: 'Lame au plus près des mors : moins de vibrations' },
    { src: 'photos/axxair-arriere.jpg', legende: 'Arrière fermé : aucune pièce tournante apparente' },
    { src: 'photos/axxair-valise.jpg', legende: 'Moteur livré en valise avec son outillage' },
    { src: 'photos/axxair-caisse.jpg', legende: 'Caisse bois de transport' },
  ];

  // Fiches écrites dans ce fichier ; l'administration peut les modifier, en ajouter ou en retirer (appliquerParc)
  const BRUTS = [
    /* --- Sertissage --- */
    { id: 'sertisseuse', photo: 'photos/sertisseuse.jpg', cat: 'sertissage', picto: 'sertisseuse', nom: 'Sertisseuse à batterie REMS Akku-Press 22 V ACC', marque: 'REMS', ref: '576011 R220', parc: 2, valeur: 2384, jour: 50, poids: 3.3,
      fiche: 'https://www.rems.de/dl/10_cat/fra-BEL/sections/REMS-Akku-Press-22-V-ACC-fra-BEL.pdf', site: 'https://www.rems.de',
      resume: 'Sertisseuse radiale 32 kN, retour automatique, contrôle de la pression de sertissage.',
      plage: ['Raccords à sertir Ø 10 à 108 (110) mm, Ø ⅜ à 4"', 'Tous systèmes à sertir courants : cuivre, inox, acier, multicouche (avec la pince ou la boucle du profil du raccord)', 'Pinces REMS et pinces 32 kN d\'autres marques', 'Température de service de la batterie : −10 à +60 °C'],
      caracs: ['Force de poussée 32 kN, entraînement électrohydraulique', 'Moteur à batterie 22 V, 380 W', 'Retour automatique du piston (ACC), sertissage par impulsions', 'Capteur de pression et affichage du résultat par LED blanche / rouge', 'Porte-pince pivotant à 360°, verrouillage automatique de la pince', 'Batterie Li-Ion 22 V 2,5 Ah (54 Wh) : environ 200 sertissages DN 15 par charge', 'Longueur avec pince V 15 : 35,5 cm', 'Éclairage LED de la zone de travail'],
      inclus: ['2 batteries Li-Ion 22 V 2,5 Ah', 'Chargeur rapide 90 W', 'Coffret L-Boxx'],
      note: 'Pinces et boucles non comprises : louez le jeu correspondant au profil de vos raccords.',
      conso: [{ nom: 'Batterie Li-Ion 22 V 2,5 Ah, 54 Wh (achat)', ref: '571571 R22', prix: 199, unite: 'pièce', fab: true },
        { nom: 'Adaptateur secteur 22 V (fonctionnement sans batterie), location', ref: '571567 R220', prix: 8, unite: 'jour' },
        { nom: 'Chargeur rapide 290 W, location', ref: '571587 R220', prix: 6, unite: 'jour' }] },
    { id: 'pinces-m', cat: 'sertissage', picto: 'pinces', nom: 'Jeu de 8 pinces à sertir profil M, Ø 12 à 54 mm', marque: 'REMS', parc: 2, valeur: 1760, jour: 25, poids: 18, accessoireDe: 'sertisseuse',
      fiche: 'https://www.rems.de/dl/10_cat/fra-BEL/sections/REMS-Akku-Press-22-V-ACC-fra-BEL.pdf', site: 'https://www.rems.de',
      resume: 'Pinces profil M pour raccords inox, acier et cuivre à sertir.',
      plage: ['Profil M : Ø 12 – 15 – 18 – 22 – 28 – 35 – 42 – 54 mm', 'Raccords à sertir inox, acier électro-zingué, cuivre (systèmes à profil M)', 'Pour sertisseuses radiales 32 kN (REMS Akku-Press et compatibles)'],
      caracs: ['8 pinces en acier trempé', 'Vérifier que le profil M est bien celui exigé par la marque de vos raccords'],
      inclus: ['Coffret de rangement'], conso: [] },
    { id: 'boucles-m', cat: 'sertissage', picto: 'pinces', nom: 'Boucles de sertissage profil M Ø 64 / 76,1 / 88,9 + pince-mère', marque: 'REMS', parc: 1, valeur: 2450, jour: 40, poids: 14, accessoireDe: 'sertisseuse',
      fiche: 'https://www.rems.de/dl/10_cat/fra-BEL/sections/REMS-Akku-Press-22-V-ACC-fra-BEL.pdf', site: 'https://www.rems.de',
      resume: 'Grands diamètres en profil M, avec la pince-mère d\'entraînement.',
      plage: ['Profil M : Ø 64 – 76,1 – 88,9 mm', 'Pour sertisseuses radiales 32 kN, avec la pince-mère fournie'],
      caracs: ['Boucles articulées : se posent autour du raccord, la pince-mère les referme', 'Sertissage en une passe'],
      inclus: ['3 boucles', 'Pince-mère', 'Coffret'], conso: [] },
    { id: 'pinces-th', cat: 'sertissage', picto: 'pinces', nom: 'Jeu de pinces multicouche / PER profil TH, Ø 16 à 63 mm', marque: 'REMS', parc: 2, valeur: 1540, jour: 25, poids: 16, accessoireDe: 'sertisseuse',
      fiche: 'https://www.rems.de/dl/10_cat/fra-BEL/sections/REMS-Akku-Press-22-V-ACC-fra-BEL.pdf', site: 'https://www.rems.de',
      resume: 'Pinces pour raccords multicouche et PER à profil TH.',
      plage: ['Profil TH : Ø 16 à 63 mm', 'Tubes multicouche et PER (systèmes à profil TH)'],
      caracs: ['Vérifier le profil exigé par la marque des raccords (TH, U, H…) : d\'autres profils sur demande'],
      inclus: ['Coffret de rangement'], conso: [] },

    /* --- Coupe et préparation --- */
    { id: 'cento', photo: 'photos/cento.jpg', cat: 'preparation', picto: 'coupe-orbital', nom: 'Machine à couper les tubes REMS Cento Basic + 3 molettes', marque: 'REMS', ref: '845001 R220', parc: 1, valeur: 1905, jour: 45, poids: 16.8,
      fiche: 'https://www.rems.de/dl/10_cat/fra-BEL/sections/REMS-Cento-fra-BEL.pdf', site: 'https://www.rems.de',
      resume: 'Coupe à angle droit, sans copeaux ni bavure extérieure, à sec : idéale pour le sertissage.',
      plage: ['Inox, acier électro-zingué, cuivre des systèmes à sertir : Ø 8 à 108 mm', 'Acier EN 10255 : DN 6 à 100 (Ø ⅛ à 4", 10 à 115 mm)', 'Fonte SML EN 877 : DN 50 à 100', 'Plastique SDR 11, paroi ≤ 10 mm : Ø 10 à 110 mm', 'Multicouche : Ø 10 à 110 mm', 'Tubes Ø 8 à 22 mm : en posant deux tronçons Ø 28 sur les rouleaux'],
      caracs: ['Moteur universel 230 V, 1 200 W', 'Vitesse 115 tr/min : tube inox Ø 54 coupé en 4 s', 'Interrupteur de sécurité à pédale', 'Construction en fonte, 4 rouleaux de rotation en acier trempé (Ø 22 à 115 mm)', 'Raccordement pour ébavureur REMS REG'],
      inclus: ['3 molettes : Cu-INOX, St (acier, fonte), V (plastique, multicouche)', 'Clé plate hexagonale', 'Support'],
      conso: [{ nom: 'Molette de coupe Cu-INOX (inox, acier électro-zingué, cuivre)', ref: '845050 R', prix: 115, unite: 'pièce', fab: true },
        { nom: 'Molette de coupe St (acier, fonte SML)', ref: '845052 R', prix: 115, unite: 'pièce', fab: true },
        { nom: 'Molette de coupe V (plastique, multicouche)', ref: '845051 R', prix: 115, unite: 'pièce', fab: true },
        { nom: 'Molette de coupe C-SF (acier électro-zingué, coupe + chanfrein)', ref: '845055 R', prix: 115, unite: 'pièce', fab: true },
        { nom: 'Ébavureur intérieur REG 28-108, location', ref: '113840 R', prix: 8, unite: 'jour' },
        { nom: 'Appareil de marquage de profondeur d\'emboîtement, location', ref: '845530 R', prix: 4, unite: 'jour' }],
      usure: 'Molette rendue usée ou cassée : facturée au prix ci-dessous.' },
    { id: 'coupe-orbitale-222', photo: 'photos/axxair-machine.jpg', galerie: GALERIE_AXXAIR, photoNote: 'gamme 122 à 322, modèle 172 représenté', cat: 'preparation', picto: 'coupe-orbital', nom: 'Machine de coupe orbitale Axxair 222, tubes jusqu\'à Ø 219 (DN 200)', marque: 'Axxair', ref: '222FS29', parc: 1, valeur: 9500, jour: 110, poids: 59,
      fiche: 'fiches/axxair-coupe-orbitale.pdf', site: 'https://www.axxair.com',
      resume: 'Coupe orbitale à froid par lame scie tournant autour du tube : coupe d\'équerre sans déformation, prête à souder (inox fine paroi, acier).',
      plage: ['Ouverture avec mors de base : Ø 128 à 228 mm', 'Ouverture avec mors supplémentaires (fournis) : Ø 55 à 155 mm', 'Épaisseur coupée : jusqu\'à 5 mm selon la matière', 'Inox, acier, tubes fine paroi'],
      caracs: ['Moteur rapide 230 V, 1 200 W, variateur électronique avec compensateur de couple', '6 vitesses de rotation de lame : 95 à 280 tr/min', 'Serrage concentrique multi-contacts, mors en inox : pas de déformation du tube', 'Perpendicularité de coupe < 0,25 mm', 'Joint tournant électrique : rotation continue sans enrouler le câble', 'Moteur double sortie (2 positions de lame) : reprise de coude possible', 'Dimensions (H × L × l) : 548 × 594 × 304 mm', 'Option : module de chanfrein Axxair GA122 monté sur le même cercle (kit « Coupe et chanfrein orbital »)'],
      inclus: ['Mors de base et mors supplémentaires', 'Manivelle de rotation', 'Moteur en valise avec son outillage', 'Lame scie montée'],
      conso: [{ nom: 'Lame scie HSS pour coupe orbitale (inox / acier)', prix: 85, unite: 'pièce' },
        { nom: 'Lame scie HSS-Co pour inox épais', prix: 120, unite: 'pièce' },
        { nom: 'Graisse pour serrage (cartouche)', prix: 12, unite: 'pièce' }],
      usure: 'Lame rendue émoussée ou cassée : facturée au prix ci-dessous.',
      note: 'Machine de 59 kg : prévoir deux personnes ou un moyen de levage pour la mise en place.' },
    { id: 'coupe-orbitale-322', photo: 'photos/axxair-machine.jpg', galerie: GALERIE_AXXAIR, photoNote: 'gamme 122 à 322, modèle 172 représenté', cat: 'preparation', picto: 'coupe-orbital', nom: 'Machine de coupe orbitale Axxair 322, tubes jusqu\'à Ø 323 (DN 300)', marque: 'Axxair', ref: '322FS29', parc: 1, valeur: 12500, jour: 140, poids: 71,
      fiche: 'fiches/axxair-coupe-orbitale.pdf', site: 'https://www.axxair.com',
      resume: 'Coupe orbitale à froid par lame scie tournant autour du tube : coupe d\'équerre sans déformation, prête à souder (inox fine paroi, acier).',
      plage: ['Ouverture avec mors de base : Ø 230 à 328 mm', 'Ouverture avec mors supplémentaires (fournis) : Ø 141 à 239 mm', 'Épaisseur coupée : jusqu\'à 5 mm selon la matière', 'Inox, acier, tubes fine paroi'],
      caracs: ['Moteur rapide 230 V, 1 200 W, variateur électronique avec compensateur de couple', '6 vitesses de rotation de lame : 95 à 280 tr/min', 'Serrage concentrique multi-contacts, mors en inox : pas de déformation du tube', 'Perpendicularité de coupe < 0,25 mm', 'Joint tournant électrique : rotation continue sans enrouler le câble', 'Moteur double sortie (2 positions de lame) : reprise de coude possible', 'Dimensions (H × L × l) : 649 × 644 × 304 mm', 'Option : module de chanfrein Axxair GA122 monté sur le même cercle (kit « Coupe et chanfrein orbital »)'],
      inclus: ['Mors de base et mors supplémentaires', 'Manivelle de rotation', 'Moteur en valise avec son outillage', 'Lame scie montée'],
      conso: [{ nom: 'Lame scie HSS pour coupe orbitale (inox / acier)', prix: 85, unite: 'pièce' },
        { nom: 'Lame scie HSS-Co pour inox épais', prix: 120, unite: 'pièce' },
        { nom: 'Graisse pour serrage (cartouche)', prix: 12, unite: 'pièce' }],
      usure: 'Lame rendue émoussée ou cassée : facturée au prix ci-dessous.',
      note: 'Machine de 71 kg : prévoir deux personnes ou un moyen de levage pour la mise en place.' },
    { id: 'chanfrein-orbital', cat: 'preparation', picto: 'chanfreineuse', nom: 'Module de chanfreinage orbital Axxair GA122 (outil et moteur), avec la coupe orbitale', marque: 'Axxair', ref: 'GA122', parc: 1, valeur: 5000, jour: 70, poids: null,
      seulementAvec: ['coupe-orbitale-222', 'coupe-orbitale-322'],
      fiche: 'https://www.emtek-italy.com/cat/071_Axxair_GA_122-172-222-322_v.2.4_en-compressed.pdf', site: 'https://www.axxair.com/products/orbital-beveling-machines/ga122-orbital-beveling-machine/',
      resume: 'Outil de chanfrein et moteur Axxair GA122, montés sur le cercle de votre machine de coupe orbitale Axxair : coupe puis chanfrein sans démonter le tube.',
      plage: ['Se loue uniquement avec une machine de coupe orbitale Axxair 222 ou 322, aux mêmes dates : le cercle de serrage est celui de la coupe', 'Diamètres : ceux du cercle loué (222 : Ø 55 à 228 ; 322 : Ø 141 à 328)', 'Chanfrein jusqu\'à 8 mm', 'Tubes acier et inox'],
      caracs: ['Moteur 230 V, 1 550 W, tête de fraisage 2 050 à 7 300 tr/min', 'Plaquettes carbure à vis', 'Chanfrein en V et dressage de face'],
      inclus: ['Moteur de chanfreinage', 'Tête de fraisage avec plaquettes carbure', 'Clés de montage'],
      note: 'Le cercle (bâti et mors de serrage) n\'est pas fourni : il fait partie de la location de la machine de coupe orbitale.',
      conso: [{ nom: 'Plaquette carbure de chanfrein (jeu)', prix: 0, unite: 'sur devis' }],
      usure: 'Plaquettes cassées : facturées sur devis.' },
    { id: 'dresseuse-se65', photo: 'photos/dresseuse-se65-coude.jpg', photoNote: 'motorisation sans fil représentée',
      galerie: [
        { src: 'photos/dresseuse-se65.jpg', legende: 'Dressage d\'un tube inox' },
        { src: 'photos/dresseuse-se65-plan.jpg', legende: 'Plan d\'encombrement' },
      ],
      cat: 'preparation', picto: 'chanfreineuse', nom: 'Dresseuse de tubes portable Protem SE65, Ø 12,7 à 60,3 mm', marque: 'Protem', ref: 'SE65', parc: 1, valeur: 4500, jour: 60, poids: null,
      site: 'https://www.protem.fr/produits/se65-machine-dresseuse-de-tubes-raccords-micro-raccords-et-coudes?ref=SE65',
      resume: 'Dresse d\'équerre l\'extrémité des tubes, raccords, micro-raccords et coudes inox avant soudure TIG ou orbitale : face plane, sans bavure, prête à souder bout à bout.',
      plage: ['Tubes de Ø extérieur 12,7 à 60,3 mm (½" à 2,37")', 'Tubes, raccords, micro-raccords et coudes'],
      caracs: ['Préhension extérieure : se fixe sur le Ø extérieur du tube par douilles de serrage, une douille par diamètre', 'Motorisation électrique ou sans fil', 'Machine portable, utilisable sur chantier ou à l\'établi'],
      inclus: ['Douilles de serrage pour les diamètres demandés à la réservation'], conso: [] },
    { id: 'chanfreineuse', photo: 'photos/chanfreineuse.jpg', photoAgence: true, cat: 'preparation', picto: 'chanfreineuse', nom: 'Chanfreineuse de tubes Stinger 76E, Ø 28 à 76 intérieur', marque: 'Stinger', ref: '30012', parc: 1, valeur: 2444, jour: 60, poids: 10,
      fiche: 'https://www.trick-tools.com/common/documentation/stinger76e_manual.pdf', site: 'https://mpplus.fr/chanfreinage/chanfreineuses-manuelles/stinger/',
      resume: 'Chanfreineuse portative autocentrante : chanfrein et dressage de face avant soudure.',
      plage: ['Serrage intérieur Ø 28 à 76 mm, tube jusqu\'à Ø 89 mm extérieur', 'Paroi jusqu\'à 15 mm d\'épaisseur', 'Chanfrein 0°, 15°, 30° ou 37° (autres angles sur demande)', 'Tubes acier et inox'],
      caracs: ['Machine portative autocentrante, serrage intérieur expansible', 'Moteur électrique 230 V, 1 200 W', 'Poids 10 kg'],
      inclus: ['Mandrins de serrage Ø 28 à 76', 'Outil de chanfrein', 'Clés'],
      conso: [{ nom: 'Plaquette d\'usinage carbure', prix: 25, unite: 'pièce' }, { nom: 'Outil de chanfrein 37,5° (porte-outil)', prix: 95, unite: 'pièce' }] },
    { id: 'chanfreineuse-120', photo: 'photos/chanfreineuse-120.jpg', photoAgence: true, cat: 'preparation', picto: 'chanfreineuse', nom: 'Chanfreineuse de tubes Stinger 120E, Ø 40 à 120 intérieur', marque: 'Stinger', ref: '120E', parc: 1, valeur: 3000, jour: 70, poids: 10,
      fiche: 'https://www.trick-tools.com/common/documentation/stinger76e_manual.pdf', site: 'https://mpplus.fr/chanfreinage/chanfreineuses-manuelles/stinger/',
      resume: 'Chanfreineuse portative autocentrante pour les tubes de Ø 40 à 120 mm intérieur : chanfrein et dressage de face avant soudure.',
      plage: ['Serrage intérieur Ø 40 à 120 mm, tube jusqu\'à Ø 126 mm extérieur', 'Chanfrein 0°, 15°, 30° ou 37° (autres angles sur demande)', 'Tubes acier et inox'],
      caracs: ['Machine portative autocentrante, serrage intérieur par mors interchangeables', 'Moteur électrique 230 V, 1 200 W', 'Poids de l\'ordre de 10 kg'],
      inclus: ['Jeu de mors de serrage Ø 40 à 120', 'Outil de chanfrein', 'Clés'],
      conso: [{ nom: 'Plaquette d\'usinage carbure', prix: 25, unite: 'pièce' }, { nom: 'Outil de chanfrein 37,5° (porte-outil)', prix: 95, unite: 'pièce' }] },

    /* --- Soudage --- */
    { id: 'tig', photo: 'photos/tig.jpg', cat: 'soudage', picto: 'tig', nom: 'Poste à souder TIG DC pulsé EWM Picotig 180 puls DC 5P', marque: 'EWM', ref: '090-002070-00502', parc: 1, valeur: 2500, jour: 50, poids: 10,
      fiche: 'fiches/ewm-picotig-180-puls-dc.pdf', site: 'https://www.ewm-sales.com/de/WIG_Schweissgeraete/Picotig_DC/Picotig_180_puls_DC_5P--090-002070-00502.html',
      galerie: [
        { src: 'photos/tig-face.jpg', legende: 'Face avant et capot de protection de la commande, câble secteur de 3,5 m' },
        { src: 'photos/tig-atelier.jpg', legende: 'Picotig 180 puls DC (à droite) et Picotig 220 puls DC en atelier' },
      ],
      resume: 'Poste inverter portable TIG DC pulsé et électrode enrobée, 180 A, pour l\'inox, l\'acier et le cuivre.',
      plage: ['TIG DC (standard, pulsé) et électrode enrobée (MMA), électrodes cellulosiques comprises', 'Inox, acier, cuivre ; épaisseurs de 0,5 à environ 6 mm en TIG',
        'TIG 5 à 180 A, électrode 5 à 160 A', 'Alimentation 230 V mono (−40 % à +15 %) ; 110–120 V possible, à puissance réduite (TIG 150 A)'],
      caracs: ['Facteur de marche TIG à 40 °C : 180 A à 40 %, 170 A à 60 %, 150 A à 100 %', 'Facteur de marche électrode à 40 °C : 160 A à 35 %, 130 A à 60 %, 120 A à 100 %',
        'Amorçage HF ou Lift arc, spotArc® pour le pointage, pulsé en valeur moyenne ou automatique', 'Tension à vide 97 V ; correction du facteur de puissance (cos φ 0,99)',
        'Groupe électrogène conseillé : 6,8 kVA', 'Prise de torche 5 pôles (« 5P ») : torche Retox XQ à réglage du courant sur la poignée',
        'Refroidi par gaz, IP23, câble secteur 3,5 m', '454 × 165 × 321 mm'],
      inclus: ['Torche TIG 5 pôles', 'Câble de masse', 'Détendeur argon'],
      note: 'Bouteille d\'argon non fournie (disponible à la vente ou en location).',
      conso: [{ nom: 'Électrode tungstène Ø 2,4 mm (WL20)', prix: 4.5, unite: 'pièce' }, { nom: 'Baguette d\'apport inox 316L Ø 2 mm', prix: 32, unite: 'kg' },
        { nom: 'Baguette d\'apport acier ER70S Ø 2 mm', prix: 14, unite: 'kg' }, { nom: 'Buse céramique n° 6', prix: 3.5, unite: 'pièce' },
        { nom: 'Bouteille d\'argon 11 m³, location', prix: 3, unite: 'jour' }, { nom: 'Argon : gaz consommé', prix: 15, unite: 'm³' }] },
    { id: 'affuteuse', photo: 'photos/affuteuse.jpg', photoNote: 'fiche ESG Plus / ESG Plus²',
      galerie: [{ src: 'photos/affuteuse-tete.jpg', legende: 'Tête d\'affûtage : points de réglage répétables' }, { src: 'photos/affuteuse-coffret.jpg', legende: 'Livrée en coffret de transport' }],
      cat: 'soudage', picto: 'tig', nom: 'Affûteuse d\'électrodes tungstène Orbitalum ESG Plus, Ø 1 à 4 mm', marque: 'Orbitalum', ref: 'ESG Plus 1-4 mm, 15-18-22,5-30°, 220 V', parc: 1, valeur: 1200, jour: 20, poids: null,
      site: 'https://directindustry.com/prod/orbitalum-tools/product-31955-2171625.html',
      resume: 'Affûteuse portative pour électrodes TIG : pointe régulière et centrée, pour un arc stable et des soudures répétables, en manuel comme en orbital.',
      plage: ['Électrodes tungstène Ø 1 à 4 mm', 'Angles de pointe 15°, 18°, 22,5° et 30°'],
      caracs: ['Meule diamantée remplaçable, affûtage dans l\'axe de l\'électrode', 'Coupe, affûtage et méplat de l\'électrode', 'Machine à main, 220 V monophasé 50/60 Hz'],
      inclus: ['Tête d\'affûtage 15-18-22,5-30°', 'Coffret de transport'], conso: [] },
    { id: 'mma', cat: 'soudage', picto: 'mma', nom: 'Poste à souder MMA inverter', marque: 'GYS, Lincoln, ESAB', parc: 2, valeur: 900, jour: 25, poids: 8, modeleAConfirmer: true, site: 'https://www.gys.fr',
      resume: 'Électrodes enrobées, léger et robuste pour le chantier.',
      plage: ['Électrodes rutiles et basiques Ø 1,6 à 4 mm', 'Acier, inox (électrodes adaptées)', 'Alimentation 230 V, compatible groupe électrogène'],
      caracs: ['Courant jusqu\'à environ 160 A', 'Hot start, arc force, anti-collage', GENERIQUE], inclus: ['Pince porte-électrode', 'Câble de masse', 'Masque de soudeur'],
      conso: [{ nom: 'Électrodes rutiles Ø 2,5 mm', prix: 9, unite: 'kg' }, { nom: 'Électrodes rutiles Ø 3,2 mm', prix: 9, unite: 'kg' },
        { nom: 'Électrodes basiques Ø 3,2 mm', prix: 13, unite: 'kg' }, { nom: 'Électrodes inox 316L Ø 2,5 mm', prix: 45, unite: 'kg' }] },
    { id: 'mig', cat: 'soudage', picto: 'mig', nom: 'Poste à souder MIG / MAG', marque: 'GYS, Lincoln, ESAB', parc: 1, valeur: 3500, jour: 55, poids: 45, modeleAConfirmer: true, site: 'https://www.lincolnelectric.com',
      resume: 'Soudage semi-automatique sous gaz, pour la préfabrication et la serrurerie.',
      plage: ['Acier (MAG), inox et aluminium (MIG) selon fil et gaz', 'Fil Ø 0,6 à 1,2 mm', 'Épaisseurs de 0,8 à environ 10 mm'],
      caracs: ['Courant jusqu\'à environ 250 A', 'Dévidoir 4 galets', GENERIQUE], inclus: ['Torche MIG 3 m', 'Câble de masse', 'Détendeur'],
      note: 'Bobine de fil et bouteille de gaz non comprises.',
      conso: [{ nom: 'Fil acier SG2 Ø 1,0 mm, bobine 15 kg', prix: 55, unite: 'bobine' }, { nom: 'Fil inox 316LSi Ø 1,0 mm, bobine 5 kg', prix: 95, unite: 'bobine' },
        { nom: 'Tube contact Ø 1,0 mm', prix: 1.5, unite: 'pièce' }, { nom: 'Buse gaz', prix: 6, unite: 'pièce' },
        { nom: 'Bouteille argon / CO₂ 11 m³, location', prix: 3, unite: 'jour' }, { nom: 'Gaz consommé', prix: 15, unite: 'm³' }] },
    { id: 'motosoudeuse', cat: 'soudage', picto: 'groupe', nom: 'Motosoudeuse (groupe de soudage thermique)', marque: 'Lincoln, ESAB', parc: 1, valeur: 5000, jour: 80, poids: 150, porteEngin: true, modeleAConfirmer: true, site: 'https://www.lincolnelectric.com',
      resume: 'Soudage à l\'électrode et alimentation 230 V sur chantier sans électricité.',
      plage: ['Électrodes Ø 1,6 à 5 mm', 'Prise auxiliaire 230 V pour l\'outillage'],
      caracs: ['Moteur thermique (essence ou diesel selon modèle)', 'Courant de soudage jusqu\'à environ 200 A', GENERIQUE], inclus: ['Câbles de soudage et de masse', 'Plein fait au départ'],
      note: 'Carburant consommé refacturé au retour si le plein n\'est pas refait.',
      conso: [{ nom: 'Carburant (plein non refait)', prix: 2.4, unite: 'litre' }, { nom: 'Électrodes rutiles Ø 3,2 mm', prix: 9, unite: 'kg' }] },
    { id: 'positionneur', cat: 'soudage', picto: 'positionneur', nom: 'Positionneur de soudage (vireur)', marque: 'ESAB, Lincoln', parc: 1, valeur: 4500, jour: 70, poids: 120, modeleAConfirmer: true, site: 'https://www.esab.com',
      resume: 'Fait tourner la pièce pour souder à plat : brides, viroles, spools.',
      plage: ['Charge de l\'ordre de 300 kg selon modèle', 'Plateau inclinable de 0 à 90°'],
      caracs: ['Rotation à vitesse variable, pédale de commande', 'Mandrin 3 mors', GENERIQUE], inclus: ['Pédale', 'Mandrin'], conso: [] },
    { id: 'orbital', cat: 'soudage', picto: 'orbital', nom: 'Soudeuse orbitale TIG', marque: 'Axxair, Polysoude', parc: 1, valeur: 15000, jour: 150, poids: 40, modeleAConfirmer: true,
      site: 'https://www.directindustry.com/soc/axxair-8399.html',
      resume: 'Soudures inox répétables et traçables (agroalimentaire, pharmacie, gaz purs).',
      plage: ['Tubes inox de l\'ordre de Ø 6 à 76 mm selon tête', 'Soudage bout à bout sans métal d\'apport'],
      caracs: ['Générateur programmable, mémorisation des programmes', 'Purge gazeuse intérieure', GENERIQUE], inclus: ['Tête de soudage fermée', 'Mors de serrage', 'Kit de purge'],
      formation: 'Prise en main obligatoire de 2 h au retrait (comprise).',
      conso: [{ nom: 'Électrode tungstène pour tête orbitale', prix: 9, unite: 'pièce' }, { nom: 'Bouchons de purge (paire)', prix: 18, unite: 'paire' },
        { nom: 'Argon : gaz consommé', prix: 15, unite: 'm³' }] },

    /* --- Assemblage, filetage, cintrage --- */
    { id: 'polyfuseur', cat: 'assemblage', picto: 'polyfuseur', nom: 'Polyfuseur PP-R / PE', marque: 'Virax, REMS, Ritmo', parc: 2, valeur: 600, jour: 20, poids: 5, modeleAConfirmer: true, site: 'https://www.virax.com',
      resume: 'Soudure par emboîtement des tubes et raccords PP-R et PE.',
      plage: ['Tubes PP-R et PE de Ø 16 à 63 mm (douilles fournies)'],
      caracs: ['Fer chauffant thermostaté, environ 800 W', GENERIQUE], inclus: ['Douilles Ø 20 à 63', 'Support', 'Coffret'],
      conso: [{ nom: 'Coupe-tube plastique, location', prix: 3, unite: 'jour' }, { nom: 'Lingettes de nettoyage', prix: 9, unite: 'boîte' }] },
    { id: 'electrofusion', cat: 'assemblage', picto: 'electrofusion', nom: 'Machine de soudage PE par électrofusion', marque: 'GF Piping Systems, Ritmo', parc: 1, valeur: 3000, jour: 50, poids: 20, modeleAConfirmer: true, site: 'https://www.gfps.com',
      resume: 'Soudage des manchons et raccords électrosoudables PE (eau, gaz).',
      plage: ['Raccords électrosoudables PE, de l\'ordre de Ø 20 à 315 mm', 'Lecture code-barres des paramètres de soudage'],
      caracs: ['Traçabilité des soudures', GENERIQUE], inclus: ['Crayon lecteur de code-barres', 'Adaptateurs de bornes 4,0 / 4,7 mm'],
      conso: [{ nom: 'Racleur de tube PE (grattoir), location', prix: 5, unite: 'jour' }, { nom: 'Lingettes de dégraissage', prix: 12, unite: 'boîte' }] },
    { id: 'bout-a-bout', photo: 'photos/bout-a-bout.jpg', photoNote: 'version sur pieds', cat: 'assemblage', picto: 'bout-a-bout', nom: 'Machine de soudage PE / PP bout à bout Tecnodue Euro 160 manuelle, sur pieds', marque: 'Tecnodue', ref: 'Euro 160', parc: 1, valeur: 8000, jour: 90, poids: 60, porteEngin: false,
      site: 'https://www.tecnodue.eu/en/prodotto/euro-160/',
      resume: 'Soudage bout à bout par miroir chauffant des tubes et raccords PE et PP, de Ø 40 à 160 mm.',
      plage: ['Tubes et raccords PE et PP de Ø 40 à 160 mm', 'Soudage tube contre tube ou tube contre raccord, sans manchon', 'Alimentation 230 V mono, 1,6 kW'],
      caracs: ['Machine manuelle : rapprochement des tubes au levier', 'Miroir chauffant thermostaté et rabot de dressage des extrémités', 'Bâti métallique sur pieds avec bac de rangement',
        'Encombrement 80 × 53 × 87 cm', 'Poids total 60 kg'],
      inclus: ['Miroir chauffant', 'Rabot', 'Mâchoires de serrage avec réductions', 'Bâti sur pieds avec bac'],
      conso: [{ nom: 'Lingettes de nettoyage du miroir', prix: 12, unite: 'boîte' }] },
    { id: 'filiere', photo: 'photos/filiere.jpg', cat: 'assemblage', picto: 'filiere', nom: 'Filière électroportative Virax Phénix IV 230 V + 6 têtes', marque: 'Virax', ref: '137570', parc: 1, valeur: 1400, jour: 45, poids: 12,
      fiche: 'https://bati-avenue.com/media/akeneo_connector/media_files/F/R/FR___1375XX_PHENIX_IV_230V_87df.pdf', site: 'https://www.virax.com',
      resume: 'Filetage jusqu\'au 2" en continu, tête décalée pour fileter au ras des murs.',
      plage: ['Filetage BSPT Ø ¼" à 2"', 'Filetage NPT Ø ¼" à 2"', 'Têtes fournies : ½" – ¾" – 1" – 1¼" – 1½" – 2" (DN 15 à 50)', 'Têtes ¼" et ⅜" en option'],
      caracs: ['Moteur universel 1 010 W', 'Boîte de vitesse adaptative : retour 4 fois plus rapide', 'Cycle de filetage complet en 1 minute sur tube 2"', 'Tête d\'entraînement décalée pour les espaces restreints'],
      inclus: ['6 têtes ½" à 2"', 'Adaptateur pour têtes ¼" à 1¼"', 'Étau de blocage avec barre anti-couple'],
      conso: [{ nom: 'Huile de coupe minérale, bidon 1 L', prix: 14, unite: 'bidon' }, { nom: 'Huile de coupe, bidon 5 L', prix: 48, unite: 'bidon' },
        { nom: 'Pâte d\'étanchéité + filasse', prix: 9, unite: 'lot' }], usure: 'Peignes usés au-delà de l\'usure normale : facturés sur devis.' },
    { id: 'fileteuse-300', cat: 'assemblage', picto: 'filiere', nom: 'Fileteuse compacte RIDGID 300 Compact + outil de rainurage DN 150', marque: 'RIDGID', ref: '300 Compact', parc: 1, valeur: 4000, jour: 60, poids: 52,
      site: 'https://www.ridgid.eu/tn/fr/machine-a-fileter-300-compact',
      resume: 'Machine à fileter avec outil de rainurage : filetage du tube acier jusqu\'au 2" et rainurage jusqu\'au DN 150.',
      plage: ['Filetage des tubes ⅛" à 2" (DN 6 à 50)', 'Rainurage avec l\'outil monté sur la machine : jusqu\'au DN 150 (6", Ø 168,3)', 'Filetage des tiges et boulons Ø 6 à 50 mm', 'Alimentation 230 V mono'],
      caracs: ['Mandrin à percussion avec mâchoires basculantes remplaçables', 'Vitesse de rotation 36 tr/min', 'Lubrification autonome : carter d\'huile de 3 L, pompe à débit réglable',
        'Coupe-tube, alésoir et tête de filetage montés sur la machine', 'Environ 52 kg sans support'],
      inclus: ['Tête de filetage avec peignes ½" à 2"', 'Outil de rainurage à galets jusqu\'au DN 150', 'Coupe-tube et alésoir montés', 'Bac à copeaux et huile'],
      note: 'Machine posée sur un établi ou sur son support : pour un filetage au ras des murs, préférez la filière électroportative.',
      conso: [{ nom: 'Huile de coupe, bidon 5 L', prix: 48, unite: 'bidon' }, { nom: 'Pâte d\'étanchéité + filasse', prix: 9, unite: 'lot' }],
      usure: 'Peignes et molette usés au-delà de l\'usure normale : facturés sur devis.' },
    { id: 'cintreuse', photo: 'photos/cintreuse.jpg', cat: 'assemblage', picto: 'cintreuse', nom: 'Cintreuse hydraulique électrique Virax 2408, tube acier ⅜" à 2"', marque: 'Virax', ref: '240843', parc: 1, valeur: 4500, jour: 70, poids: 87,
      fiche: 'https://www.richardson.fr/files/richardson/technical_document/0e5/1235372_2408_cintreuse_hydra.pdf', site: 'https://www.virax.com',
      resume: 'Cintrage des tubes gaz série moyenne et forte, sur chantier ou en préfabrication.',
      plage: ['Tubes acier (gaz) NF A 49-115 / EN 10255, séries moyenne et forte', 'Formes ⅜" – ½" – ¾" – 1" – 1¼" – 1½" – 2" (17,2 à 60,3 mm)', 'Angle de cintrage 0 à 90°'],
      caracs: ['Vérin n° 2, 230 V, simple effet avec rappel par ressort', 'Flasques coulissants', 'À utiliser sur un plan horizontal'],
      inclus: ['Coffre bois avec les 7 formes et les accessoires'],
      conso: [{ nom: 'Limiteur de course (cintres identiques), location', ref: '240811', prix: 5, unite: 'jour' }, { nom: 'Huile de vérin Virax (complément de niveau)', prix: 18, unite: 'litre' }] },
    { id: 'rainureuse', cat: 'assemblage', picto: 'rainureuse', nom: 'Rainureuse à galets (raccords rainurés)', marque: 'Ridgid, REMS, Victaulic', parc: 1, valeur: 3500, jour: 50, poids: 75, modeleAConfirmer: true, site: 'https://www.ridgid.eu',
      resume: 'Rainurage des tubes pour raccords à emboîtement (sprinkler, eau glacée).',
      plage: ['Tubes acier de l\'ordre de 1" à 12" selon galets', 'Épaisseur standard'],
      caracs: ['Entraînement électrique', GENERIQUE], inclus: ['Galets 1"–1½" et 2"–12"', 'Support de tube', 'Jauge de profondeur'],
      conso: [{ nom: 'Lubrifiant pour joints de raccords rainurés', prix: 16, unite: 'pot' }] },

    /* --- Essais et contrôle --- */
    { id: 'pompe-epreuve', photo: 'photos/pompe-epreuve.jpg', cat: 'essais', picto: 'pompe-epreuve', nom: 'Pompe d\'épreuve électrique Virax 2620, 40 bar', marque: 'Virax', ref: '262070', parc: 2, valeur: 1300, jour: 30, poids: 18,
      fiche: 'https://medias.groupe-samse.fr/Fiche_technique/Fiche_technique_1127077.pdf', site: 'https://www.virax.com',
      resume: 'Essais d\'étanchéité des installations d\'eau : sanitaire, chauffage.',
      plage: ['Pression jusqu\'à 40 bar', 'Débit 6 L/min', 'Liquides : eau, eau glycolée (rinçage après usage)', 'Auto-aspirante jusqu\'à 1 m sans arrivée d\'eau'],
      caracs: ['Manomètre à glycérine, graduation 1 bar', 'Raccordement ½"', 'Structure et poignée en ABS, résistante aux chocs et à la corrosion'],
      inclus: ['Flexible de raccordement ½"'], note: 'Sans enregistrement : pour un PV avec courbe, louez aussi l\'enregistreur de pression.',
      conso: [{ nom: 'Raccord d\'adaptation ½" (¾", 1")', prix: 6, unite: 'pièce' }, { nom: 'Bouchons d\'épreuve ½" à 2" (jeu), location', prix: 4, unite: 'jour' }] },
    { id: 'enregistreur-pression', etalonnage: { certificat: false, unites: [] }, photo: 'photos/enregistreur-pression.jpg', photoNote: 'kit à 2 manomètres représenté', cat: 'essais', picto: 'enregistreur', nom: 'Manomètre numérique enregistreur Bluetooth RS PRO 0 à 60 bar', marque: 'RS PRO', ref: 'code RS 854-196', parc: 2, valeur: 1200, jour: 30, poids: 3,
      fiche: 'fiches/rs-pro-manometre-numerique-fr.pdf', site: 'https://fr.rs-online.com',
      resume: 'Manomètre numérique de précision pour l\'épreuve : courbe de pression enregistrée sur smartphone pour le PV.',
      plage: ['Pression de 0 à 60 bar', 'Résolution 10 mbar', 'Prises de pression Minimess® 1620 : branchement sous pression, sans fuite, jusqu\'à 630 bar'],
      caracs: ['Enregistrement de la courbe par Bluetooth sur smartphone ou tablette (application gratuite iOS / Android)', 'Écran rétroéclairé avec bargraphe, mémoire mini / maxi, orientable sur 330°',
        'Unités : bar, mbar, kPa, MPa, PSI, mH₂O, mmH₂O, mmHg…', 'Compact et robuste, IP67, coque caoutchouc', '2 piles AA 1,5 V', 'Raccord G ¼" (type manomètre), 75 × 140,5 × 40,5 mm'],
      inclus: ['Manomètre numérique 0…60 bar à raccord Minimess® 1620', '2 adaptateurs de prise de pression en ligne ⅜" et ½" BSP', '2 prises de pression Minimess® G ¼" et M10×1',
        'Adaptateur G ¼" femelle vers Minimess®', 'Flexible de mesure Minimess® 630 bar, 1,5 m', 'Adaptateurs ⅜" et ½" et joints', 'Valise de transport'],
      note: 'Pour un PV avec courbe : installez l\'application de l\'enregistreur sur votre téléphone avant le début de l\'épreuve.',
      conso: [{ nom: 'Édition du rapport d\'épreuve par l\'agence', prix: 25, unite: 'rapport' }, { nom: 'Piles AA (jeu de 2)', prix: 3, unite: 'jeu' }] },
    { id: 'camera', photo: 'photos/camera-trio.jpg', photoNote: 'catalogue caméras d\'inspection 2026', fiche: 'fiches/tubicam-trio-hd.pdf',
      galerie: [{ src: 'photos/camera-trio-vrd.jpg', legende: 'Caméra XL HD Ø 40 sur touret de 60 m, réseaux V.R.D.' }, { src: 'photos/camera-trio-tete.jpg', legende: 'Tête de caméra éclairée par LED' }, { src: 'photos/camera-trio-regie.jpg', legende: 'Régie vidéo wifi, écran 10 pouces' }, { src: 'photos/camera-trio-jonc.jpg', legende: 'Inspection d\'un regard' }],
      cat: 'essais', picto: 'camera', nom: 'Caméra d\'inspection de canalisations Tubicam® Trio HD, Ø 20 à 400 mm', marque: 'Tubicam (AGM-TEC)', ref: '120030', parc: 1, valeur: 8000, jour: 120, poids: null, porteEngin: false,
      site: 'https://www.toussaint-industry.com/wp-content/uploads/2026/03/Camera_inspection-catalogue-2026.pdf',
      resume: 'Pack de trois caméras haute définition sur une seule régie : de l\'inspection fine (éviers, Ø 20) aux réseaux domestiques et aux collecteurs V.R.D. (jusqu\'au Ø 400). Enregistrement vidéo, photo et commentaire audio.',
      plage: ['Canalisations Ø 20 à 400 mm, coudes à 90° dès Ø 30 mm', 'Caméra R14 (tête Ø 14) : jonc 20 m', 'Caméra R23 HD (tête Ø 23) : jonc 30 m', 'Caméra XL HD (tête Ø 40) : jonc 60 m, compteur métrique, sonde et fil d\'eau intégrés', 'Têtes étanches IP68, 2 bar (10 m de colonne d\'eau)'],
      caracs: ['Capteurs CMOS, 728 × 560 px (Ø 14) et 1 280 × 800 px (Ø 23 et Ø 40), angle de vue 60° à 90°', 'Régie vidéo wifi, écran 10 pouces 1 280 × 800 px, enregistrement sur USB et micro SD', 'Commentaire audio, télécommande et clavier Bluetooth', 'Batterie Li-Ion 6 600 mAh, environ 6 h d\'autonomie, de −20 à +60 °C'],
      inclus: ['3 caméras Ø 14, Ø 23 et Ø 40 mm', 'Joncs vidéo 20, 30 et 60 m', 'Régie écran 10 pouces avec enregistreur numérique', 'Télécommande DVR et clavier Bluetooth', '3 câbles de liaison', '10 centreurs (Ø 23 à Ø 210 mm)', 'Batterie Li-Ion 6 600 mAh', 'Chargeur secteur', 'Clé USB'],
      conso: [{ nom: 'Remise en état de la tête (choc, casse)', prix: 0, unite: 'sur devis' }] },
    { id: 'frigo', photo: 'photos/frigo.jpg', cat: 'essais', picto: 'frigo', nom: 'Appareil à congeler les tubes REMS Frigo 2 F-Zero + adaptateurs 2"', marque: 'REMS', ref: '131012 R220 + 131160 R', parc: 1, valeur: 2207, jour: 45, poids: 23,
      fiche: 'https://www.rems.de/dl/10_cat/fra-FRA/sections/REMS-Frigo-2-F-Zero-fra-FRA.pdf', site: 'https://www.rems.de',
      resume: 'Intervenir sans vidanger : bouchon de glace dans le tube en quelques minutes.',
      plage: ['Tubes acier, cuivre, plastique et multicouche Ø ⅛" à 2", Ø 10 à 60 mm', 'Têtes de congélation monoblocs Ø ¼" à 1" (15 à 35 mm) sans réduction', 'Adaptateurs fournis jusqu\'à 2" (54 – 60 mm)'],
      caracs: ['Circuit frigorifique fermé, fluide R-290', 'Unité de congélation 230 V, 430 W', 'Tube acier ¾" congelé en 9 min environ (eau à 18 °C)', 'Têtes de 50 mm de large, congélation sur un ou deux côtés', 'Flexibles de 2,5 m'],
      inclus: ['2 têtes de congélation Ø ¼" à 1¼" (15 à 42 mm)', 'Set d\'adaptateurs 1½" à 2" (54 – 60 mm)', '2 colliers de serrage', '2 thermomètres numériques LCD', 'Vaporisateur', 'Caisse métallique'],
      conso: [{ nom: 'Adaptateurs ⅛" (10, 12 mm), paquet de 2', ref: '131110 R', prix: 99.9, unite: 'paquet', fab: true },
        { nom: 'Sangle de serrage (remplacement)', ref: '131104 R', prix: 16.3, unite: 'pièce', fab: true },
        { nom: 'Thermomètre numérique LCD (remplacement)', ref: '131116 R', prix: 40.9, unite: 'pièce', fab: true }] },
    { id: 'desembouage', photo: 'photos/desembouage.jpg', cat: 'essais', picto: 'desembouage', nom: 'Centrale de désembouage haut débit Virax Virafal', marque: 'Virax', ref: '295050', parc: 1, valeur: 2000, jour: 40, poids: 26,
      fiche: 'fiches/virax-virafal-2950.pdf', site: 'https://www.virax.com/fr/2950-centrale-de-desembouage-haut-debit-virafal-r-et-virafal-r-connect.html',
      galerie: [
        { src: 'photos/desembouage.jpg', legende: 'Centrale Virafal sur son chariot, tuyaux ¾" fournis' },
        { src: 'photos/desembouage-chaufferie.jpg', legende: 'Raccordée en chaufferie sur un collecteur de plancher chauffant' },
        { src: 'photos/desembouage-injecteur.jpg', legende: 'Avec l\'injecteur d\'additif (version Connect représentée)' },
      ],
      resume: 'Désembouage haut débit par impulsions air / eau : radiateurs, planchers chauffants, conduites d\'eau potable.',
      plage: ['Radiateurs, planchers chauffants, chaudières et conduites d\'eau potable', 'Débit jusqu\'à 80 L/min, pression jusqu\'à 8 bar', 'Eau à 30 °C au plus : circuit refroidi avant l\'intervention', 'Raccordement par tuyaux ¾"'],
      caracs: ['Nettoyage mécanique : impulsions air / eau pour décoller les boues, puis flux continu air / eau pour les expulser',
        'Compresseur auto-lubrifié 1,5 kW, aspiration 200 L/min', 'Chariot à roulettes et ventouses de fixation',
        'Nettoyage chimique (désembouage, protection, désinfection) avec les additifs Virafal, l\'injecteur 295051 et le réducteur 295052',
        'Version standard, non connectée : pas de rapport d\'intervention EN 806 (réservé au Virafal Connect)'],
      inclus: ['2 tuyaux transparents ¾" de 1,50 m', 'Adaptateurs de raccordement'],
      note: 'Additifs rejetables à l\'égout selon le fabricant. Pour le nettoyage chimique, demandez l\'injecteur et le réducteur à la réservation.',
      conso: [
        { nom: 'Injecteur 295051 + réducteur 295052 pour additifs', ref: '295051 + 295052', prix: 0, unite: 'sur demande' },
        { nom: 'Désembouant Virafal pour radiateur, bidon 1 L', ref: '295055', prix: 0, unite: 'prix sur demande' },
        { nom: 'Désembouant Virafal pour plancher chauffant, bidon 1 L', ref: '295056', prix: 0, unite: 'prix sur demande' },
        { nom: 'Protecteur Virafal (radiateur, plancher chauffant), bidon 1 L', ref: '295057', prix: 0, unite: 'prix sur demande' },
        { nom: 'Désinfectant Virafal pour conduite d\'eau potable, bidon 1 L', ref: '295058', prix: 0, unite: 'prix sur demande' }] },

    /* --- Mesure et mise en service --- */
    { id: 'debitmetre', etalonnage: { certificat: true, unites: [] }, photo: 'photos/debitmetre.jpg', photoNote: 'gamme Portaflow PF330', fiche: 'fiches/gf-portaflow-pf330-v2-fr.pdf',
      galerie: [{ src: 'photos/debitmetre-sondes.jpg', legende: 'Sondes sur rail, fixées au tube par chaînes' }, { src: 'photos/debitmetre-gf.jpg', legende: 'Boîtier PF330 V2 : écran graphique rétroéclairé et clavier 16 touches' }, { src: 'photos/debitmetre-contenu.jpg', legende: 'Contenu de la valise' }, { src: 'photos/debitmetre-valise.jpg', legende: 'Livré complet en valise IP67' }],
      cat: 'mesure', picto: 'debitmetre', nom: 'Débitmètre à ultrasons portatif Portaflow PF330 V2 (non intrusif)', marque: 'GF Piping Systems (Micronics)', ref: 'PF330 V2 A+B (159300365)', parc: 1, valeur: 4500, jour: 90, poids: 7.5,
      site: 'https://www.instrumart.com/products/191319/gf-signet-portaflow-220330-portable-ultrasonic-flowmeterheatmeter',
      resume: 'Mesure de débit sans couper ni vidanger le tube : les sondes se fixent à l\'extérieur, sur rail et chaînes. Idéal pour vérifier un débit de pompe ou de circuit, contrôler un compteur ou rechercher une fuite.',
      plage: ['Vitesse 0,1 à 20 m/s, bidirectionnel', 'Sondes A : tubes de 13 à 114 mm de diamètre extérieur', 'Sondes B : tubes de 50 à 2 000 mm de diamètre extérieur', 'Acier, fonte, inox, cuivre, PVC, PE, PP, PVDF, ABS ; paroi 1 à 75 mm', 'Température de paroi −20 à +135 °C'],
      caracs: ['Précision ±0,5 à ±2 % au-delà de DN 75, ±3 % de DN 13 à DN 75 (débit > 0,2 m/s), ±6 % sous 0,2 m/s', 'Écran graphique rétroéclairé 240 × 64 pixels, clavier 16 touches, menus en français', 'Enregistreur 100 millions de points, cadence 5 s à 1 h, export par clé USB', 'Sortie 4-20 mA isolée et 3 sorties impulsions / alarme', 'Batterie NiMH jusqu\'à 14 h, charge 6,5 h, ou secteur 90-264 V', 'Boîtier IP54 de 264 × 168 × 50 mm, 1,1 kg ; valise complète 7,5 kg'],
      inclus: ['Sondes A (13 à 114 mm) et B (50 à 2 000 mm) avec câbles 2 m', 'Rail gradué, rails et 2 chaînes de 3,3 m', 'Câble de sorties', 'Bloc d\'alimentation', 'Mètre ruban et bloc d\'essai', 'Gel de couplage et seringue', 'Clé USB', 'Manuel et certificat d\'étalonnage', 'Valise étanche IP67'],
      conso: [{ nom: 'Gel de couplage Super Lube (85 g)', prix: 15, unite: 'tube' }] },
    { id: 'ta-scope', etalonnage: { certificat: false, unites: [] }, cat: 'mesure', picto: 'mesure', nom: 'Valise d\'équilibrage hydraulique IMI TA-Scope', marque: 'IMI Hydronic', parc: 1, valeur: 5000, jour: 90, poids: 4, site: 'https://www.imi-hydronic.com/product/ta-scope',
      resume: 'Mesure de débit, pression différentielle et température sur les vannes d\'équilibrage.',
      plage: ['Vannes d\'équilibrage IMI TA et autres marques (bibliothèque intégrée)', 'Mesure de pression différentielle, débit, température, puissance'],
      caracs: ['Capteur sans fil et terminal de lecture', 'Méthodes d\'équilibrage intégrées', 'Export des relevés pour le DOE'],
      inclus: ['Capteur de pression différentielle', 'Terminal', 'Aiguilles de mesure', 'Mallette'],
      note: 'Page produit du fabricant non consultable automatiquement : caractéristiques détaillées à vérifier sur la page IMI.',
      conso: [{ nom: 'Aiguilles de mesure (paire), remplacement', prix: 45, unite: 'paire' }] },
    { id: 'rcc', etalonnage: { certificat: false, unites: [] }, photo: 'photos/rcc.jpg', photoNote: 'catalogue Robinets d\'équilibrage, p. 19', fiche: 'fiches/tecofi-rcc.pdf', cat: 'mesure', picto: 'mesure', nom: 'Valise de mesure d\'équilibrage Tecofi RCC', marque: 'Tecofi', ref: 'RCC', parc: 1, valeur: 1500, jour: 40, poids: 3,
      site: 'https://www.tecofi.fr/wp-content/uploads/2016/04/Robinets-equilibrage.pdf',
      resume: 'Valise d\'équilibrage multimarque : elle mesure la pression différentielle aux prises des robinets d\'équilibrage Tecofi comme de nombreuses autres marques, et calcule directement le débit pour régler les circuits de chauffage et de climatisation.',
      plage: ['Robinets d\'équilibrage de plusieurs marques : Tecofi et de nombreux autres fabricants (liste des modèles à confirmer à la réservation)', 'Mesure de pression différentielle et calcul du débit selon le robinet choisi'],
      caracs: ['Courbes de robinets de plusieurs marques en mémoire : choix de la marque, du modèle, du diamètre et de la position de réglage', 'Mémoire interne : relevés de pression et de débit consultables à l\'écran', 'Clavier simple, pour un réglage rapide sur site'],
      inclus: ['Appareil de mesure électronique', 'Flexibles et raccords de prise de pression', 'Câble d\'alimentation', 'Notice en français et en anglais', 'Mallette'],
      note: 'Valise multimarque : indiquez la marque et le modèle de vos robinets à la réservation, nous confirmons leur compatibilité. Plage de pression et précision à confirmer auprès de Tecofi.',
      conso: [] },
    { id: 'valise-aeraulique', etalonnage: { certificat: true, unites: [] }, photo: 'photos/kimo-mp210.jpg', fiche: 'fiches/kimo-mp210.pdf',
      galerie: [{ src: 'photos/kimo-mp210-helice.jpg', legende: 'Sonde à hélice SMART-2014 (modèle représenté)' }, { src: 'photos/kimo-sh100-plan.jpg', legende: 'Plan de la sonde à hélice Ø 100 SH 100 : hélice Ø 106 mm, longueur 383 mm' }, { src: 'photos/kimo-mp210-pitot.jpg', legende: 'Tube de Pitot' }, { src: 'photos/kimo-mp210-module.jpg', legende: 'Module de pression interchangeable' }],
      cat: 'mesure', picto: 'mesure', nom: 'Valise de mise en service aéraulique Kimo MP 210 + sonde à hélice Ø 100 + Pitot', marque: 'Kimo (Sauermann)', ref: 'MP 210 + SH 100 + tube de Pitot', parc: 1, valeur: 3000, jour: 70, poids: 5,
      site: 'https://directindustry.com/prod/sauermann/product-11846-1252683.html',
      resume: 'Thermo-anémo-manomètre pour la mise en service et la réception de la ventilation : vitesse et débit d\'air dans les gaines et aux bouches, pression différentielle, température.',
      plage: ['Sonde à hélice Ø 100 : −5 à 35 m/s (±3 % de 0,3 à 3 m/s, ±1 % ±0,3 m/s au-delà), −20 à +80 °C', 'Tube de Pitot : 3 à 85 m/s (±0,5 % ±0,2 m/s au-delà de 5 m/s)', 'Débit calculé jusqu\'à 99 999 m³/h selon la section de gaine', 'Pression différentielle selon module : ±500 Pa, ±2 500 Pa ou ±10 000 Pa (±0,2 % de la lecture)', 'Avec les cônes Kimo : débit aux bouches de 10 à 400 m³/h'],
      caracs: ['Modules de pression interchangeables, entrée thermocouple K, J, N, T, S', 'Sondes SMART-2014 reconnues automatiquement, filaires ou radio', 'Jusqu\'à 6 mesures affichées, écran graphique rétroéclairé', 'Mémoire de 1 000 campagnes de 20 000 points, export micro-USB', 'Batterie lithium-ion, 59 h d\'autonomie avec module de pression ; appareil 485 g, IP54'],
      inclus: ['MP 210 avec module de pression', 'Sonde à hélice Ø 100 SH 100', 'Tube de Pitot', 'Tuyaux silicone de pression', 'Câble mini-DIN', 'Chargeur et câble USB', 'Certificat d\'étalonnage', 'Valise de transport'],
      note: 'Module de pression (P ±500 Pa, M ±2 500 Pa ou G ±10 000 Pa) et longueur du tube de Pitot à confirmer.',
      conso: [{ nom: 'Tuyau silicone de pression, 1 m', prix: 4, unite: 'mètre' }] },
    { id: 'cones', photo: 'photos/cones.jpg', cat: 'mesure', picto: 'cones', nom: 'Kit de cônes de débit Kimo Si-CONESKIT1 (Si-K25 + Si-K85)', marque: 'Kimo (Sauermann)', ref: '28113', parc: 1, valeur: 700, jour: 25, poids: 2.2, accessoireDe: 'valise-aeraulique',
      fiche: 'https://chevrierinstruments.com/wp-content/uploads/2024/07/FT_KIMO-Cones_Vane_FR_02-07-24_0.pdf', site: 'https://fr.rs-online.com/web/b/kimo',
      resume: 'Débit d\'air direct aux bouches, conforme au protocole ventilation RE2020.',
      plage: ['Débit 10 à 400 m³/h, en soufflage et en extraction', 'Cône circulaire Si-K25 : Ø intérieur 260 mm', 'Cône rectangulaire Si-K85 : 350 × 350 mm intérieur', 'Pour anémomètres à hélice Ø 100 mm Kimo classes 110, 210 et 310', 'Conforme protocole ventilation RE2020 sur tout profil de bouche'],
      caracs: ['Redresseur de flux en nid d\'abeille intégré', 'Monobloc en PC-ABS, sans pièce à assembler', 'Si-K25 : 282 × 282 × 268 mm, 750 g', 'Si-K85 : 372 × 372 × 327 mm, 1 400 g', 'Stockage −20 à 60 °C'],
      inclus: ['Cône circulaire Si-K25', 'Cône rectangulaire Si-K85', '2 sacs de transport', 'Guide rapide d\'utilisation'], conso: [] },
    { id: 'balometre', etalonnage: { certificat: true, unites: [] }, photo: 'photos/balometre.jpg', fiche: 'fiches/kimo-dbm-620.pdf',
      galerie: [{ src: 'photos/balometre-mesure.jpg', legende: 'Mesure sur une bouche au plafond' }, { src: 'photos/balometre-cadre.jpg', legende: 'Cadre pliable breveté, tiges en fibre de carbone' }, { src: 'photos/balometre-valise.jpg', legende: 'Rangé dans sa valise de transport' }, { src: 'photos/balometre-appli.jpg', legende: 'Lecture et rapports sur l\'application SmartKap' }],
      cat: 'mesure', picto: 'balometre', nom: 'Balomètre Kimo DBM 620, débit d\'air de 35 à 4 250 m³/h', marque: 'Kimo (Sauermann)', ref: 'DBM 620', parc: 1, valeur: 4500, jour: 80, poids: 2.9,
      site: 'https://www.usinenouvelle.com/expo/debitmetre-dbm-620-p297695402.html',
      resume: 'Débitmètre à hotte posé directement sur la bouche d\'aération : mesure le débit en soufflage comme en extraction, la pression, l\'humidité et la température, et calcule vitesse, débit et taux de renouvellement d\'air.',
      plage: ['Débit de 35 à 4 250 m³/h (±3 % de la mesure ±10 m³/h), sens détecté automatiquement', 'Vitesse de 0,2 à 10 m/s (±3 % ±0,04 m/s)', 'Hotte 610 × 610 mm avec redresseur de flux, pour tout type de bouche', 'Température −20 à +70 °C (±0,2 °C) ; humidité 0 à 100 % HR ; pression atmosphérique 700 à 1 100 hPa', 'Pression différentielle ±2 500 Pa (±0,2 % ±2 Pa)'],
      caracs: ['Affichage de 4 mesures simultanées sur smartphone ou tablette (application SmartKap, Bluetooth jusqu\'à 30 m)', 'Taux de renouvellement d\'air (ACR), moyennes automatiques ou point par point, fonction HOLD', 'Boîtier débrochable : micromanomètre autonome (Pitot, aile Débimo, coefficient de bouche)', 'Grille de mesure 24 points, compensation en température et pression atmosphérique', '4 piles AA, jusqu\'à 30 h d\'autonomie ; IP40', 'Rangé 475 × 455 × 255 mm, déplié 610 × 610 × 980 mm'],
      inclus: ['Base avec grille de mesure et sonde de température et d\'humidité', 'Boîtier de mesure débrochable sans fil', 'Hotte 610 × 610 mm avec redresseur de flux et cadre pliable', 'Tiges de fixation du cadre et articulations de rechange', '2 tubes silicone de 0,80 m', 'Support pour smartphone ou tablette', 'Certificat d\'étalonnage', 'Valise de transport'],
      note: 'Smartphone ou tablette non fourni : application SmartKap gratuite (Android 7.1, iOS 12.4 minimum). Autres hottes (720 × 720, 1 020 × 1 020, 720 × 1 320, 420 × 1 520 mm) sur demande.',
      conso: [{ nom: 'Piles alcalines AA (jeu de 4)', prix: 6, unite: 'jeu' }] },
    { id: 'analyseur', etalonnage: { certificat: true, unites: [] }, photo: 'photos/analyseur.jpg', fiche: 'fiches/testo-300.pdf',
      galerie: [
        { src: 'photos/analyseur-kit.jpg', legende: 'Kit Longlife : analyseur, sonde de fumées, filtres de rechange et mallette' },
        { src: 'photos/analyseur-chaufferie.jpg', legende: 'Mesure sur chaudière murale' },
        { src: 'photos/analyseur-appli.jpg', legende: 'Valeurs suivies à distance sur smartphone (App testo Smart, « second screen »)' },
      ],
      cat: 'mesure', picto: 'mesure', nom: 'Analyseur de combustion Testo 300 Longlife, avec imprimante', marque: 'Testo', ref: 'testo 300 Longlife, kit 1 avec imprimante (0564 3004 71)', parc: 1, valeur: 1800, jour: 50, poids: 0.8,
      site: 'https://www.testo.com/fr-FR/',
      resume: 'Réglage, entretien et contrôle des chaudières gaz et fioul : O₂, CO, CO₂, tirage, rendement. Ticket imprimé sur place ou rapport PDF envoyé par e-mail.',
      plage: ['O₂ 0 à 21 % vol (±0,2 % vol)', 'CO 0 à 4 000 ppm (±20 ppm jusqu\'à 400 ppm, ±5 % jusqu\'à 2 000 ppm)', 'CO₂ calculé, excès d\'air, pertes par les fumées et rendement (0 à 120 %)', 'Tirage −9,99 à +40 hPa (±0,02 hPa de 0,1 à 3 hPa), pression −100 à +200 hPa', 'Température de fumées jusqu\'à +500 °C avec la sonde fournie', 'CO ambiant 0 à 2 000 ppm par la sonde de fumées'],
      caracs: ['Homologué TÜV selon EN 50379 parties 1 à 3', 'Capteurs Longlife (jusqu\'à 6 ans) : O₂ et CO garantis 4 ans', 'Écran tactile 5" HD, menus de mesure guidés, signature du rapport sur l\'appareil', 'Imprimante Bluetooth/infrarouge pour le ticket de mesure', 'Export : App testo Smart gratuite (PDF par e-mail, « second screen »), QR code, logiciel PC EasyHeat', 'Connecteur Bluetooth pour 4 Smart Probes Testo en parallèle (pression gaz 510i, températures aller/retour 115i, air comburant 915i)', 'Batterie 10 h, mémoire 1 million de valeurs, IP40, 244 × 98 × 59 mm, 800 g'],
      inclus: ['Analyseur avec batterie et bloc d\'alimentation USB', 'Sonde de fumées compacte 180 mm, Ø 6 mm', '10 filtres de rechange', 'Imprimante avec papier', 'Logiciel PC testo EasyHeat', 'Connecteur Bluetooth pour Smart Probes', 'Mallette', 'Protocole d\'étalonnage'],
      note: 'Mémoire de l\'appareil effacée à chaque retour. Smart Probes, capteur NO et pompe à suie (fioul) non fournis : nous consulter.',
      conso: [{ nom: 'Filtres de sonde compacte (lot de 10)', prix: 12, unite: 'lot' }, { nom: 'Papier thermique imprimante (rouleau)', prix: 3, unite: 'rouleau' }] },
    { id: 'multigaz', etalonnage: { certificat: false, unites: [] }, photo: 'photos/multigaz.jpg',
      galerie: [
        { src: 'photos/multigaz-alarme.jpg', legende: 'En alarme : LED rouges en haut et en bas' },
        { src: 'photos/multigaz-usage.jpg', legende: 'Porté sur soi, au plus près des voies respiratoires' },
      ],
      cat: 'mesure', picto: 'mesure', nom: 'Détecteur 4 gaz portable MSA ALTAIR 4X (LIE, O₂, CO, H₂S)', marque: 'MSA', ref: 'ALTAIR 4X', parc: 1, valeur: 1250, jour: 25, poids: 0.22,
      site: 'https://www.sides.fr/?p=11016',
      resume: 'Détecteur 4 gaz porté sur soi : sécurise les interventions en chaufferie, en local technique, en vide sanitaire ou en espace confiné.',
      plage: ['4 gaz : gaz combustibles (LIE), oxygène (O₂), monoxyde de carbone (CO), hydrogène sulfuré (H₂S)'],
      caracs: ['Alarme sonore de plus de 95 dB, LED très lumineuses en haut et en bas, vibreur', 'Alarme homme mort (MotionAlert) après 30 s d\'immobilité', 'Alerte manuelle (InstantAlert) pour prévenir les autres d\'un danger', 'Boîtier caoutchouté étanche IP67, résiste à une chute de 6 m', 'Grandes touches utilisables avec des gants, écran à fort contraste', 'Batterie lithium-polymère : 24 h d\'autonomie, charge en moins de 4 h', 'Clip acier inox, 112 × 76 × 33 mm, 224 g'],
      inclus: ['Chargeur'],
      note: 'Rendu calibré et testé. Faites un test de fonctionnement (bump test) avant chaque utilisation.', conso: [] },
    { id: 'camera-thermique', etalonnage: { certificat: true, unites: [] }, photo: 'photos/camera-thermique.jpg', fiche: 'fiches/testo-872s-fr.pdf',
      galerie: [
        { src: 'photos/camera-thermique-scaleassist.jpg', legende: 'Façade sans puis avec testo ScaleAssist : échelle adaptée aux températures intérieure et extérieure' },
        { src: 'photos/camera-thermique-appli.jpg', legende: 'App testo Thermography : second écran, analyse et rapport sur smartphone' },
      ],
      cat: 'mesure', picto: 'camera-thermique', nom: 'Caméra thermique Testo 872s, 320 × 240 pixels', marque: 'Testo', ref: 'testo 872s (0560 8725)', parc: 1, valeur: 3300, jour: 70, poids: 0.51,
      site: 'https://www.testo.com/fr-FR/',
      resume: 'Recherche de fuites, de canalisations encastrées et de plancher chauffant, ponts thermiques, défauts d\'isolation, points chauds électriques. Rapport sur place avec l\'App ou sur PC.',
      plage: ['Températures −30 à +100 °C et 0 à +650 °C (commutation automatique)', 'Précision ±2 °C ou ±2 % de la mesure', 'Image infrarouge 320 × 240 pixels, 640 × 480 avec testo SuperResolution', 'Sensibilité thermique < 0,05 °C (50 mK)'],
      caracs: ['Objectif 42° × 30°, mise au point fixe dès 0,5 m, 9 Hz', 'Appareil photo 5 MP et pointeur laser visible sur l\'image thermique', 'Points chauds et froids, delta T, mesure sur zone, testo ScaleAssist pour le bâtiment', 'Mode humidité (risque de moisissure) avec le thermo-hygromètre testo 605i en option, mode solaire, mode électrique', 'Rapports : App testo Thermography (WLAN) ou logiciel PC testo IRSoft gratuit, export JPG, PNG, CSV, XLS', 'Écran 3,5", batterie 4 h remplaçable, IP54, 510 g'],
      inclus: ['Câble USB et bloc d\'alimentation', 'Batterie lithium-ion', '3 marqueurs testo ε (émissivité automatique)', 'Mallette', 'Protocole d\'étalonnage'],
      note: 'Mémoire de la caméra effacée à chaque retour : récupérez vos images avant de la rendre. Hygromètre testo 605i et pince testo 770-3 non fournis : nous consulter.', conso: [] },
    { id: 'enregistreurs-th', etalonnage: { certificat: true, unites: [] }, photo: 'photos/enregistreur-kh50.jpg', fiche: 'fiches/kimo-kistock-kt50-kh50.pdf',
      galerie: [{ src: 'photos/enregistreur-kh50-dos.jpg', legende: 'Dos : trappe à piles 2 × CR2032 et fixation magnétique' }],
      cat: 'mesure', picto: 'enregistreur', nom: 'Enregistreur température et humidité Kimo Kistock KH50', marque: 'Kimo (Sauermann)', ref: 'KH50 (24912)', parc: 2, valeur: 200, jour: 10, poids: 0.04,
      site: 'https://directindustry.com/prod/sauermann/product-11846-1717661.html',
      resume: 'Mini-enregistreur autonome à poser ou fixer dans la pièce : suivi du confort, d\'un local technique ou d\'un séchage sur plusieurs jours, courbes exportées après relevé.',
      plage: ['Température −20 à +70 °C (±0,4 °C de 0 à 50 °C)', 'Humidité 0 à 100 % HR (±2,5 % HR de 5 à 95 % HR, à 15-25 °C)', 'Résolution 0,1 °C et 0,1 % HR'],
      caracs: ['16 000 points en mémoire, cadence de 1 min à 24 h', 'Écran LCD 1 ligne, 2 seuils d\'alarme réglables, enregistrement en boucle possible', 'Lecture par micro-USB, logiciel Kilog Lite gratuit (export PDF)', 'Fixation magnétique, 2 piles CR2032 (365 jours à 15 min), boîtier IP20 (intérieur), 61 × 40 × 22 mm, 40 g'],
      inclus: ['Câble USB - micro-USB CK50', 'Certificat d\'étalonnage'],
      conso: [{ nom: 'Pack de 2 piles CR2032 (P2-50)', prix: 6, unite: 'pack' }] },

    /* --- Froid --- */
    { id: 'manifold', cat: 'froid', picto: 'manifold', nom: 'Manifold électronique + pompe à vide', marque: 'Testo, Fieldpiece, Refco', parc: 1, valeur: 1500, jour: 40, poids: 9, modeleAConfirmer: true, site: 'https://www.fieldpiece.com',
      resume: 'Mise en service, tirage au vide et charge des installations frigorifiques.',
      plage: ['Fluides HFC et HFO usuels (bibliothèque intégrée)', 'Pompe à vide bi-étagée'],
      caracs: ['Mesure haute et basse pression, surchauffe et sous-refroidissement', 'Vacuomètre', GENERIQUE], inclus: ['Flexibles ¼"', 'Pinces de température'],
      caces: ATT_FLUIDES,
      conso: [{ nom: 'Huile de pompe à vide, 1 L', prix: 18, unite: 'litre' }, { nom: 'Joints de flexibles (lot)', prix: 8, unite: 'lot' }] },
    { id: 'recuperation', cat: 'froid', picto: 'recuperation', nom: 'Station de récupération de fluide frigorigène', marque: 'Refco, Fieldpiece', parc: 1, valeur: 1500, jour: 40, poids: 13, modeleAConfirmer: true, site: 'https://www.refco.ch',
      resume: 'Récupération liquide et vapeur des fluides frigorigènes.',
      plage: ['Fluides HFC et HFO usuels (R32, R410A, R134a…)'],
      caracs: ['Compresseur sans huile', 'Arrêt automatique en fin de récupération', GENERIQUE], inclus: ['Flexibles ¼" avec vanne', 'Filtre déshydrateur'],
      caces: ATT_FLUIDES,
      conso: [{ nom: 'Filtre déshydrateur', prix: 12, unite: 'pièce' }, { nom: 'Bouteille de récupération 12 L, location', prix: 3, unite: 'jour' }] },
    { id: 'detecteur-fuite', cat: 'froid', picto: 'detecteur', nom: 'Détecteur de fuite de fluide frigorigène', marque: 'Inficon, Testo', parc: 1, valeur: 600, jour: 20, poids: 0.5, modeleAConfirmer: true, site: 'https://www.inficon.com',
      resume: 'Localisation des fuites HFC / HFO.',
      plage: ['Fluides HFC, HFO et mélanges', 'Sensibilité de l\'ordre de 3 g/an selon modèle'],
      caracs: ['Alarme sonore et visuelle', GENERIQUE], inclus: ['Batterie et chargeur', 'Mallette'],
      conso: [{ nom: 'Filtres de sonde (lot)', prix: 15, unite: 'lot' }] },

    /* --- Manutention et levage --- */
    { id: 'palan', cat: 'manutention', picto: 'palan', nom: 'Palan électrique 1 t', marque: 'Verlinde, Tractel', parc: 2, valeur: 1500, jour: 30, poids: 35, modeleAConfirmer: true, site: 'https://www.verlinde.com',
      resume: 'Levage de charges jusqu\'à 1 t sur poutre ou portique.', plage: ['Charge maximale d\'utilisation 1 000 kg', 'Hauteur de levée selon chaîne (de l\'ordre de 6 m)'],
      caracs: ['Alimentation 230 V ou 400 V selon modèle', 'Boîte à boutons', GENERIQUE], inclus: ['Crochet et chaîne', 'Boîte à boutons'], caces: VGP, conso: [] },
    { id: 'tire-fort', cat: 'manutention', picto: 'palan', nom: 'Tire-fort (appareil de levage et traction à câble)', marque: 'Tractel', parc: 2, valeur: 400, jour: 12, poids: 18, modeleAConfirmer: true, site: 'https://www.tractel.com',
      resume: 'Tirer, lever, haler, sans électricité.', plage: ['Charge de l\'ordre de 1 600 kg en levage', 'Câble de 20 m'],
      caracs: ['Manuel, mécanisme à mâchoires', GENERIQUE], inclus: ['Câble 20 m sur enrouleur', 'Manche télescopique'], caces: VGP, conso: [] },
    { id: 'portique', photo: 'photos/portique.jpg', photoNote: 'palan représenté non fourni',
      galerie: [{ src: 'photos/portique-schema.jpg', legende: 'Cotes : portée, portée utile, hauteur sous fer mini et maxi' }],
      cat: 'manutention', picto: 'portique', nom: 'Portique d\'atelier aluminium Huchez 1 000 kg, portée 4 m, hauteur sous fer jusqu\'à 4 m', marque: 'Huchez', ref: 'LJ25546N (Manutan A910361)', parc: 1, valeur: 5800, jour: 60, poids: null,
      site: 'https://www.manutan.fr/fr/maf/portique-atelier-alu-force-1000-a-2000kg-huchez',
      resume: 'Portique d\'atelier en aluminium, réglable en hauteur et démontable : lever une chaudière, un ballon ou une machine là où il n\'y a pas de point d\'ancrage.',
      plage: ['Charge maximale d\'utilisation 1 000 kg', 'Portée de la poutre 4 m', 'Hauteur sous fer réglable de 3 à 4 m'],
      caracs: ['Construction en aluminium, anti-corrosion, intérieur et extérieur', 'Réglable en hauteur et en largeur', '4 roulettes pivotantes en polyamide, dont 2 à blocage', 'Déplaçable en charge, par poussée uniquement, sur sol lisse', 'Démontable en 3 éléments', 'Fabriqué en France (Huchez)'],
      inclus: ['Chariot porte-palan'], caces: VGP,
      note: 'Palan non fourni : se loue avec le palan électrique 1 t.', conso: [] },
    { id: 'leve-gaine', cat: 'manutention', picto: 'leve-gaine', nom: 'Lève-gaines / lève-tubes', marque: 'Genie Superlift', parc: 2, valeur: 4500, jour: 60, poids: 110, modeleAConfirmer: true, site: 'https://www.genielift.com',
      resume: 'Pose de gaines, CTA et tuyauteries en hauteur.', plage: ['Hauteur de levée de l\'ordre de 5 à 7 m', 'Charge de l\'ordre de 250 à 300 kg'],
      caracs: ['Treuil à frein automatique', 'Fourches réglables', GENERIQUE], inclus: ['Fourches'], caces: VGP, conso: [] },
    { id: 'leve-charge', photo: 'photos/leve-charge.jpg', photoNote: 'crochet et berceau représentés, en option',
      galerie: [
        { src: 'photos/leve-charge-poutre.jpg', legende: 'Pose d\'une poutre bois en hauteur' },
        { src: 'photos/leve-charge-store.jpg', legende: 'Pose d\'un store en façade' },
      ],
      fiche: 'fiches/kemtech-ksf-bd1-fr.pdf',
      cat: 'manutention', picto: 'leve-gaine', nom: 'Lève-charge portable manuel multi-usage KSF BD 1, 180 kg', marque: 'KeM.Tech KSF', ref: 'KTBD1 (BD 1)', parc: 1, valeur: 1505, jour: 35, poids: 60,
      site: 'https://www.kemtech-ksf.com/english/portable-lifter-manual/180-kg-3-or-4-m/',
      resume: 'Lève-charge à treuil manuel, compact et transportable en utilitaire : monter et tenir en place un radiateur, un ballon, une gaine ou une unité intérieure.',
      plage: ['Charge maximale d\'utilisation 180 kg', 'Hauteur de levée 2,88 m avec la fourche, 3 m avec le plateau'],
      caracs: ['Mât en aluminium à rails anti-torsion, poulies acier', 'Treuil manuel à frein automatique et câble acier de levage', 'Pieds amovibles, roulettes pivotantes Ø 76 mm avec frein', '2 roues Ø 250 mm, empattement réglable jusqu\'à 1 060 mm', 'Blocage du mât pour le transport', 'Mise en place sans outil', 'Encombrement replié 1 169 × 778 × 471 mm', 'Poids 60 kg'],
      inclus: ['Fourche réglable'], caces: VGP, conso: [] },
    { id: 'rouleurs', photo: 'photos/rouleurs.jpg', photoNote: 'un patin représenté, loué par jeu de 4', cat: 'manutention', picto: 'rouleurs', nom: 'Patins rouleurs LEVAC 6135AS20, 2 roues, 2 t (jeu de 4)', marque: 'LEVAC', ref: '6135AS20', parc: 2, valeur: 367, jour: 20, poids: 32,
      site: 'https://www.shop-levac.com/rouleurs/950-patin-rouleur-2-roues.html',
      resume: 'Patins à roues fixes glissés sous une chaudière, un groupe ou une machine pour la déplacer en ligne droite sur sol plat.',
      plage: ['Charge maximale d\'utilisation 2 000 kg par patin', 'Jusqu\'à 8 t avec les 4 patins sous la charge, répartie'],
      caracs: ['2 roues fixes en nylon Ø 82 mm', 'Corps en acier, platine fixe recouverte de caoutchouc antidérapant', 'Poignées acier revêtement époxy', 'Dimensions 345 × 270 × 110 mm', 'Poids 8 kg par patin'],
      inclus: ['4 patins rouleurs 2 t'],
      note: 'Patins à roues fixes : déplacement en ligne droite. Soulever la charge au cric à griffe pour glisser les patins dessous.', conso: [] },
    { id: 'patin-timon', photo: 'photos/patin-timon.jpg', cat: 'manutention', picto: 'rouleurs', nom: 'Patin rouleur orientable à timon LEVAC 6135SS40, 4 roues, 4 t', marque: 'LEVAC', ref: '6135SS40', parc: 2, valeur: 182, jour: 15, poids: 16,
      site: 'https://www.shop-levac.com/rouleurs/954-patin-rouleur-avec-timon-orientable-4-roues.html',
      resume: 'Patin directeur : placé à l\'avant de la charge, son timon oriente et tire la machine posée sur les patins fixes.',
      plage: ['Charge maximale d\'utilisation 4 000 kg'],
      caracs: ['4 roues fixes en nylon Ø 82 mm', 'Plateau pivotant pour orienter la charge', 'Timon de direction et de traction', 'Dimensions 310 × 250 × 110 mm', 'Poids 16 kg'],
      inclus: ['Patin orientable', 'Timon'],
      note: 'Se combine avec les patins rouleurs fixes 2 t : le patin à timon à l\'avant, les patins fixes à l\'arrière.', conso: [] },
    { id: 'palonnier', cat: 'manutention', picto: 'palonnier', nom: 'Palonnier et pinces à tubes', marque: 'Tractel, divers', parc: 1, valeur: 1500, jour: 25, poids: 30, modeleAConfirmer: true, site: 'https://www.tractel.com',
      resume: 'Levage des tubes et charges longues en deux points.', plage: ['Charge maximale de l\'ordre de 1 t'],
      caracs: [GENERIQUE], inclus: ['Palonnier', 'Paire de pinces à tubes'], caces: VGP, conso: [] },
    { id: 'gerbeur', cat: 'manutention', picto: 'gerbeur', nom: 'Gerbeur électrique', marque: 'Jungheinrich', parc: 1, valeur: 6000, jour: 60, poids: 600, porteEngin: true, modeleAConfirmer: true, site: 'https://www.jungheinrich.fr',
      resume: 'Levage et stockage de palettes en hauteur.', plage: ['Capacité de l\'ordre de 1 000 kg', 'Hauteur de levée de l\'ordre de 3 m'],
      caracs: ['Batterie et chargeur embarqué', GENERIQUE], inclus: ['Chargeur'], caces: 'CACES R485 (ou autorisation de conduite) demandé.', conso: [] },
    { id: 'monte-materiaux', cat: 'manutention', picto: 'monte-materiaux', nom: 'Monte-matériaux', marque: 'GEDA', parc: 1, valeur: 4000, jour: 55, poids: 200, modeleAConfirmer: true, site: 'https://www.geda.de',
      resume: 'Monter tubes, radiateurs et matériaux en étage par l\'extérieur.', plage: ['Charge de l\'ordre de 200 kg', 'Hauteur selon nombre d\'éléments de mât'],
      caracs: ['Treuil électrique 230 V', GENERIQUE], inclus: ['Éléments de mât', 'Plateau'], caces: VGP, conso: [] },
    { id: 'monte-escalier', photo: 'photos/monte-escalier.jpg',
      galerie: [
        { src: 'photos/monte-escalier-points.jpg', legende: 'Points clés du CT310' },
        { src: 'photos/monte-escalier-plateforme.jpg', legende: 'Plateforme inclinable, mise à niveau automatique' },
        { src: 'photos/monte-escalier-chenille.jpg', legende: 'Chenille en caoutchouc antidérapante' },
        { src: 'photos/monte-escalier-commande.jpg', legende: 'Boîtier de commande' },
      ],
      cat: 'manutention', picto: 'monte-escalier', nom: 'Monte-escalier électrique à chenilles Compartec CT310, 300 kg', marque: 'Compartec', ref: 'CT310 (DA15931)', parc: 1, valeur: 4785, jour: 80, poids: 92,
      site: 'https://www.companyshop.fr/ct310-monte-escalier',
      resume: 'Monter ou descendre une chaudière, un ballon ou une CTA par l\'escalier, sans la porter : les chenilles prennent appui sur le nez des marches, la plateforme garde la charge à l\'horizontale.',
      plage: ['Charge maximale 300 kg', 'Marches jusqu\'à 210 mm, même irrégulières', 'Plateforme de chargement 560 × 630 mm'],
      caracs: ['2 chenilles en caoutchouc antidérapantes, moteur électrique', 'Plateforme inclinable à mise à niveau automatique, réglage fin par bouton', 'Levier de commande orientable sur 360°', 'Batterie lithium-ion : jusqu\'à 1 500 marches par charge, chargeur externe', '4 roulettes pour rouler sur sol plat', 'Structure aluminium, 1 020 × 600 × 1 170 mm', 'Poids à vide 92 kg'],
      inclus: ['Batterie', 'Chargeur', '2 sangles de fixation de la charge'],
      note: 'Plateforme à l\'horizontale : convient aux appareils à circuit frigorifique.', conso: [] },
    { id: 'grue-atelier', photo: 'photos/grue-atelier.jpg',
      galerie: [{ src: 'photos/grue-atelier-schema.jpg', legende: 'Flèche télescopique réglable sur 4 positions, cotes H1, H2, L, P et A' }],
      fiche: 'fiches/levac-grue-atelier-pliante-6028.pdf',
      cat: 'manutention', picto: 'grue', nom: 'Grue d\'atelier pliante LEVAC 6028C, 2 t', marque: 'LEVAC', ref: '6028C', parc: 1, valeur: 564, jour: 20, poids: 80,
      site: 'https://www.shop-levac.com/grues/1267-grue-datelier-pliante.html',
      resume: 'Lever une pompe, un moteur, un échangeur ou une petite chaudière en atelier ou en chaufferie, puis la déplacer sur sol plat.',
      plage: ['2 000 kg flèche rentrée (position 1)', '1 500 kg en position 2, 1 000 kg en position 3, 500 kg en position 4', 'Hauteur sous crochet de 1 125 mm (flèche basse) à 2 155 mm (flèche haute)'],
      caracs: ['Levage rapide par pompe hydraulique double effet, piston chromé', 'Flèche télescopique inclinable, de 835 à 1 375 mm (pas de 180 mm)', 'Crochet acier à linguet de sécurité, 6 maillons de chaîne', '6 roulettes pivotantes', 'Repliable pour le transport et le rangement', 'Encombrement : longueur 1 477 mm, largeur 995 mm, hauteur 1 425 mm', 'Poids 80 kg'],
      inclus: ['Levier de pompage', 'Crochet et chaîne'], caces: VGP, conso: [] },
    { id: 'grue-750', photo: 'photos/grue-750.jpg', photoNote: 'gamme SCH, charge non fournie',
      cat: 'manutention', picto: 'grue', nom: 'Grue d\'atelier pliable à porte-à-faux SCH075, 750 kg, levée 2 750 mm', marque: 'Transpalette Direct', ref: 'SCH075', parc: 1, valeur: 2424, jour: 45, poids: 520, porteEngin: true,
      site: 'https://www.transpalette-direct.ch/mini-grue-porte-a-faux-750kg.htm',
      resume: 'Grue à porte-à-faux sur mât fixe, sans pieds avant : elle s\'approche au plus près de la charge (chaudière, groupe, moteur) sans être gênée par le châssis.',
      plage: ['Charge maximale 750 kg, réduite flèche sortie', 'Hauteur de levée de 750 à 2 750 mm', 'Flèche télescopique jusqu\'à 2 100 mm, 5 positions'],
      caracs: ['Porte-à-faux sur mât fixe, châssis lesté à l\'arrière', 'Pompe hydraulique double action à levier, descente à vitesse réglable par manivelle', 'Limiteur de charge contre la surcharge, soupape de sécurité en cas de rupture de flexible', 'Timon et roue directrice pivotante à frein', 'Pliable : passe les portes, allées étroites et ascenseurs', 'Fourreaux de fourches pour la déplacer au chariot élévateur', 'Acier, 2 170 × 910 × 1 630 mm (1 800 × 910 × 1 400 mm hors tout)', 'Poids 520 kg'],
      inclus: [], caces: VGP, note: 'Utilisation sans CACES. Engin lourd (520 kg) : livraison en camion.', conso: [] },
    { id: 'roller', photo: 'photos/roller.jpg',
      galerie: [
        { src: 'photos/roller-dessus.jpg', legende: 'Vue de dessus : giration Ø 1 325 mm' },
        { src: 'photos/roller-face.jpg', legende: 'Vue de face : 1 215 mm, hauteur 180 mm' },
      ],
      fiche: 'fiches/jung-jla-e-15-30-g-fr.pdf',
      cat: 'manutention', picto: 'rouleurs', nom: 'Chariot de transport électrique JUNG JLA-e 15/30 G, 15 t', marque: 'JUNG', ref: 'JLA-e 15/30 G facelift (22 015 200-G)', parc: 1, valeur: 15000, jour: 150, poids: 245, porteEngin: true,
      site: 'https://www.jung-hebetechnik.de/shop/en/electric-powered-transport-trolley-JLA-e-15-30-G/22-015-100-G',
      resume: 'Patin rouleur motorisé et radiocommandé : déplace une machine, un groupe ou une chaudière lourde sans véhicule tracteur, à l\'avant de la charge posée sur des patins fixes.',
      plage: ['Charge portée 15 t', 'Capacité de traction 30 t (charge totale avec patins fixes)', 'Hauteur 180 mm, encombrement 835 × 1 215 mm'],
      caracs: ['Moteur à entraînement direct, vitesse réglable en continu jusqu\'à 6,5 m/min', 'Ne roule pas seul, même hors tension', 'Radiocommande 2,4 GHz, à une ou deux mains, avec prise pour liaison filaire', 'Batterie LiFePO4 interchangeable : autonomie 4 à 5 h, charge 3 à 4 h', 'Plateau pivotant sur 360°, appui Ø 215 mm', '16 galets Ø 140 × 59 mm', 'Poids 198 kg sans batterie, batterie en caisse 45 kg, chargeur 2 kg'],
      inclus: ['Batterie et chargeur', 'Radiocommande', 'Sangle avec support'],
      note: 'Se pose à l\'avant de la charge, l\'arrière reposant sur des patins fixes (non fournis avec le chariot). Sol plat et propre.', conso: [] },
    { id: 'cric', photo: 'photos/cric.jpg', cat: 'manutention', picto: 'cric', nom: 'Cric hydraulique à griffe Tractel Hydrofor H5, 5 t', marque: 'Tractel', ref: '243269 (SELM 154-243269)', parc: 2, valeur: 977, jour: 25, poids: 20,
      site: 'https://www.tractel.com/fr/product/crics-hydrofor/6065',
      resume: 'Cric à griffe : soulève une machine au ras du sol, par la griffe ou par la tête, pour glisser des rouleurs ou des cales.',
      plage: ['Charge maximale d\'utilisation 5 t', 'Charge posée sur la griffe (au ras du sol) ou sur la tête'],
      caracs: ['Vérin hydraulique à pompe manuelle', 'Limiteur de pression contre la surcharge', 'Bouton de descente pour une descente contrôlée', 'Poids 20 kg'],
      inclus: ['Levier de pompage'], conso: [] },

    /* --- Chaufferies mobiles --- */
    ...[[50, 1, 8000, 90, 900], [150, 1, 18000, 160, 1600], [300, 1, 30000, 250, 2500], [600, 1, 50000, 400, 5000], [1000, 1, 75000, 550, 7500]].map(([kw, parc, valeur, jour, poids]) => ({
      id: `chaufferie-${kw}`, cat: 'chaufferie', picto: 'chaufferie', nom: `Chaufferie mobile ${kw.toLocaleString('fr-FR')} kW${kw >= 600 ? ' (conteneur)' : ''}`, marque: 'Hotmobil, constructeurs français',
      parc, valeur, jour, poids, porteEngin: true, livraisonObligatoire: true, modeleAConfirmer: true, site: 'https://www.hotmobil.de',
      resume: `Chauffage et eau chaude de secours ou de chantier, ${kw.toLocaleString('fr-FR')} kW.`,
      plage: [`Puissance ${kw.toLocaleString('fr-FR')} kW`, 'Raccordement sur le réseau de chauffage existant (flexibles fournis)', 'Combustible fioul (gaz selon modèle)'],
      caracs: ['Brûleur, pompe de circulation et régulation intégrés', 'Alimentation électrique 230 V / 400 V selon puissance', 'Cuve de fioul intégrée ou séparée selon modèle', GENERIQUE],
      inclus: ['Flexibles de raccordement', 'Mise en service par l\'agence'],
      note: 'Livraison, raccordement et mise en service par nos techniciens : étude préalable du site (accès, stockage du fioul, évacuation des fumées).',
      conso: [{ nom: 'Fioul domestique livré', prix: 1.25, unite: 'litre' }, { nom: 'Raccordement et mise en service', prix: kw >= 600 ? 1200 : 450, unite: 'forfait' },
        { nom: 'Déplacement de dépannage', prix: 180, unite: 'intervention' }] })),
  ];
  const normaliser = m => ({
    ...m,
    weekend: m.weekend || Math.round(m.jour * 1.5),
    semaine: m.semaine || m.jour * 4,
    caution: m.caution || Math.max(100, Math.round(m.valeur * 0.3 / 50) * 50),
    caracs: m.caracs || [], inclus: m.inclus || [], plage: m.plage || [], conso: m.conso || [],
  });
  // MATERIELS : matériels proposés à la location ; RETIRES : retirés par l'agence (anciennes réservations, liens existants)
  const MATERIELS = BRUTS.map(normaliser);
  const RETIRES = [];

  // Livraison et reprise sur chantier (aller + retour)
  const LIVRAISONS = [
    { id: 'agence', nom: 'Retrait et retour à l\'agence (Davézieux)', prix: 0 },
    { id: 'z1', nom: 'Livraison zone 1 (moins de 20 km)', prix: 45 },
    { id: 'z2', nom: 'Livraison zone 2 (20 à 50 km)', prix: 85 },
    { id: 'z3', nom: 'Livraison zone 3 (50 à 100 km)', prix: 140 },
  ];
  const PORTE_ENGIN = 90; // supplément camion porte-engin (nacelle), par réservation livrée

  const STATUTS = {
    demande: 'Demande reçue', confirmee: 'Confirmée', sortie: 'En location', retournee: 'Retournée', annulee: 'Annulée',
  };
  const STATUTS_BLOQUANTS = ['demande', 'confirmee', 'sortie'];

  /* ---------- Dates (chaînes AAAA-MM-JJ, calculées en UTC pour éviter les décalages d'heure d'été) ---------- */
  const enDate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return null; const d = new Date(`${s}T00:00:00Z`); return isNaN(d) || d.toISOString().slice(0, 10) !== s ? null : d; };
  const versIso = d => d.toISOString().slice(0, 10);
  const ajouterJours = (s, n) => { const d = enDate(s); d.setUTCDate(d.getUTCDate() + n); return versIso(d); };
  const ecart = (a, b) => Math.round((enDate(b) - enDate(a)) / 86400000);
  const jourSemaine = s => enDate(s).getUTCDay(); // 0 = dimanche
  function aujourdhui() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function* jours(debut, fin) { for (let s = debut; s <= fin; s = ajouterJours(s, 1)) yield s; }

  const materiel = id => MATERIELS.find(m => m.id === id) || RETIRES.find(m => m.id === id);

  /* ---------- Parc géré dans l'administration ----------
     p.materiels : [{ id, ajout, champs }] (fiche modifiée ou ajoutée, champs.retire = retirée de la location) ;
     p.unites : { idMateriel: [{ serie, validite }] } (certificats d'étalonnage déposés) ;
     p.docs : { idMateriel: { fiche, notice } } (fiche technique et notice déposées, publiques).
     Les tableaux MATERIELS et RETIRES sont modifiés sur place : les autres modules gardent leurs références. */
  const TYPES_DOC = {
    etalonnage: { nom: 'Certificat d\'étalonnage', court: 'Étalonnage', prive: true, validite: true },
    vgp: { nom: 'Rapport de vérification générale périodique (VGP)', court: 'VGP', prive: true, validite: true },
    controle: { nom: 'Rapport de contrôle ou d\'entretien', court: 'Contrôle', prive: true, validite: false },
    fiche: { nom: 'Fiche technique du fabricant', court: 'Fiche technique', prive: false, validite: false },
    notice: { nom: 'Notice d\'utilisation', court: 'Notice', prive: false, validite: false },
    autre: { nom: 'Autre document interne', court: 'Autre', prive: true, validite: false },
  };
  function appliquerParc(p) {
    p = p || {};
    const liste = BRUTS.map(m => JSON.parse(JSON.stringify(m)));
    for (const x of p.materiels || []) {
      const i = liste.findIndex(m => m.id === x.id);
      if (i >= 0) liste[i] = { ...liste[i], ...x.champs, id: x.id, modifie: true };
      else if (x.ajout) liste.push({ ...x.champs, id: x.id, ajout: true });
    }
    for (const m of liste) {
      const u = p.unites && p.unites[m.id];
      if (u && u.length) m.etalonnage = { certificat: m.etalonnage ? m.etalonnage.certificat !== false : true, unites: u };
      const d = p.docs && p.docs[m.id];
      if (d && d.fiche) m.fiche = d.fiche;
      if (d && d.notice) m.notice = d.notice;
    }
    MATERIELS.length = 0; RETIRES.length = 0;
    liste.map(normaliser).forEach(m => (m.retire ? RETIRES : MATERIELS).push(m));
    return MATERIELS.length;
  }

  /* ---------- Étalonnage des appareils de mesure ----------
     Dans chaque matériel concerné : etalonnage: { certificat: true si un certificat est remis avec l'appareil,
     unites: [{ serie: 'n° de série', validite: 'AAAA-MM-JJ' (fin de validité de l'étalonnage) }] }. */
  const dateFr = s => (enDate(s) ? s.split('-').reverse().join('/') : '');
  function etalonnage(m, jour = aujourdhui()) {
    if (!m || !m.etalonnage) return null;
    const unites = (m.etalonnage.unites || []).map(u => {
      const etat = !u.validite ? 'inconnue' : u.validite < jour ? 'expiree' : ecart(jour, u.validite) <= 30 ? 'bientot' : 'valide';
      return { serie: u.serie || '', validite: u.validite || '', etat };
    });
    return { certificat: !!m.etalonnage.certificat, unites };
  }
  function etalonnageLignes(m, jour = aujourdhui()) {
    const e = etalonnage(m, jour);
    if (!e) return [];
    const lignes = [e.certificat
      ? 'Certificat d\'étalonnage remis avec l\'appareil : copie fournie sur demande pour joindre à votre rapport.'
      : 'Certificat d\'étalonnage : précisez votre besoin à la réservation, nous vous indiquons le document disponible.'];
    const connues = e.unites.filter(u => u.etat !== 'inconnue');
    if (!connues.length) lignes.push('Numéro de série et date de fin de validité de l\'étalonnage indiqués sur le bon de location.');
    for (const u of connues) {
      const qui = u.serie ? `N° de série ${u.serie}` : 'Appareil';
      lignes.push(u.etat === 'expiree' ? `${qui} : en cours de réétalonnage` : `${qui} : étalonnage valide jusqu'au ${dateFr(u.validite)}`);
    }
    return lignes;
  }
  const categorie = id => CATEGORIES.find(c => c.id === id);
  const arrondi = n => Math.round(n * 100) / 100;

  // Forfait week-end : retrait le vendredi après 16 h ou le samedi, retour le dimanche soir ou le lundi avant 9 h
  function estWeekend(debut, fin) {
    const j = ecart(debut, fin) + 1, a = jourSemaine(debut), b = jourSemaine(fin);
    return j <= 4 && (a === 5 || a === 6) && (b === 0 || b === 1);
  }

  const remiseLongue = j => REMISES_LONGUES.filter(p => j >= p.jours).pop() || null;
  // « −10 % dès 4 semaines, −15 % dès 3 mois, −20 % dès 6 mois »
  const texteRemises = () => REMISES_LONGUES.map(p => `−${Math.round(p.taux * 100)} % dès ${p.nom}`).join(', ');

  // Prix de location d'une unité : semaines complètes au tarif semaine, jours restants au tarif jour plafonnés à une semaine
  function prixUnitaire(m, debut, fin) {
    const j = ecart(debut, fin) + 1;
    if (estWeekend(debut, fin)) return { jours: j, montant: m.weekend, formule: 'Forfait week-end' };
    const semaines = Math.floor(j / 7), reste = j % 7;
    let montant = semaines * m.semaine + Math.min(reste * m.jour, m.semaine);
    const parts = [];
    if (semaines) parts.push(`${semaines} sem. × ${m.semaine} €`);
    if (reste) parts.push(reste * m.jour > m.semaine ? `${reste} j plafonnés à 1 sem.` : `${reste} j × ${m.jour} €`);
    let formule = parts.join(' + ');
    const palier = remiseLongue(j);
    if (palier) { montant *= 1 - palier.taux; formule += ` − ${Math.round(palier.taux * 100)} % longue durée`; }
    return { jours: j, montant: arrondi(montant), formule };
  }

  function controlerPeriode(debut, fin, { aujourdhuiIso = aujourdhui(), admin = false } = {}) {
    if (!enDate(debut) || !enDate(fin)) throw new Error('Dates de location invalides');
    if (fin < debut) throw new Error('La date de retour précède la date de retrait');
    if (!admin && ecart(aujourdhuiIso, debut) < DELAI_MIN_JOURS) throw new Error('Retrait possible au plus tôt demain');
    if (ecart(debut, fin) + 1 > DUREE_MAX) throw new Error(`Au-delà de ${DUREE_MAX} jours, demandez-nous un devis`);
    if (!admin && jourSemaine(debut) === 0) throw new Error('L\'agence est fermée le dimanche : choisissez un autre jour de retrait');
  }

  // Occupation de chaque jour par les réservations actives et les immobilisations (entretien, réparation)
  // reservations : [{ statut, lignes: [{ materiel, qte, debut, fin }] }] ; blocages : [{ materiel, qte, debut, fin }]
  function occupation(id, debut, fin, reservations = [], blocages = [], ignorer = null) {
    const occ = {};
    for (const s of jours(debut, fin)) occ[s] = 0;
    const compter = (l) => {
      if (l.materiel !== id || l.fin < debut || l.debut > fin) return;
      for (const s of jours(l.debut > debut ? l.debut : debut, l.fin < fin ? l.fin : fin)) occ[s] += +l.qte || 0;
    };
    reservations.filter(r => STATUTS_BLOQUANTS.includes(r.statut) && r.numero !== ignorer).forEach(r => (r.lignes || []).forEach(compter));
    blocages.forEach(compter);
    return occ;
  }
  function disponibles(id, debut, fin, reservations, blocages, ignorer) {
    const m = materiel(id); if (!m) return 0;
    const occ = occupation(id, debut, fin, reservations, blocages, ignorer);
    return Math.max(0, m.parc - Math.max(0, ...Object.values(occ)));
  }
  // Calendrier : unités libres jour par jour
  function calendrier(id, debut, fin, reservations, blocages) {
    const m = materiel(id), occ = occupation(id, debut, fin, reservations, blocages);
    return Object.fromEntries(Object.entries(occ).map(([s, n]) => [s, Math.max(0, m.parc - n)]));
  }

  // Total d'une réservation. lignes : [{ materiel, qte, debut, fin }] ; options : { livraison, assurance, remisePro }
  // remisePro : taux du compte professionnel (0 à REMISE_PRO_MAX), appliqué au montant de la location avant garantie
  function totaliser(lignes, options = {}, ctx = {}) {
    if (!Array.isArray(lignes) || !lignes.length) throw new Error('Aucun matériel sélectionné');
    if (lignes.length > 30) throw new Error('30 lignes au plus par réservation');
    const out = lignes.map(l => {
      const m = materiel(l.materiel);
      if (!m) throw new Error('Matériel inconnu');
      if (m.retire) throw new Error(`${m.nom} : n'est plus proposé à la location`);
      const qte = Math.floor(+l.qte);
      if (!(qte >= 1 && qte <= m.parc)) throw new Error(`${m.nom} : quantité entre 1 et ${m.parc}`);
      controlerPeriode(l.debut, l.fin, ctx);
      const p = prixUnitaire(m, l.debut, l.fin);
      return { materiel: m.id, nom: m.nom, qte, debut: l.debut, fin: l.fin, jours: p.jours, formule: p.formule,
        unitaire: p.montant, montant: arrondi(p.montant * qte), caution: m.caution * qte };
    });
    // Accessoire monté sur une autre machine (module de chanfrein sur le cercle de la coupe orbitale) : loué avec elle, dans sa période
    for (const l of out) {
      const m = materiel(l.materiel);
      if (m.seulementAvec && !out.some(o => m.seulementAvec.includes(o.materiel) && o.debut <= l.debut && o.fin >= l.fin)) {
        throw new Error(`${m.nom} : se loue avec ${m.seulementAvec.map(id => materiel(id).nom.split(',')[0]).join(' ou ')}, aux mêmes dates`);
      }
    }
    const brut = arrondi(out.reduce((s, l) => s + l.montant, 0));
    const taux = Math.min(REMISE_PRO_MAX, Math.max(0, +options.remisePro || 0));
    const remisePro = taux ? { taux, montant: arrondi(brut * taux) } : null;
    const location = arrondi(brut - (remisePro ? remisePro.montant : 0));
    const liv = LIVRAISONS.find(z => z.id === options.livraison) || LIVRAISONS[0];
    const obligatoire = out.map(l => materiel(l.materiel)).find(m => m.livraisonObligatoire);
    if (obligatoire && liv.id === 'agence') throw new Error(`${obligatoire.nom} : livraison et mise en service par l'agence obligatoires, choisissez une zone de livraison`);
    const porteEngin = liv.id !== 'agence' && out.some(l => materiel(l.materiel).porteEngin) ? PORTE_ENGIN : 0;
    const assurance = options.assurance ? arrondi(location * ASSURANCE) : 0;
    const ht = arrondi(location + liv.prix + porteEngin + assurance);
    const tva = arrondi(ht * TVA);
    return { lignes: out, location, ...(remisePro ? { brut, remisePro } : {}), livraison: { id: liv.id, nom: liv.nom, prix: liv.prix }, porteEngin, assurance: !!options.assurance,
      montantAssurance: assurance, ht, tva, ttc: arrondi(ht + tva), caution: out.reduce((s, l) => s + l.caution, 0) };
  }

  const euros = n => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const dateCourte = s => { const d = enDate(s); return d ? `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}` : ''; };

  return { BRUTS, RETIRES, TYPES_DOC, appliquerParc, normaliser, TVA, ASSURANCE, REMISE_LONGUE, REMISES_LONGUES, REMISE_PRO_MAX, remiseLongue, texteRemises, DUREE_MAX, PORTE_ENGIN, CATEGORIES, MATERIELS, LIVRAISONS, STATUTS, STATUTS_BLOQUANTS,
    materiel, categorie, enDate, ajouterJours, ecart, jourSemaine, aujourdhui, estWeekend, prixUnitaire, controlerPeriode,
    occupation, disponibles, calendrier, totaliser, euros, dateCourte, dateFr, etalonnage, etalonnageLignes, MOIS, JOURS };
});
