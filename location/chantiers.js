// Tecniloc : assistant « J'ai un chantier ». Le client décrit son chantier (type, diamètre, matière, nombre de raccords
// ou de soudures…) ; l'assistant propose le lot de matériel, une durée conseillée et une estimation des consommables
// (prix du catalogue, champ « conso »). Partagé par le site, la démonstration et le serveur (contrôle des consommables
// joints à une réservation). Règles d'estimation volontairement simples : des ordres de grandeur, affichés au client.
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./catalogue'), require('./besoins'));
  else racine.Chantiers = fabrique(racine.Catalogue, racine.Besoins);
})(typeof self !== 'undefined' ? self : this, function (C, B) {
  'use strict';

  const plafond = Math.ceil;
  const v2 = x => String(Math.round(x * 100) / 100).replace('.', ',');
  const mat = (ids, defaut) => ({ cle: 'mat', type: 'choix', label: 'Matière', options: B.MATIERES.filter(m => ids.includes(m.id)).map(m => ({ id: m.id, nom: m.nom })), defaut });
  const diam = (defaut, label = 'Ø extérieur du tube (mm)') => ({ cle: 'd', type: 'nombre', label, liste: 'diametres', defaut, min: 6, max: 400 });
  const nb = (cle, label, defaut, max = 5000, aide = '') => ({ cle, type: 'nombre', label, defaut, min: 1, max, entier: true, aide });
  const equipes = { cle: 'equipes', type: 'nombre', label: 'Équipes en même temps', defaut: 1, min: 1, max: 4, entier: true, aide: 'Une machine par équipe, dans la limite du parc' };
  const choisir = (idBesoin, v) => B.trouver(idBesoin, v).ok;

  // Chaque chantier : questions, puis calcul(v) → { lignes [{ materiel, qte, pourquoi }], conso [{ materiel, motif, qte, regle }], jours, cadence, conseils }
  // motif : début du nom du consommable dans le catalogue ; qte des consommables « par jour » calculée avec v.jours (durée réservée).
  const CHANTIERS = [
    { id: 'sertissage', titre: 'Réseau serti', desc: 'Cuivre, inox, acier électro-zingué, multicouche ou PER : sertisseuse, pinces, coupe-tube et épreuve.', picto: 'sertisseuse',
      questions: [mat(['cuivre', 'inox', 'acier', 'multicouche', 'per'], 'cuivre'), diam(28, 'Plus gros Ø du réseau (mm)'), nb('raccords', 'Nombre de raccords à sertir', 120),
        equipes, { cle: 'epreuve', type: 'case', label: 'Épreuve du réseau avec courbe de pression (PV)', defaut: true }],
      calcul(v) {
        const r = { lignes: [], conso: [], conseils: [] };
        const s = choisir('sertir', { d: v.d, mat: v.mat })[0];
        if (s) {
          r.lignes.push({ materiel: 'sertisseuse', qte: v.equipes, pourquoi: 'Sertisseuse à batterie, 2 batteries fournies' });
          if (s.avec) r.lignes.push({ materiel: s.avec.id, qte: v.equipes, pourquoi: `Pinces pour Ø ${v2(v.d)} mm en ${nomMatiere(v.mat)}` });
          else r.conseils.push(s.manque || 'Pince pour ce diamètre : nous consulter.');
        } else r.conseils.push(`Pas de pince au Ø ${v2(v.d)} mm en ${nomMatiere(v.mat)} dans notre parc : appelez l'agence.`);
        const coupes = v.raccords; // une coupe donne deux extrémités, un raccord en reçoit deux en moyenne
        if (v.d <= 108) {
          r.lignes.push({ materiel: 'cento', qte: 1, pourquoi: 'Coupe d\'équerre sans bavure avant sertissage' });
          const [motif, vie] = ['multicouche', 'per'].includes(v.mat) ? ['Molette de coupe V', 800] : v.mat === 'cuivre' ? ['Molette de coupe Cu-INOX', 500] : ['Molette de coupe Cu-INOX', 200];
          const n = plafond(coupes / vie) - 1;
          if (n > 0) r.conso.push({ materiel: 'cento', motif, qte: n, regle: `≈ ${coupes} coupes, une molette tient environ ${vie} coupes (1 fournie)` });
        }
        if (v.epreuve) epreuve(r, 1);
        r.cadence = 150; r.jours = plafond(v.raccords / (150 * enParc('sertisseuse', v.equipes))) + (v.epreuve ? 1 : 0);
        r.unite = 'raccords par jour et par équipe';
        return r;
      } },
    { id: 'tuyauterie-soudee', titre: 'Tuyauterie soudée TIG', desc: 'Acier ou inox : coupe orbitale, chanfrein, poste TIG, argon, baguettes et électrodes.', picto: 'tig',
      questions: [mat(['acier', 'inox'], 'inox'), diam(60.3), { cle: 'ep', type: 'nombre', label: 'Épaisseur du tube (mm)', defaut: 2.77, min: 0.5, max: 12 },
        nb('soudures', 'Nombre de soudures bout à bout', 40, 2000), equipes],
      calcul(v) {
        const r = { lignes: [], conso: [], conseils: [] };
        const coupe = choisir('couper', { d: v.d, mat: v.mat }).map(x => x.materiel.id);
        const orbitale = coupe.find(id => id.startsWith('coupe-orbitale'));
        const coupes = v.soudures;
        if (orbitale) {
          r.lignes.push({ materiel: orbitale, qte: 1, pourquoi: 'Coupe d\'équerre à froid, sans déformation ni copeaux chauds' });
          const vie = v.mat === 'inox' ? 40 : 80, n = plafond(coupes / vie) - 1;
          if (n > 0) r.conso.push({ materiel: orbitale, motif: v.mat === 'inox' && v.ep > 3 ? 'Lame scie HSS-Co' : 'Lame scie HSS pour', qte: n, regle: `≈ ${coupes} coupes, une lame tient environ ${vie} coupes en ${nomMatiere(v.mat)} (1 montée)` });
          if (v.ep >= 2.5) r.lignes.push({ materiel: 'chanfrein-orbital', qte: 1, pourquoi: `Chanfrein sur le même cercle que la coupe (épaisseur ${v2(v.ep)} mm)` });
        } else if (coupe.includes('cento')) {
          r.lignes.push({ materiel: 'cento', qte: 1, pourquoi: 'Coupe à molette des petits diamètres' });
          if (v.ep >= 2.5) { const ch = choisir('preparer', { d: v.d, mat: v.mat }).find(x => x.materiel.id.startsWith('chanfreineuse')); if (ch) r.lignes.push({ materiel: ch.materiel.id, qte: 1, pourquoi: 'Chanfrein avant soudure' }); }
        } else r.conseils.push(`Coupe au Ø ${v2(v.d)} mm : nous consulter.`);
        if (v.ep > 6) r.conseils.push('Au-delà de 6 mm d\'épaisseur, le TIG devient lent : pensez au poste électrode (MMA) pour le remplissage.');
        r.lignes.push({ materiel: 'tig', qte: v.equipes, pourquoi: 'Poste TIG avec torche et détendeur argon' });
        r.lignes.push({ materiel: 'affuteuse', qte: 1, pourquoi: 'Affûtage régulier des électrodes tungstène' });
        // Métal d'apport : section du chanfrein en V + surépaisseur ≈ 1,2 × e², densité 7,9, 30 % de pertes
        const passes = Math.max(1, plafond(v.ep / 3));
        const kg = v.soudures * Math.PI * v.d * 1.2 * v.ep * v.ep * 7.9e-6 * 1.3;
        r.conso.push({ materiel: 'tig', motif: v.mat === 'inox' ? 'Baguette d\'apport inox' : 'Baguette d\'apport acier', qte: Math.max(1, plafond(kg)), regle: `≈ ${v2(kg)} kg : section de soudure ≈ 1,2 × e², 30 % de chutes` });
        r.conso.push({ materiel: 'tig', motif: 'Électrode tungstène', qte: Math.max(2, plafond(v.soudures / 15)), regle: 'Une électrode pour 15 soudures environ (casse, contamination)' });
        r.conso.push({ materiel: 'tig', motif: 'Buse céramique', qte: Math.max(1, plafond(v.soudures / 60)), regle: 'Une buse pour 60 soudures' });
        // Argon : 10 L/min, avance 60 mm/min par passe, pré et post-gaz (+ 30 %), protection envers en inox (≈ 20 L par soudure)
        const litres = v.soudures * (10 * (Math.PI * v.d / 60) * passes * 1.3 + (v.mat === 'inox' ? 20 : 0));
        r.conso.push({ materiel: 'tig', motif: 'Argon : gaz consommé', qte: Math.max(1, plafond(litres / 1000)), regle: `≈ ${v2(litres / 1000)} m³ : 10 L/min, ${passes} passe${passes > 1 ? 's' : ''}${v.mat === 'inox' ? ', protection envers' : ''}` });
        r.conso.push({ materiel: 'tig', motif: 'Bouteille d\'argon', qte: (v.jours || 1) * enParc('tig', v.equipes), parJour: true, regle: 'Location de la bouteille, par jour et par poste' });
        if (litres / 1000 > 11 * v.equipes) r.conseils.push(`Prévoyez ${plafond(litres / 11000)} bouteilles de 11 m³ sur la durée du chantier : nous les échangeons sur appel.`);
        const parJour = v.d <= 60.3 ? 12 : v.d <= 114.3 ? 6 : v.d <= 219.1 ? 3 : 2;
        r.cadence = parJour; r.unite = 'soudures par jour et par soudeur';
        r.jours = plafond(v.soudures / (parJour * enParc('tig', v.equipes)));
        return r;
      } },
    { id: 'acier-filete', titre: 'Réseau acier fileté', desc: 'Tube gaz ½" à 4" : coupe, filetage, cintrage, huile de coupe et étanchéité.', picto: 'filiere',
      questions: [diam(33.7, 'Plus gros Ø du réseau (mm)'), nb('filetages', 'Nombre de filetages', 80, 3000), { cle: 'cintrages', type: 'nombre', label: 'Nombre de cintrages', defaut: 0, min: 0, max: 1000, entier: true }],
      calcul(v) {
        const r = { lignes: [], conso: [], conseils: [] };
        const f = choisir('fileter', { d: v.d }).map(x => x.materiel.id);
        const machine = v.d > 60.3 || v.filetages > 150 ? (f.includes('fileteuse-300') ? 'fileteuse-300' : null) : f.includes('filiere') ? 'filiere' : f.includes('fileteuse-300') ? 'fileteuse-300' : null;
        if (machine) r.lignes.push({ materiel: machine, qte: 1, pourquoi: machine === 'filiere' ? 'Filière électrique ½" à 2", têtes fournies' : `Machine à fileter${v.filetages > 150 ? ' pour une série de filetages' : ''}` });
        else r.conseils.push(`Filetage au Ø ${v2(v.d)} mm : nous consulter.`);
        if (v.d <= 115) r.lignes.push({ materiel: 'cento', qte: 1, pourquoi: 'Coupe d\'équerre, sans bavure, à sec' });
        if (v.cintrages) { if (f.includes('cintreuse')) r.lignes.push({ materiel: 'cintreuse', qte: 1, pourquoi: 'Cintrage du tube acier' }); else r.conseils.push('Cintrage à ce diamètre : nous consulter.'); }
        const litres = v.filetages * (v.d <= 33.7 ? 0.01 : v.d <= 60.3 ? 0.02 : 0.04);
        if (machine) {
          if (litres > 3 || machine === 'fileteuse-300') r.conso.push({ materiel: machine, motif: 'Huile de coupe, bidon 5 L', qte: Math.max(1, plafond(litres / 5)), regle: `≈ ${v2(litres)} L d'huile` });
          else r.conso.push({ materiel: machine, motif: 'Huile de coupe minérale, bidon 1 L', qte: Math.max(1, plafond(litres)), regle: `≈ ${v2(litres)} L d'huile (10 à 40 mL par filetage selon le Ø)` });
          r.conso.push({ materiel: machine, motif: 'Pâte d\'étanchéité', qte: Math.max(1, plafond(v.filetages / 60)), regle: 'Un lot pour 60 filetages environ' });
        }
        r.cadence = 60; r.unite = 'filetages par jour';
        r.jours = plafond(v.filetages / 60);
        return r;
      } },
    { id: 'vanne-sans-vidange', titre: 'Changer une vanne sans vidanger', desc: 'Bouchon de glace jusqu\'au Ø 60 : le réseau reste en eau.', picto: 'frigo',
      questions: [mat(['cuivre', 'acier', 'inox', 'multicouche', 'pe'], 'acier'), diam(42.4), nb('vannes', 'Nombre de vannes à changer', 2, 200)],
      calcul(v) {
        const r = { lignes: [], conso: [], conseils: [] };
        if (choisir('geler', { d: v.d, mat: v.mat }).length) {
          r.lignes.push({ materiel: 'frigo', qte: 1, pourquoi: 'Congélation du tube de part et d\'autre de la vanne' });
          if (v.d < 15) r.conso.push({ materiel: 'frigo', motif: 'Adaptateurs ⅛"', qte: 1, regle: 'Têtes de 15 mm fournies : adaptateurs nécessaires en dessous' });
          r.conseils.push('Comptez 10 à 20 minutes de congélation par bouchon ; circulateurs arrêtés, eau du réseau sous 25 °C.');
        } else r.conseils.push(`Bouchon de glace au Ø ${v2(v.d)} mm : impossible avec notre appareil (Ø 10 à 60). Nous consulter.`);
        r.cadence = 4; r.unite = 'vannes par jour';
        r.jours = plafond(v.vannes / 4);
        return r;
      } },
    { id: 'plastique', titre: 'Réseau PE ou PP-R soudé', desc: 'Polyfusion, électrofusion ou bout à bout : la machine selon le Ø et le procédé.', picto: 'electrofusion',
      questions: [mat(['pe', 'pp'], 'pe'), diam(63), { cle: 'procede', type: 'choix', label: 'Procédé', defaut: 'electrofusion', options: [
        { id: 'polyfuseur', nom: 'Polyfusion (emboîture)' }, { id: 'electrofusion', nom: 'Électrofusion (manchons)' }, { id: 'bout-a-bout', nom: 'Bout à bout (miroir)' }] },
      nb('soudures', 'Nombre de soudures', 60, 3000)],
      calcul(v) {
        const r = { lignes: [], conso: [], conseils: [] };
        const ok = choisir('souder-plastique', { d: v.d, mat: v.mat }).map(x => x.materiel.id);
        if (ok.includes(v.procede)) r.lignes.push({ materiel: v.procede, qte: 1, pourquoi: `Soudage ${v.procede === 'polyfuseur' ? 'par polyfusion' : v.procede === 'electrofusion' ? 'par électrofusion' : 'bout à bout'} au Ø ${v2(v.d)} mm` });
        else r.conseils.push(`Ce procédé ne convient pas au Ø ${v2(v.d)} mm en ${nomMatiere(v.mat)}${ok.length ? ` : choisissez ${ok.map(id => C.materiel(id).nom.split(' ')[0].toLowerCase()).join(' ou ')}` : ''}.`);
        if (v.d <= 110) r.lignes.push({ materiel: 'cento', qte: 1, pourquoi: 'Coupe d\'équerre (molette V pour plastique)' });
        if (ok.includes(v.procede)) {
          const motif = v.procede === 'polyfuseur' ? 'Lingettes de nettoyage' : v.procede === 'electrofusion' ? 'Lingettes de dégraissage' : 'Lingettes de nettoyage du miroir';
          r.conso.push({ materiel: v.procede, motif, qte: Math.max(1, plafond(v.soudures / 100)), regle: 'Une boîte pour 100 soudures' });
          if (v.procede === 'electrofusion') r.conso.push({ materiel: 'electrofusion', motif: 'Racleur de tube PE', qte: v.jours || 1, parJour: true, regle: 'Grattage obligatoire avant électrofusion, location par jour' });
        }
        const parJour = v.procede === 'bout-a-bout' ? 15 : v.procede === 'electrofusion' ? 30 : 60;
        r.cadence = parJour; r.unite = 'soudures par jour';
        r.jours = plafond(v.soudures / parJour);
        return r;
      } },
    { id: 'epreuve', titre: 'Épreuve de réseau avec PV', desc: 'Pompe d\'épreuve et manomètre enregistreur : la courbe de pression pour le PV.', picto: 'pompe-epreuve',
      questions: [{ cle: 'p', type: 'nombre', label: 'Pression d\'essai (bar)', defaut: 10, min: 1, max: 100 }, nb('reseaux', 'Nombre de réseaux à éprouver', 1, 50),
        { cle: 'pv', type: 'case', label: 'Rapport d\'épreuve édité par l\'agence', defaut: true }],
      calcul(v) {
        const r = { lignes: [], conso: [], conseils: [] };
        if (v.p > 40) r.conseils.push('Au-delà de 40 bar : nous consulter (pompe d\'épreuve haute pression).');
        else epreuve(r, v.reseaux, v.pv);
        r.cadence = 2; r.unite = 'réseaux par jour (essai de 2 h minimum)';
        r.jours = plafond(v.reseaux / 2);
        return r;
      } },
    { id: 'equilibrage-air', titre: 'Mesure et équilibrage aéraulique', desc: 'Débits bouche par bouche et sur gaine, pour le relevé du DOE.', picto: 'mesure', prestation: 'equilibrage-aeraulique',
      questions: [nb('bouches', 'Nombre de bouches', 60, 3000), { cle: 'cta', type: 'case', label: 'Mesures sur gaine ou CTA (pression, vitesse)', defaut: true }],
      calcul(v) {
        const r = { lignes: [{ materiel: 'balometre', qte: 1, pourquoi: 'Débit directement à la bouche, certificat d\'étalonnage' }], conso: [], conseils: [] };
        if (v.cta) r.lignes.push({ materiel: 'valise-aeraulique', qte: 1, pourquoi: 'Pression, vitesse au tube de Pitot et à l\'hélice sur les gaines' });
        r.conso.push({ materiel: 'balometre', motif: 'Piles alcalines', qte: Math.max(1, plafond(v.bouches / 300)), regle: 'Un jeu de piles pour 300 mesures environ' });
        r.cadence = 50; r.unite = 'bouches par jour (mesure et réglage)';
        r.jours = plafond(v.bouches / 50);
        return r;
      } },
    { id: 'equilibrage-eau', titre: 'Équilibrage hydraulique', desc: 'Réglage des vannes d\'équilibrage et contrôle des débits par ultrasons.', picto: 'mesure', prestation: 'equilibrage-hydraulique',
      questions: [nb('vannes', 'Nombre de vannes d\'équilibrage', 20, 1000), { cle: 'ultrasons', type: 'case', label: 'Contrôle des débits sans vanne de mesure (ultrasons)', defaut: false }],
      calcul(v) {
        const r = { lignes: [{ materiel: 'ta-scope', qte: 1, pourquoi: 'Mesure et réglage vanne par vanne, bibliothèque de vannes intégrée' }], conso: [], conseils: [] };
        if (v.ultrasons) {
          r.lignes.push({ materiel: 'debitmetre', qte: 1, pourquoi: 'Débit mesuré de l\'extérieur du tube, sans couper le réseau' });
          r.conso.push({ materiel: 'debitmetre', motif: 'Gel de couplage', qte: 1, regle: 'Un tube pour environ 50 points de mesure' });
        }
        r.cadence = 25; r.unite = 'vannes par jour';
        r.jours = plafond(v.vannes / 25);
        return r;
      } },
    { id: 'desembouage', titre: 'Désembouage de chauffage', desc: 'Radiateurs ou plancher chauffant : machine à impulsions et additifs.', picto: 'desembouage', prestation: 'desembouage',
      questions: [{ cle: 'emetteur', type: 'choix', label: 'Émetteurs', defaut: 'radiateur', options: [{ id: 'radiateur', nom: 'Radiateurs' }, { id: 'plancher', nom: 'Plancher chauffant' }] },
        nb('circuits', 'Nombre de radiateurs ou de boucles', 10, 500)],
      calcul(v) {
        const r = { lignes: [{ materiel: 'desembouage', qte: 1, pourquoi: 'Désembouage par impulsions air / eau' }], conso: [], conseils: ['Additifs facultatifs, prix sur demande : à confirmer avec l\'agence.'] };
        r.conso.push({ materiel: 'desembouage', motif: v.emetteur === 'plancher' ? 'Désembouant Virafal pour plancher' : 'Désembouant Virafal pour radiateur', qte: Math.max(1, plafond(v.circuits / 10)), regle: 'Un litre pour 10 radiateurs ou boucles environ' });
        r.conso.push({ materiel: 'desembouage', motif: 'Protecteur Virafal', qte: Math.max(1, plafond(v.circuits / 10)), regle: 'Un litre pour 10 radiateurs ou boucles environ' });
        r.cadence = v.emetteur === 'plancher' ? 6 : 12; r.unite = `${v.emetteur === 'plancher' ? 'boucles' : 'radiateurs'} par jour`;
        r.jours = plafond(v.circuits / r.cadence);
        return r;
      } },
  ];
  function epreuve(r, reseaux, pv = true) {
    r.lignes.push({ materiel: 'pompe-epreuve', qte: 1, pourquoi: 'Mise en pression jusqu\'à 40 bar' });
    r.lignes.push({ materiel: 'enregistreur-pression', qte: 1, pourquoi: 'Courbe de pression enregistrée, preuve pour le PV' });
    r.conso.push({ materiel: 'pompe-epreuve', motif: 'Raccord d\'adaptation', qte: 1, regle: 'Raccordement au réseau (flexible ½" fourni)' });
    if (pv) r.conso.push({ materiel: 'enregistreur-pression', motif: 'Édition du rapport', qte: reseaux, regle: 'Un rapport par réseau éprouvé' });
  }
  // Équipes réellement équipées : une machine par équipe, dans la limite du parc
  const enParc = (id, n) => Math.max(1, Math.min(n, C.materiel(id).parc));
  const nomMatiere = id => ((B.MATIERES.find(m => m.id === id) || {}).nom || id).toLowerCase();

  const chantier = id => CHANTIERS.find(c => c.id === id) || null;
  // Valeurs saisies (objet ou URLSearchParams), bornées ; défauts pour les champs absents
  function valeurs(c, source = {}) {
    const get = k => (typeof source.get === 'function' ? source.get(k) : source[k]);
    const v = {};
    for (const q of c.questions) {
      const x = get(q.cle);
      if (q.type === 'case') v[q.cle] = x == null || x === '' ? q.defaut : x === true || x === 'on' || x === 'true' || x === '1';
      else if (q.type === 'choix') v[q.cle] = q.options.some(o => o.id === x) ? x : q.defaut;
      else {
        let n = B.nombre(x);
        if (n == null) n = x === 0 || x === '0' ? 0 : q.defaut;
        n = Math.min(q.max, Math.max(q.min, n));
        v[q.cle] = q.entier ? Math.round(n) : n;
      }
    }
    return v;
  }
  // Consommable du catalogue désigné par le début de son nom
  function consommable(idMateriel, motif) {
    const m = C.materiel(idMateriel);
    return m && (m.conso || []).find(x => x.nom.startsWith(motif));
  }
  // Estimation complète : lot de matériel (quantités bornées au parc), consommables chiffrés, durée conseillée.
  // jours : durée de location choisie (consommables à la journée) ; sinon la durée conseillée.
  function estimer(id, source = {}, jours) {
    const c = chantier(id);
    if (!c) return null;
    const v = valeurs(c, source);
    const conseillee = Math.max(1, c.calcul({ ...v, jours: 1 }).jours || 1);
    v.jours = jours > 0 ? Math.round(jours) : conseillee;
    const r = c.calcul(v);
    const lignes = [];
    for (const l of r.lignes) {
      const m = C.materiel(l.materiel);
      if (!m) continue;
      const deja = lignes.find(x => x.materiel === m.id);
      if (deja) { deja.qte = Math.min(m.parc, deja.qte + l.qte); continue; }
      const qte = Math.min(m.parc, l.qte);
      if (qte < l.qte) r.conseils.push(`${m.nom} : ${m.parc} au parc, ${l.qte} demandés : nous consulter pour les autres équipes.`);
      lignes.push({ materiel: m.id, qte, pourquoi: l.pourquoi });
    }
    const consommables = r.conso.map(x => {
      const k = consommable(x.materiel, x.motif);
      return k && lignes.some(l => l.materiel === x.materiel) ? { materiel: x.materiel, nom: k.nom, unite: k.unite, prix: k.prix, qte: x.qte, montant: Math.round(k.prix * x.qte * 100) / 100, regle: x.regle, ...(x.parJour ? { parJour: true } : {}) } : null;
    }).filter(Boolean);
    return { chantier: c.id, titre: c.titre, valeurs: v, lignes, consommables, totalConso: Math.round(consommables.reduce((s, x) => s + x.montant, 0) * 100) / 100,
      surDevis: consommables.filter(x => !x.prix).length, joursConseilles: conseillee, cadence: r.cadence, unite: r.unite, conseils: r.conseils, prestation: c.prestation || null };
  }

  // Consommables joints à une réservation : chaque ligne doit être un consommable d'un matériel réservé ; prix repris du catalogue.
  // Estimation seulement : facturés au réel au retour, ils ne s'ajoutent pas au total de la location.
  function controler(liste, lignes) {
    const ids = new Set((lignes || []).map(l => l.materiel));
    const r = [];
    for (const x of (Array.isArray(liste) ? liste : []).slice(0, 40)) {
      const idm = String(x && x.materiel || '').slice(0, 40), nom = String(x && x.nom || '').slice(0, 200);
      const k = ids.has(idm) && (C.materiel(idm).conso || []).find(c => c.nom === nom);
      const qte = Math.floor(+(x && x.qte));
      if (!k || !(qte >= 1 && qte <= 1000)) continue;
      const deja = r.find(y => y.materiel === idm && y.nom === nom);
      if (deja) { deja.qte = Math.min(1000, deja.qte + qte); deja.montant = Math.round(k.prix * deja.qte * 100) / 100; continue; }
      r.push({ materiel: idm, nom, unite: k.unite, prix: k.prix, qte, montant: Math.round(k.prix * qte * 100) / 100 });
    }
    return r;
  }
  const totalConso = l => Math.round((l || []).reduce((s, x) => s + x.montant, 0) * 100) / 100;

  return { CHANTIERS, chantier, valeurs, estimer, consommable, controler, totalConso };
});
