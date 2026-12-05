// Tecniloc : recherche du matériel par travail à faire (diamètre, matière), kits par chantier et choix de la chaufferie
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
  // Travaux proposés. Une solution : un matériel, sa plage de diamètres extérieurs (mm) et ses matières.
  // « avec » : accessoire indispensable choisi selon le diamètre et la matière (pinces de la sertisseuse).
  // « detail » : précision affichée selon le diamètre demandé.
  const BESOINS = [
    { id: 'couper', titre: 'Couper un tube', desc: 'Coupe d\'équerre, sans bavure, du cuivre 8 mm à l\'inox DN 300.', picto: 'coupe-orbital', diametre: true,
      solutions: [
        { materiel: 'cento', min: 8, max: 115, matieres: ['acier', 'inox', 'cuivre', 'multicouche', 'pe', 'pp', 'pvc', 'fonte'], detail: () => 'Coupe à molette, à sec, sans copeaux' },
        { materiel: 'coupe-orbitale-222', min: 55, max: 228, matieres: ['acier', 'inox'], detail: d => (d >= 128 ? 'Avec les mors de base (Ø 128 à 228)' : 'Avec les mors supplémentaires fournis (Ø 55 à 155)') },
        { materiel: 'coupe-orbitale-322', min: 141, max: 328, matieres: ['acier', 'inox'], detail: d => (d >= 230 ? 'Avec les mors de base (Ø 230 à 328)' : 'Avec les mors supplémentaires fournis (Ø 141 à 239)') },
      ] },
    { id: 'sertir', titre: 'Sertir des raccords', desc: 'Cuivre, inox, acier électro-zingué, multicouche et PER : la sertisseuse avec la bonne pince.', picto: 'sertisseuse', diametre: true,
      solutions: [
        { materiel: 'sertisseuse', min: 12, max: 88.9, matieres: ['acier', 'inox', 'cuivre', 'multicouche', 'per'],
          avec: [
            { materiel: 'pinces-m', min: 12, max: 54, matieres: METAUX },
            { materiel: 'boucles-m', min: 64, max: 88.9, matieres: METAUX },
            { materiel: 'pinces-th', min: 16, max: 63, matieres: ['multicouche', 'per'] },
          ],
          detail: () => 'Profil M (métal) ou TH (multicouche, PER) : vérifiez le profil gravé sur vos raccords' },
      ] },
    { id: 'souder-plastique', titre: 'Souder du PE ou du PP-R', desc: 'Polyfusion, électrofusion ou bout à bout selon le diamètre.', picto: 'electrofusion', diametre: true,
      solutions: [
        { materiel: 'polyfuseur', min: 16, max: 63, matieres: ['pe', 'pp'], detail: () => 'Douilles de Ø 16 à 63 fournies' },
        { materiel: 'electrofusion', min: 20, max: 315, matieres: ['pe'], detail: () => 'Avec des raccords électrosoudables' },
        { materiel: 'bout-a-bout', min: 63, max: 250, matieres: ['pe'], detail: () => 'Soudage tube contre tube, sans raccord' },
      ] },
    { id: 'souder-metal', titre: 'Souder de l\'acier ou de l\'inox', desc: 'Postes TIG, MMA, MIG, motosoudeuse et soudage orbital.', picto: 'tig',
      solutions: [
        { materiel: 'tig', matieres: ['acier', 'inox', 'cuivre'] }, { materiel: 'mma', matieres: ['acier', 'inox'] }, { materiel: 'mig', matieres: ['acier', 'inox'] },
        { materiel: 'motosoudeuse', matieres: ['acier'], detail: () => 'Sans courant sur le chantier' },
        { materiel: 'orbital', min: 6, max: 76, matieres: ['inox'], detail: () => 'Soudures répétables sur inox fine paroi' },
        { materiel: 'positionneur', matieres: ['acier', 'inox'], detail: () => 'Pour souder les pièces à plat, en atelier' },
      ] },
    { id: 'preparer', titre: 'Chanfreiner un tube avant soudure', desc: 'Chanfrein en V et dressage de face.', picto: 'chanfreineuse', diametre: true,
      solutions: [{ materiel: 'chanfreineuse', min: 20, max: 115, matieres: ['acier', 'inox'] }] },
    { id: 'fileter', titre: 'Fileter ou cintrer de l\'acier', desc: 'Filetage ¼" à 2", cintrage ⅜" à 2", rainurage jusqu\'à 12".', picto: 'filiere', diametre: true,
      solutions: [
        { materiel: 'filiere', min: 13.5, max: 60.3, matieres: ['acier'], detail: () => 'Filetage BSPT ou NPT' },
        { materiel: 'cintreuse', min: 17.2, max: 60.3, matieres: ['acier'], detail: () => 'Cintrage jusqu\'à 90°' },
        { materiel: 'rainureuse', min: 33.7, max: 323.9, matieres: ['acier'], detail: () => 'Pour raccords rainurés' },
      ] },
    { id: 'geler', titre: 'Intervenir sans vidanger', desc: 'Geler le tube pour changer une vanne ou un organe sans vider l\'installation.', picto: 'frigo', diametre: true,
      solutions: [{ materiel: 'frigo', min: 10, max: 60.3, matieres: ['acier', 'cuivre', 'multicouche', 'per', 'pe', 'pp', 'inox'], detail: d => (d > 35 ? 'Avec les adaptateurs fournis' : 'Têtes de congélation sans réduction') }] },
    { id: 'eprouver', titre: 'Éprouver un réseau', desc: 'Essai de pression, enregistrement pour le PV, inspection et désembouage.', picto: 'pompe-epreuve',
      solutions: [{ materiel: 'pompe-epreuve' }, { materiel: 'enregistreur-pression', detail: () => 'Courbe de l\'épreuve pour le PV' }, { materiel: 'camera' }, { materiel: 'desembouage' }] },
    { id: 'mesurer-eau', titre: 'Mesurer et équilibrer un réseau d\'eau', desc: 'Débit, pression différentielle, énergie, combustion.', picto: 'debitmetre',
      solutions: [{ materiel: 'debitmetre' }, { materiel: 'ta-scope' }, { materiel: 'analyseur' }, { materiel: 'camera-thermique' }] },
    { id: 'mesurer-air', titre: 'Mesurer des débits d\'air', desc: 'Réglage et réception de la ventilation, protocole RE2020.', picto: 'balometre',
      solutions: [{ materiel: 'valise-aeraulique' }, { materiel: 'cones', detail: () => 'Débits aux bouches de 10 à 400 m³/h' }, { materiel: 'balometre' }, { materiel: 'enregistreurs-th' }] },
    { id: 'froid', titre: 'Intervenir sur un circuit frigorifique', desc: 'Charge, tirage au vide, récupération du fluide, recherche de fuite.', picto: 'manifold',
      solutions: [{ materiel: 'manifold' }, { materiel: 'recuperation' }, { materiel: 'detecteur-fuite' }] },
    { id: 'lever', titre: 'Lever et déplacer une charge', desc: 'Chaudière, ballon, groupe, gaines : palans, portique, rouleurs, monte-charges.', picto: 'palan',
      solutions: ['palan', 'portique', 'tire-fort', 'rouleurs', 'leve-gaine', 'monte-escalier', 'monte-materiaux', 'gerbeur', 'grue-atelier'].map(materiel => ({ materiel })) },
    { id: 'chauffer', titre: 'Chauffer en secours', desc: 'Chaudière en panne ou remplacée : chaufferie mobile de 50 à 1 000 kW.', picto: 'chaufferie', urgence: true,
      solutions: ['chaufferie-50', 'chaufferie-150', 'chaufferie-300', 'chaufferie-600', 'chaufferie-1000'].map(materiel => ({ materiel })) },
  ];

  // Kits prêts pour un chantier : réservés en une fois, aux mêmes dates
  const KITS = [
    { id: 'sertissage-metal', nom: 'Sertissage cuivre et inox jusqu\'à Ø 54', besoin: 'sertir',
      desc: 'La sertisseuse à batterie, ses pinces profil M de 12 à 54 et la coupe à molette pour des coupes d\'équerre prêtes à sertir.',
      lignes: ['sertisseuse', 'pinces-m', 'cento'] },
    { id: 'sertissage-multicouche', nom: 'Sertissage multicouche et PER', besoin: 'sertir',
      desc: 'La sertisseuse à batterie et les pinces profil TH de 16 à 63.', lignes: ['sertisseuse', 'pinces-th'] },
    { id: 'inox-dn200', nom: 'Tuyauterie inox ou acier jusqu\'à DN 200', besoin: 'couper',
      desc: 'Coupe orbitale Axxair 222 (Ø 55 à 228) et poste TIG : coupe d\'équerre sans déformation puis soudure.', lignes: ['coupe-orbitale-222', 'tig'] },
    { id: 'inox-dn300', nom: 'Tuyauterie inox ou acier jusqu\'à DN 300', besoin: 'couper',
      desc: 'Coupe orbitale Axxair 322 (Ø 141 à 328), poste TIG et palan pour manipuler les tubes.', lignes: ['coupe-orbitale-322', 'tig', 'palan'] },
    { id: 'acier-filete', nom: 'Tuyauterie acier fileté jusqu\'à 2"', besoin: 'fileter',
      desc: 'Coupe, filetage et cintrage du tube gaz : tout pour un réseau acier traditionnel.', lignes: ['cento', 'filiere', 'cintreuse'] },
    { id: 'vanne-sans-vidange', nom: 'Remplacement de vanne sans vidange', besoin: 'geler',
      desc: 'Congélation du tube jusqu\'à 2", puis remise en pression contrôlée du réseau.', lignes: ['frigo', 'pompe-epreuve'] },
    { id: 'epreuve-pv', nom: 'Épreuve hydraulique avec PV', besoin: 'eprouver',
      desc: 'Pompe d\'épreuve 40 bar et enregistreur : la courbe de pression sert de preuve dans le PV d\'essai.', lignes: ['pompe-epreuve', 'enregistreur-pression'] },
    { id: 'aeraulique-re2020', nom: 'Mesures de ventilation RE2020', besoin: 'mesurer-air',
      desc: 'Valise aéraulique et cônes de débit Kimo pour mesurer bouche par bouche.', lignes: ['valise-aeraulique', 'cones'] },
    { id: 'froid-intervention', nom: 'Intervention frigorifique', besoin: 'froid',
      desc: 'Manifold électronique avec pompe à vide, station de récupération et détecteur de fuite.', lignes: ['manifold', 'recuperation', 'detecteur-fuite'] },
    { id: 'manutention-chaufferie', nom: 'Dépose et pose de chaudière', besoin: 'lever',
      desc: 'Portique, palan et rouleurs pour sortir l\'ancienne chaudière et mettre en place la nouvelle.', lignes: ['portique', 'palan', 'rouleurs'] },
  ].map(k => ({ ...k, lignes: k.lignes.map(materiel => ({ materiel, qte: 1 })) }));

  const besoin = id => BESOINS.find(b => b.id === id) || null;
  const kit = id => KITS.find(k => k.id === id) || null;
  const nombre = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };
  const couvre = (s, d, matiere) => (d == null || s.min == null || (d >= s.min && d <= s.max)) && (!matiere || !s.matieres || s.matieres.includes(matiere));
  const plageTexte = s => (s.min != null ? `Ø ${String(s.min).replace('.', ',')} à ${String(s.max).replace('.', ',')} mm` : '');

  // Matériels qui conviennent à un travail, avec l'accessoire nécessaire et la raison du choix.
  // Rend { ok: [...], horsPlage: [...] } : horsPlage = solutions du travail écartées par le diamètre ou la matière.
  function trouver(idBesoin, diametre, matiere) {
    const b = besoin(idBesoin);
    if (!b) return { ok: [], horsPlage: [] };
    const d = nombre(diametre), mat = MATIERES.some(m => m.id === matiere) ? matiere : '';
    const ok = [], horsPlage = [];
    for (const s of b.solutions) {
      const m = C.materiel(s.materiel);
      if (!m) continue;
      if (!couvre(s, d, mat)) { horsPlage.push({ materiel: m, plage: plageTexte(s), matieres: s.matieres || null }); continue; }
      let avec = null, manque = '';
      if (s.avec) {
        const a = s.avec.find(x => couvre(x, d, mat) && (d != null || mat));
        if (a) avec = C.materiel(a.materiel);
        else if (d != null || mat) manque = 'Pince ou boucle pour ce diamètre : nous consulter.';
      }
      ok.push({ materiel: m, avec, manque, plage: plageTexte(s), detail: s.detail ? s.detail(d) : '' });
    }
    return { ok, horsPlage };
  }
  // Matériels couvrant un diamètre et une matière, tous travaux confondus (filtre du catalogue)
  function materielsPour(diametre, matiere) {
    const d = nombre(diametre), ids = new Set();
    for (const b of BESOINS) for (const s of b.solutions) {
      if ((d == null || s.min != null) && (!matiere || s.matieres) && couvre(s, d, matiere)) {
        ids.add(s.materiel);
        if (s.avec) s.avec.filter(a => couvre(a, d, matiere)).forEach(a => ids.add(a.materiel));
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

  return { MATIERES, DIAMETRES, BESOINS, KITS, TYPES_SITE, W_PAR_M2, besoin, kit, trouver, materielsPour, prixKit, puissanceBesoin, chaufferiePour, nombre };
});
