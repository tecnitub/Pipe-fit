// Tecniloc : recherche du matériel par travail à faire (diamètre, matière, pression, procédé de soudage, épaisseur, charge…), kits par chantier et choix de la chaufferie
// de secours. Partagé par le site, la démonstration et le serveur (contrôle des demandes d'urgence).
// Les plages de diamètres reprennent les fiches du catalogue (catalogue.js, champ « plage »).
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./catalogue'));
  else racine.Besoins = fabrique(racine.Catalogue);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const MATIERES = [
    { id: 'acier', nom: 'Acier noir ou galvanisé' },
    { id: 'inox', nom: 'Inox' },
    { id: 'cuivre', nom: 'Cuivre' },
    { id: 'multicouche', nom: 'Multicouche' },
    { id: 'per', nom: 'PER' },
    { id: 'pe', nom: 'PE (polyéthylène)' },
    { id: 'pp', nom: 'PP-R' },
    { id: 'pvc', nom: 'PVC' },
    { id: 'fonte', nom: 'Fonte SML' },
  ];
  // Diamètres extérieurs courants (mm), proposés à la saisie
  const DIAMETRES = [
    { d: 12, nom: 'Cuivre 12' }, { d: 14, nom: 'Cuivre 14' }, { d: 16, nom: 'Multicouche 16' }, { d: 18, nom: 'Cuivre 18' }, { d: 20, nom: 'Multicouche / PE 20' },
    { d: 21.3, nom: 'Acier DN 15 (½")' }, { d: 22, nom: 'Cuivre 22' }, { d: 26.9, nom: 'Acier DN 20 (¾")' }, { d: 28, nom: 'Cuivre 28' },
    { d: 33.7, nom: 'Acier DN 25 (1")' }, { d: 35, nom: 'Cuivre 35' }, { d: 42, nom: 'Cuivre 42' }, { d: 42.4, nom: 'Acier DN 32 (1¼")' },
    { d: 48.3, nom: 'Acier DN 40 (1½")' }, { d: 54, nom: 'Cuivre 54' }, { d: 60.3, nom: 'Acier DN 50 (2")' }, { d: 63, nom: 'PE / multicouche 63' },
    { d: 76.1, nom: 'Inox / acier DN 65' }, { d: 88.9, nom: 'Acier DN 80 (3")' }, { d: 108, nom: 'Inox / cuivre 108' }, { d: 110, nom: 'PE / PVC 110' },
    { d: 114.3, nom: 'Acier DN 100 (4")' }, { d: 139.7, nom: 'Acier DN 125 (5")' }, { d: 168.3, nom: 'Acier DN 150 (6")' },
    { d: 219.1, nom: 'Acier / inox DN 200 (8")' }, { d: 273, nom: 'Acier DN 250 (10")' }, { d: 323.9, nom: 'Acier / inox DN 300 (12")' },
  ];

  const METAUX = ['acier', 'inox', 'cuivre'];
  const PLASTIQUES = ['pe', 'pp'];

  // Critères qu'un travail peut demander. Nombre : la solution donne une plage [min, max] (max null = sans limite haute).
  // Choix : la solution donne la liste des valeurs qu'elle accepte. Une solution sans contrainte sur un critère convient toujours.
  const v2 = x => String(x).replace('.', ',');
  const milliers = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const CRITERES = {
    d: { type: 'nombre', label: 'Ø extérieur du tube (mm)', placeholder: 'ex. 219,1', liste: 'diametres', texte: x => `Ø ${v2(x)} mm`,
      plage: ([a, b]) => `Ø ${v2(a)} à ${v2(b)} mm` },
    mat: { type: 'choix', label: 'Matière', vide: 'Toutes matières', options: MATIERES.concat([{ id: 'alu', nom: 'Aluminium' }]) },
    p: { type: 'nombre', label: 'Pression d\'essai (bar)', placeholder: 'ex. 15', texte: x => `essai à ${v2(x)} bar`,
      plage: ([, b]) => `jusqu'à ${v2(b)} bar` },
    fluide: { type: 'choix', label: 'Essai à', vide: 'Eau ou autre', options: [{ id: 'eau', nom: 'Eau' }, { id: 'glycol', nom: 'Eau glycolée' }, { id: 'air', nom: 'Air ou azote (essai pneumatique)' }] },
    procede: { type: 'choix', label: 'Procédé de soudage', vide: 'Je ne sais pas encore', options: [
      { id: 'tig', nom: 'TIG' }, { id: 'mma', nom: 'Électrode enrobée (MMA)' }, { id: 'mig', nom: 'Semi-automatique MIG / MAG' }, { id: 'orbital', nom: 'TIG orbital (tube inox)' }] },
    ep: { type: 'nombre', label: 'Épaisseur à souder (mm)', placeholder: 'ex. 2', texte: x => `épaisseur ${v2(x)} mm`,
      plage: ([a, b]) => (b == null ? `épaisseur dès ${v2(a)} mm` : `épaisseur ${v2(a)} à ${v2(b)} mm`) },
    courant: { type: 'choix', label: 'Courant sur place', vide: 'Non précisé', options: [{ id: 'oui', nom: 'Prise 230 V disponible' }, { id: 'non', nom: 'Pas de courant' }],
      limite: l => (l.includes('non') ? 'autonome, sans courant' : 'sur prise 230 V') },
    charge: { type: 'nombre', label: 'Poids de la charge (kg)', placeholder: 'ex. 450', texte: x => `charge de ${milliers(x)} kg`,
      plage: ([, b]) => `jusqu'à ${milliers(b)} kg` },
    mouvement: { type: 'choix', label: 'Mouvement', vide: 'Tous', options: [
      { id: 'lever', nom: 'Soulever (verticalement)' }, { id: 'deplacer', nom: 'Déplacer au sol' }, { id: 'tirer', nom: 'Tirer, haler' },
      { id: 'escalier', nom: 'Monter ou descendre un escalier' }, { id: 'etage', nom: 'Monter à l\'étage par l\'extérieur' }, { id: 'plafond', nom: 'Poser en hauteur (gaines, tubes)' }] },
    kw: { type: 'nombre', label: 'Puissance à fournir (kW)', placeholder: 'ex. 120', texte: x => `${milliers(x)} kW`, plage: ([, b]) => `jusqu'à ${milliers(b)} kW` },
    grandeur: { type: 'choix', label: 'Mesure à réaliser', vide: 'Toutes les mesures', options: [
      { id: 'eau', nom: 'Débit et équilibrage d\'un réseau d\'eau' }, { id: 'air', nom: 'Débits d\'air et ventilation' },
      { id: 'ambiance', nom: 'Température et humidité' }, { id: 'pression', nom: 'Pression d\'un réseau (épreuve)' },
      { id: 'gaz', nom: 'Combustion et détection de gaz' }, { id: 'thermo', nom: 'Thermographie' }, { id: 'video', nom: 'Inspection vidéo des canalisations' }] },
    debit: { type: 'nombre', label: 'Débit d\'air à mesurer (m³/h)', placeholder: 'ex. 90', texte: x => `${milliers(x)} m³/h`, plage: ([a, b]) => `${milliers(a)} à ${milliers(b)} m³/h` },
  };

  // Travaux proposés. « criteres » : champs demandés au client ; « matieres » : matières proposées pour ce travail.
  // Une solution : un matériel et ses contraintes (d, p, ep, charge, kw, debit en plage ; mat, fluide, procede, courant, mouvement en liste).
  // « avec » : accessoire indispensable choisi selon les critères (pinces de la sertisseuse). « detail » : précision selon la saisie.
  // « sinon » : conseil quand aucun matériel du parc ne convient.
  const BESOINS = [
    { id: 'couper', titre: 'Couper un tube', desc: 'Coupe d\'équerre, sans bavure, du cuivre 8 mm à l\'inox DN 300.', picto: 'coupe-orbital',
      criteres: ['d', 'mat'],
      solutions: [
        { materiel: 'cento', d: [8, 115], mat: ['acier', 'inox', 'cuivre', 'multicouche', 'pe', 'pp', 'pvc', 'fonte'], detail: () => 'Coupe à molette, à sec, sans copeaux' },
        { materiel: 'coupe-orbitale-222', d: [55, 228], mat: ['acier', 'inox'], detail: v => (v.d == null ? '' : v.d >= 128 ? 'Avec les mors de base (Ø 128 à 228)' : 'Avec les mors supplémentaires fournis (Ø 55 à 155)') },
        { materiel: 'coupe-orbitale-322', d: [141, 328], mat: ['acier', 'inox'], detail: v => (v.d == null ? '' : v.d >= 230 ? 'Avec les mors de base (Ø 230 à 328)' : 'Avec les mors supplémentaires fournis (Ø 141 à 239)') },
      ] },
    { id: 'sertir', titre: 'Sertir des raccords', desc: 'Cuivre, inox, acier électro-zingué, multicouche et PER : la sertisseuse avec la bonne pince.', picto: 'sertisseuse',
      criteres: ['d', 'mat'], matieres: ['cuivre', 'inox', 'acier', 'multicouche', 'per'],
      solutions: [
        { materiel: 'sertisseuse', d: [12, 88.9], mat: ['acier', 'inox', 'cuivre', 'multicouche', 'per'],
          avec: [
            { materiel: 'pinces-m', d: [12, 54], mat: METAUX },
            { materiel: 'boucles-m', d: [64, 88.9], mat: METAUX },
            { materiel: 'pinces-th', d: [16, 63], mat: ['multicouche', 'per'] },
          ],
          detail: () => 'Profil M (métal) ou TH (multicouche, PER) : vérifiez le profil gravé sur vos raccords' },
      ] },
    { id: 'souder-plastique', titre: 'Souder du PE ou du PP-R', desc: 'Polyfusion, électrofusion ou bout à bout selon le diamètre.', picto: 'electrofusion',
      criteres: ['d', 'mat'], matieres: PLASTIQUES,
      solutions: [
        { materiel: 'polyfuseur', d: [16, 63], mat: PLASTIQUES, detail: () => 'Douilles de Ø 16 à 63 fournies' },
        { materiel: 'electrofusion', d: [20, 315], mat: ['pe'], detail: () => 'Avec des raccords électrosoudables' },
        { materiel: 'bout-a-bout', d: [40, 160], mat: PLASTIQUES, detail: () => 'Soudage tube contre tube, sans manchon : machine manuelle sur pieds' },
      ] },
    { id: 'souder-metal', titre: 'Souder de l\'acier ou de l\'inox', desc: 'Postes TIG, électrode, MIG / MAG, motosoudeuse et orbital, selon le procédé, la matière et l\'épaisseur.', picto: 'tig',
      criteres: ['procede', 'mat', 'ep', 'courant', 'd'], matieres: ['acier', 'inox', 'cuivre', 'alu'], libelles: { d: 'Ø du tube, en orbital (mm)' },
      solutions: [
        { materiel: 'tig', procede: ['tig', 'mma'], mat: ['acier', 'inox', 'cuivre'], ep: [0.5, 6], courant: ['oui'], detail: v => (v.procede === 'mma' ? 'Fait aussi l\'électrode enrobée (160 A)' : 'TIG DC pulsé 180 A : soudures fines et propres (pas d\'aluminium)') },
        { materiel: 'mma', procede: ['mma'], mat: ['acier', 'inox'], ep: [1.5, null], courant: ['oui'], detail: v => (v.ep > 4 ? 'Au-delà de 4 mm : chanfrein et plusieurs passes' : 'Électrodes rutiles ou basiques Ø 1,6 à 4') },
        { materiel: 'mig', procede: ['mig'], mat: ['acier', 'inox', 'alu'], ep: [0.8, 10], courant: ['oui'], detail: v => (v.mat === 'alu' ? 'Aluminium : fil alu et argon pur' : 'Fil et gaz selon la matière') },
        { materiel: 'motosoudeuse', procede: ['mma'], courant: ['oui', 'non'], mat: ['acier', 'inox'], ep: [1.5, null], detail: () => 'Groupe thermique : soude sans courant sur le chantier' },
        { materiel: 'orbital', procede: ['orbital'], d: [6, 76], mat: ['inox'], ep: [0.5, 3], courant: ['oui'], detail: () => 'Bout à bout sans métal d\'apport, soudures répétables sur inox fine paroi' },
        { materiel: 'affuteuse', procede: ['tig', 'orbital'], mat: ['acier', 'inox', 'cuivre'], ep: [0.5, 6], d: [6, 76], courant: ['oui'], detail: () => 'En complément du TIG ou de l\'orbital : pointe d\'électrode régulière, Ø 1 à 4 mm' },
        { materiel: 'positionneur', procede: ['tig', 'mma', 'mig'], mat: ['acier', 'inox', 'cuivre', 'alu'], courant: ['oui'], detail: () => 'En complément, pour souder les pièces à plat en atelier' },
      ],
      sinon: () => 'Épaisseur, matière ou procédé hors de notre parc : appelez l\'agence, nous vous orientons.' },
    { id: 'preparer', titre: 'Chanfreiner un tube avant soudure', desc: 'Chanfrein en V et dressage de face, du Ø 12,7 au DN 300.', picto: 'chanfreineuse',
      criteres: ['d', 'mat'], matieres: ['acier', 'inox'],
      solutions: [
        { materiel: 'dresseuse-se65', d: [12.7, 60.3], mat: ['inox', 'acier'], detail: () => 'Dressage d\'équerre avant soudure TIG ou orbitale, serrage extérieur par douilles' },
        { materiel: 'chanfreineuse', d: [32, 89], mat: ['acier', 'inox'], detail: () => 'Serrage intérieur Ø 28 à 76 mm, paroi jusqu\'à 15 mm' },
        { materiel: 'chanfreineuse-120', d: [42.4, 126], mat: ['acier', 'inox'], detail: () => 'Serrage intérieur Ø 40 à 120 mm' },
        { materiel: 'chanfrein-orbital', d: [55, 328], mat: ['acier', 'inox'], detail: () => 'Monté sur le cercle de la coupe orbitale Axxair : à louer avec elle (kit coupe et chanfrein)' },
      ],
      sinon: () => 'Diamètre hors de la plage de nos chanfreineuses : appelez l\'agence.' },
    { id: 'fileter', titre: 'Fileter ou cintrer de l\'acier', desc: 'Filetage ⅛" à 2", cintrage ⅜" à 2", rainurage jusqu\'à 12".', picto: 'filiere',
      criteres: ['d'],
      solutions: [
        { materiel: 'filiere', d: [13.5, 60.3], detail: () => 'Filetage BSPT ou NPT, au ras des murs' },
        { materiel: 'fileteuse-300', d: [10.2, 168.3], detail: v => (v.d > 60.3 ? 'Rainurage avec l\'outil monté sur la machine (jusqu\'au DN 150)' : 'Coupe, alésage, filetage et rainurage sur la même machine') },
        { materiel: 'cintreuse', d: [17.2, 60.3], detail: () => 'Cintrage jusqu\'à 90°' },
        { materiel: 'rainureuse', d: [33.7, 323.9], detail: () => 'Pour raccords rainurés' },
      ] },
    { id: 'geler', titre: 'Intervenir sans vidanger', desc: 'Geler le tube pour changer une vanne ou un organe sans vider l\'installation.', picto: 'frigo',
      criteres: ['d', 'mat'], matieres: ['acier', 'cuivre', 'inox', 'multicouche', 'per', 'pe', 'pp'],
      solutions: [{ materiel: 'frigo', d: [10, 60.3], mat: ['acier', 'cuivre', 'multicouche', 'per', 'pe', 'pp', 'inox'], detail: v => (v.d == null ? '' : v.d > 35 ? 'Avec les adaptateurs fournis' : 'Têtes de congélation sans réduction') }] },
    { id: 'eprouver', titre: 'Éprouver un réseau', desc: 'Essai de pression hydraulique et enregistrement de la courbe pour le PV.', picto: 'pompe-epreuve',
      criteres: ['p', 'fluide'],
      solutions: [
        { materiel: 'pompe-epreuve', principal: true, p: [0, 40], fluide: ['eau', 'glycol'], detail: () => 'Pompe électrique 6 L/min, manomètre gradué au bar' },
        { materiel: 'enregistreur-pression', p: [0, 60], detail: v => (v.fluide === 'air' ? 'Enregistre la pression ; source d\'air ou d\'azote à votre charge' : 'Courbe de l\'épreuve enregistrée sur smartphone par Bluetooth, pour le PV') },
      ],
      conseil: 'Pression d\'épreuve : celle du CCTP ou de la norme du réseau (souvent 1,5 fois la pression de service).',
      sinon: v => (v.fluide === 'air' ? 'Essai pneumatique à l\'air ou à l\'azote : notre pompe d\'épreuve ne fonctionne qu\'à l\'eau. Appelez l\'agence.'
        : 'Au-delà de 40 bar : appelez l\'agence, nous cherchons une solution avec vous.') },
    { id: 'inspecter', titre: 'Inspecter ou désembouer un réseau', desc: 'Caméra d\'inspection des canalisations et centrale de désembouage Virax Virafal (radiateurs, planchers chauffants, eau potable).', picto: 'camera',
      criteres: ['d'],
      solutions: [
        { materiel: 'camera', d: [20, 400], detail: () => 'Trois caméras HD Ø 14, Ø 23 et Ø 40 mm, joncs de 20, 30 et 60 m, enregistrement vidéo et photo' },
        { materiel: 'desembouage', detail: () => 'Radiateurs, planchers chauffants, conduites d\'eau potable : impulsions air / eau, 80 L/min' },
      ] },
    { id: 'mesurer-eau', titre: 'Mesurer et équilibrer un réseau d\'eau', desc: 'Débit, pression différentielle, énergie, combustion.', picto: 'debitmetre',
      solutions: [{ materiel: 'debitmetre' }, { materiel: 'ta-scope' }, { materiel: 'rcc' }, { materiel: 'analyseur' }, { materiel: 'camera-thermique' }] },
    { id: 'mesurer-air', titre: 'Mesurer des débits d\'air', desc: 'Réglage et réception de la ventilation, protocole RE2020.', picto: 'balometre',
      criteres: ['debit'],
      solutions: [
        { materiel: 'valise-aeraulique', detail: () => 'En gaine (hélice, Pitot) ou aux bouches avec les cônes' },
        { materiel: 'cones', debit: [10, 400], detail: () => 'Débits aux bouches, en soufflage et en extraction' },
        { materiel: 'balometre', debit: [35, 4250], detail: () => 'Directement sur la bouche, hotte 610 × 610 : débit, température, humidité et taux de renouvellement d\'air' },
        { materiel: 'enregistreurs-th' },
      ] },
    { id: 'rapport', titre: 'Réaliser des mesures pour un rapport', desc: 'Bureaux de contrôle et diagnostic : appareils de mesure avec certificat d\'étalonnage, n° de série et date de validité.', picto: 'mesure',
      criteres: ['grandeur'],
      solutions: [
        { materiel: 'debitmetre', grandeur: ['eau'], detail: () => 'Débit sans intervention sur le réseau, enregistrement exportable' },
        { materiel: 'ta-scope', grandeur: ['eau'], detail: () => 'Pression différentielle et débit aux vannes d\'équilibrage' },
        { materiel: 'rcc', grandeur: ['eau'], detail: () => 'Valise d\'équilibrage multimarque' },
        { materiel: 'valise-aeraulique', grandeur: ['air'], detail: () => 'Vitesse, débit et pression en gaine et aux bouches' },
        { materiel: 'cones', grandeur: ['air'], detail: () => 'Avec la valise MP 210, débits aux bouches de 10 à 400 m³/h' },
        { materiel: 'balometre', grandeur: ['air'], detail: () => 'Débit à la bouche de 35 à 4 250 m³/h, livré avec certificat d\'étalonnage' },
        { materiel: 'enregistreurs-th', grandeur: ['ambiance'], detail: () => 'Suivi sur plusieurs jours, export des courbes en PDF' },
        { materiel: 'enregistreur-pression', grandeur: ['pression'], detail: () => 'Courbe d\'épreuve pour le procès-verbal' },
        { materiel: 'analyseur', grandeur: ['gaz'], detail: () => 'Ticket imprimé ou rapport PDF, appareil homologué EN 50379, protocole d\'étalonnage fourni' },
        { materiel: 'multigaz', grandeur: ['gaz'], detail: () => 'Sécurité de l\'intervenant : LIE, O₂, CO, H₂S' },
        { materiel: 'camera-thermique', grandeur: ['thermo'], detail: () => 'Images 320 × 240 et rapport PDF, protocole d\'étalonnage fourni' },
        { materiel: 'camera', grandeur: ['video'], detail: () => 'Enregistrement vidéo et photo, diagnostic du Ø 20 au Ø 400' },
      ] },
    { id: 'froid', titre: 'Intervenir sur un circuit frigorifique', desc: 'Charge, tirage au vide, récupération du fluide, recherche de fuite.', picto: 'manifold',
      solutions: [{ materiel: 'manifold' }, { materiel: 'recuperation' }, { materiel: 'detecteur-fuite' }] },
    { id: 'lever', titre: 'Lever et déplacer une charge', desc: 'Chaudière, ballon, groupe, gaines : palans, portique, rouleurs, monte-charges.', picto: 'palan',
      criteres: ['charge', 'mouvement'],
      solutions: [
        { materiel: 'palan', charge: [0, 1000], mouvement: ['lever'], detail: () => 'À accrocher à un point d\'ancrage ou au portique' },
        { materiel: 'portique', charge: [0, 1000], mouvement: ['lever'], detail: () => 'Avec un palan, là où il n\'y a pas de point d\'ancrage' },
        { materiel: 'grue-atelier', charge: [0, 2000], mouvement: ['lever'], detail: () => '2 000 kg flèche rentrée, 500 kg flèche sortie au maximum' },
        { materiel: 'grue-750', charge: [0, 750], mouvement: ['lever'], detail: () => 'Porte-à-faux, sans pieds avant : approche au plus près, levée jusqu\'à 2,75 m' },
        { materiel: 'tire-fort', charge: [0, 1600], mouvement: ['lever', 'tirer'] },
        { materiel: 'palonnier', charge: [0, 1000], mouvement: ['lever'], detail: () => 'Accessoire du palan ou de la grue pour les tubes' },
        { materiel: 'cric', charge: [0, 5000], mouvement: ['lever'], detail: () => 'Cric à griffe : soulève au ras du sol pour caler la charge et glisser les rouleurs' },
        { materiel: 'gerbeur', charge: [0, 1000], mouvement: ['lever', 'deplacer'], detail: () => 'Charges sur palette, CACES R485 demandé' },
        { materiel: 'rouleurs', charge: [0, 8000], mouvement: ['deplacer'], detail: () => '4 patins de 2 t sous la charge, à poser au cric à griffe' },
        { materiel: 'patin-timon', charge: [0, 4000], mouvement: ['deplacer'], detail: () => 'Patin directeur à timon : avec les patins fixes, pour orienter la charge' },
        { materiel: 'roller', charge: [0, 30000], mouvement: ['deplacer'], detail: () => 'Chariot motorisé radiocommandé : 15 t portées, jusqu\'à 30 t avec patins fixes' },
        { materiel: 'monte-escalier', charge: [0, 300], mouvement: ['escalier'] },
        { materiel: 'monte-materiaux', charge: [0, 200], mouvement: ['etage'] },
        { materiel: 'leve-charge', charge: [0, 180], mouvement: ['plafond'], detail: () => 'Hauteur de levée de l\'ordre de 3 m, transportable en utilitaire' },
        { materiel: 'leve-gaine', charge: [0, 300], mouvement: ['plafond'], detail: () => 'Hauteur de levée de 5 à 7 m environ' },
      ],
      sinon: () => 'Charge trop lourde pour ce mouvement avec notre parc : appelez l\'agence, nous étudions la manutention avec vous.' },
    { id: 'chauffer', titre: 'Chauffer en secours', desc: 'Chaudière en panne ou remplacée : chaufferie mobile de 50 à 1 000 kW.', picto: 'chaufferie', urgence: true,
      criteres: ['kw'],
      solutions: ['chaufferie-50', 'chaufferie-150', 'chaufferie-300', 'chaufferie-600', 'chaufferie-1000'].map(materiel => ({ materiel, kw: [0, parseInt(materiel.split('-')[1], 10)] })),
      conseil: 'Puissance : celle de la chaudière remplacée. À défaut, comptez environ 100 W par m² chauffé.',
      plusPetite: 'kw', // seule la plus petite solution qui convient est retenue
      sinon: () => 'Au-delà de 1 000 kW : plusieurs chaufferies en parallèle, sur étude. Appelez l\'agence.' },
  ];
  for (const b of BESOINS) b.criteres = b.criteres || [];

  // Kits prêts pour un chantier : réservés en une fois, aux mêmes dates
  const KITS = [
    { id: 'sertissage-metal', nom: 'Sertissage cuivre et inox jusqu\'à Ø 54', besoin: 'sertir',
      desc: 'La sertisseuse à batterie, ses pinces profil M de 12 à 54 et la coupe à molette pour des coupes d\'équerre prêtes à sertir.',
      lignes: ['sertisseuse', 'pinces-m', 'cento'] },
    { id: 'sertissage-multicouche', nom: 'Sertissage multicouche et PER', besoin: 'sertir',
      desc: 'La sertisseuse à batterie et les pinces profil TH de 16 à 63.', lignes: ['sertisseuse', 'pinces-th'] },
    { id: 'inox-dn200', nom: 'Tuyauterie inox ou acier jusqu\'à DN 200', besoin: 'couper',
      desc: 'Coupe orbitale Axxair 222 (Ø 55 à 228) et poste TIG : coupe d\'équerre sans déformation puis soudure.', lignes: ['coupe-orbitale-222', 'tig'] },
    { id: 'coupe-chanfrein-dn200', nom: 'Coupe et chanfrein orbital jusqu\'à DN 200', besoin: 'preparer',
      desc: 'Coupe orbitale Axxair 222 et module de chanfrein GA122 monté sur le même cercle : coupe d\'équerre puis chanfrein sans desserrer le tube.', lignes: ['coupe-orbitale-222', 'chanfrein-orbital'] },
    { id: 'coupe-chanfrein-dn300', nom: 'Coupe et chanfrein orbital jusqu\'à DN 300', besoin: 'preparer',
      desc: 'Coupe orbitale Axxair 322 et module de chanfrein GA122 monté sur le même cercle, pour les tubes jusqu\'au DN 300.', lignes: ['coupe-orbitale-322', 'chanfrein-orbital'] },
    { id: 'inox-dn300', nom: 'Tuyauterie inox ou acier jusqu\'à DN 300', besoin: 'couper',
      desc: 'Coupe orbitale Axxair 322 (Ø 141 à 328), poste TIG et palan pour manipuler les tubes.', lignes: ['coupe-orbitale-322', 'tig', 'palan'] },
    { id: 'acier-filete', nom: 'Tuyauterie acier fileté jusqu\'à 2"', besoin: 'fileter',
      desc: 'Coupe, filetage et cintrage du tube gaz : tout pour un réseau acier traditionnel.', lignes: ['cento', 'filiere', 'cintreuse'] },
    { id: 'vanne-sans-vidange', nom: 'Remplacement de vanne sans vidange', besoin: 'geler',
      desc: 'Congélation du tube jusqu\'à 2" (Ø 60) : bouchon de glace en quelques minutes pour changer une vanne sans vider l\'installation.', lignes: ['frigo'] },
    { id: 'epreuve-pv', nom: 'Épreuve hydraulique avec PV', besoin: 'eprouver',
      desc: 'Pompe d\'épreuve 40 bar et manomètre numérique enregistreur : la courbe de pression sert de preuve dans le PV d\'essai.', lignes: ['pompe-epreuve', 'enregistreur-pression'] },
    { id: 'aeraulique-re2020', nom: 'Mesures de ventilation RE2020', besoin: 'mesurer-air',
      desc: 'Valise aéraulique et cônes de débit Kimo pour mesurer bouche par bouche.', lignes: ['valise-aeraulique', 'cones'] },
    { id: 'froid-intervention', nom: 'Intervention frigorifique', besoin: 'froid',
      desc: 'Manifold électronique avec pompe à vide, station de récupération et détecteur de fuite.', lignes: ['manifold', 'recuperation', 'detecteur-fuite'] },
    { id: 'manutention-chaufferie', nom: 'Dépose et pose de chaudière', besoin: 'lever',
      desc: 'Portique, palan et rouleurs pour sortir l\'ancienne chaudière et mettre en place la nouvelle.', lignes: ['portique', 'palan', 'rouleurs', 'patin-timon'] },
  ].map(k => ({ ...k, lignes: k.lignes.map(materiel => ({ materiel, qte: 1 })) }));

  const besoin = id => BESOINS.find(b => b.id === id) || null;
  const kit = id => KITS.find(k => k.id === id) || null;
  const nombre = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };

  // Champ d'un travail : définition du critère, avec le libellé et les matières propres au travail
  function champ(b, cle) {
    const c = CRITERES[cle];
    const options = cle === 'mat' ? c.options.filter(o => (b.matieres ? b.matieres.includes(o.id) : o.id !== 'alu')) : c.options;
    return { cle, ...c, label: (b.libelles && b.libelles[cle]) || c.label, options };
  }
  const champs = b => b.criteres.map(cle => champ(b, cle));
  // Valeurs saisies (URLSearchParams ou objet), contrôlées : seuls les critères du travail sont retenus
  function lire(b, source) {
    const get = k => (source && typeof source.get === 'function' ? source.get(k) : source ? source[k] : null);
    const v = {};
    for (const f of champs(b)) {
      const x = get(f.cle);
      if (f.type === 'nombre') { const n = nombre(x); if (n != null) v[f.cle] = n; }
      else if (f.options.some(o => o.id === x)) v[f.cle] = x;
    }
    return v;
  }
  const requete = v => Object.keys(v).map(k => `${k}=${encodeURIComponent(v[k])}`).join('&');
  const nomOption = (cle, id) => ((CRITERES[cle].options || []).find(o => o.id === id) || {}).nom || id;
  const enClair = (cle, t) => (['mat', 'mouvement', 'fluide', 'courant'].includes(cle) ? t.toLowerCase() : t);
  // Saisie en clair : « Ø 219,1 mm, inox »
  function resume(b, v) {
    return champs(b).filter(f => v[f.cle] != null).map(f => (f.type === 'nombre' ? f.texte(v[f.cle]) : enClair(f.cle, nomOption(f.cle, v[f.cle])))).join(', ');
  }
  // Une solution (ou un accessoire) convient-elle aux valeurs saisies ? Rend la liste des critères non tenus.
  function ecarts(s, v) {
    const r = [];
    for (const cle of Object.keys(v)) {
      const lim = s[cle];
      if (lim == null) continue;
      if (CRITERES[cle].type === 'nombre') { if (v[cle] < lim[0] || (lim[1] != null && v[cle] > lim[1])) r.push(cle); }
      else if (!lim.includes(v[cle])) r.push(cle);
    }
    return r;
  }
  // Limites d'une solution, en clair : « Ø 55 à 228 mm · acier, inox »
  function limites(s) {
    const ordre = ['procede', ...Object.keys(CRITERES).filter(k => k !== 'procede')];
    return ordre.filter(cle => s[cle] != null).map(cle => {
      const c = CRITERES[cle];
      return c.type === 'nombre' ? c.plage(s[cle]) : c.limite ? c.limite(s[cle]) : enClair(cle, s[cle].map(id => nomOption(cle, id)).join(', '));
    }).join(' · ');
  }

  // Matériels qui conviennent à un travail, avec l'accessoire nécessaire et la raison du choix.
  // Rend { ok: [...], horsPlage: [...] } : horsPlage = solutions écartées par la saisie. trouver(id, d, mat) reste accepté.
  function trouver(idBesoin, valeurs, matiere) {
    const b = besoin(idBesoin);
    if (!b) return { ok: [], horsPlage: [] };
    const v = valeurs != null && typeof valeurs === 'object' ? lire(b, valeurs) : lire(b, { d: valeurs, mat: matiere });
    const saisi = Object.keys(v).length > 0;
    let ok = [];
    const horsPlage = [];
    for (const s of b.solutions) {
      const m = C.materiel(s.materiel);
      if (!m) continue;
      if (ecarts(s, v).length) { horsPlage.push({ materiel: m, limites: limites(s) }); continue; }
      let avec = null, manque = '';
      if (s.avec) {
        const a = s.avec.find(x => !ecarts(x, v).length && (v.d != null || v.mat));
        if (a) avec = C.materiel(a.materiel);
        else if (v.d != null || v.mat) manque = 'Pince ou boucle pour ce diamètre : nous consulter.';
      }
      ok.push({ materiel: m, avec, manque, limites: limites(s), detail: s.detail ? s.detail(v) : '', borne: b.plusPetite && s[b.plusPetite] ? s[b.plusPetite][1] : null });
    }
    if (b.plusPetite && v[b.plusPetite] != null && ok.length > 1) {
      const garde = ok.reduce((x, y) => (y.borne < x.borne ? y : x));
      ok.filter(x => x !== garde).forEach(x => horsPlage.push({ materiel: x.materiel, limites: `${x.limites} (surdimensionnée)` }));
      ok = [{ ...garde, detail: garde.detail || 'La plus adaptée à la puissance demandée' }];
    }
    return { ok, horsPlage, valeurs: v, saisi, sinon: saisi && b.sinon && (!ok.length || (b.solutions.some(s => s.principal) && !ok.some(x => b.solutions.find(s => s.materiel === x.materiel.id).principal))) ? b.sinon(v) : '' };
  }
  // Matériels couvrant un diamètre et une matière, tous travaux confondus (filtre du catalogue)
  function materielsPour(diametre, matiere) {
    const d = nombre(diametre), v = {};
    if (d != null) v.d = d;
    if (matiere) v.mat = matiere;
    const ids = new Set();
    for (const b of BESOINS) for (const s of b.solutions) {
      if ((d == null || s.d) && (!matiere || s.mat) && !ecarts(s, v).length) {
        ids.add(s.materiel);
        if (s.avec) s.avec.filter(a => !ecarts(a, v).length).forEach(a => ids.add(a.materiel));
      }
    }
    return ids;
  }

  // Prix d'un kit : somme des matériels (jour, semaine) et caution totale
  function prixKit(k) {
    const ms = k.lignes.map(l => C.materiel(l.materiel));
    return { jour: ms.reduce((s, m) => s + m.jour, 0), semaine: ms.reduce((s, m) => s + m.semaine, 0), caution: ms.reduce((s, m) => s + m.caution, 0) };
  }

  /* ---------- Chaufferie de secours ---------- */
  const CHAUFFERIES = C.MATERIELS.filter(m => m.cat === 'chaufferie').map(m => ({ materiel: m.id, kw: parseInt(m.plage[0].replace(/\D/g, ''), 10) })).sort((a, b) => a.kw - b.kw);
  const TYPES_SITE = ['Logements collectifs', 'École, crèche, gymnase', 'EHPAD, établissement de santé', 'Bureaux, commerces', 'Industrie, process', 'Maison individuelle', 'Autre'];
  const W_PAR_M2 = 100; // ordre de grandeur pour un bâtiment courant, à défaut de la puissance de la chaudière

  // Puissance à couvrir : celle de la chaudière en panne si elle est connue, sinon estimée d'après la surface chauffée
  function puissanceBesoin(kw, surface) {
    const p = nombre(kw);
    if (p) return { kw: Math.round(p), source: 'chaudiere' };
    const s = nombre(surface);
    return s ? { kw: Math.round(s * W_PAR_M2 / 1000), source: 'surface' } : null;
  }
  // Plus petite chaufferie couvrant la puissance ; au-delà de la plus grosse : plusieurs chaufferies, sur étude
  function chaufferiePour(kw) {
    const p = nombre(kw);
    if (!p) return null;
    const c = CHAUFFERIES.find(x => x.kw >= p);
    return c ? { materiel: C.materiel(c.materiel), kw: c.kw, plusieurs: false } : { materiel: C.materiel(CHAUFFERIES[CHAUFFERIES.length - 1].materiel), kw: CHAUFFERIES[CHAUFFERIES.length - 1].kw, plusieurs: true };
  }

  return { MATIERES, DIAMETRES, CRITERES, BESOINS, KITS, champs, lire, requete, resume, limites, TYPES_SITE, W_PAR_M2, besoin, kit, trouver, materielsPour, prixKit, puissanceBesoin, chaufferiePour, nombre };
});
