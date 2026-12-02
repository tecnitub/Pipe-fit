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
  const REMISE_LONGUE = { jours: 28, taux: 0.10 }; // −10 % dès 4 semaines
  const DUREE_MAX = 180;             // au-delà : sur devis
  const DELAI_MIN_JOURS = 1;         // retrait au plus tôt le lendemain de la réservation

  const CATEGORIES = [
    { id: 'tuyauterie', nom: 'Outillage tuyauterie', desc: 'Sertir, cintrer, fileter, couper, rainurer.' },
    { id: 'soudage', nom: 'Soudage', desc: 'Postes TIG, MMA et soudage orbital.' },
    { id: 'acces', nom: 'Élévation et accès', desc: 'Nacelles, échafaudages, lève-gaines.' },
    { id: 'percage', nom: 'Perçage et démolition', desc: 'Carotteuses, perforateurs.' },
    { id: 'mesure', nom: 'Essais et contrôle', desc: 'Épreuve, inspection, fluides frigorigènes.' },
    { id: 'energie', nom: 'Énergie', desc: 'Groupes électrogènes.' },
  ];

  // jour / weekend / semaine : € HT ; caution : € (non encaissée, restituée au retour) ; parc : nombre d'unités
  const MATERIELS = [
    { id: 'sertisseuse', cat: 'tuyauterie', nom: 'Sertisseuse électroportative 12–108 mm', jour: 45, weekend: 70, semaine: 180, caution: 1500, parc: 4, poids: 4.3,
      resume: 'Sertissage cuivre, inox et multicouche, sur batterie 18 V.',
      caracs: ['Diamètres : 12 à 54 mm (mâchoires) et 64 à 108 mm (chaînes)', 'Profils M, V et TH', '2 batteries 18 V 4 Ah + chargeur', 'Coffret de transport'],
      inclus: ['Mâchoires M 15, 18, 22, 28, 35, 42, 54', 'Chaînes 76,1 – 88,9 – 108'] },
    { id: 'cintreuse', cat: 'tuyauterie', nom: 'Cintreuse hydraulique 3/8" à 2"', jour: 35, weekend: 55, semaine: 140, caution: 800, parc: 3, poids: 32,
      resume: 'Cintrage à froid des tubes acier jusqu\'à 90°, pompe manuelle.',
      caracs: ['Tubes acier filetables 3/8" à 2"', 'Angle jusqu\'à 90°', 'Pompe hydraulique à main', 'Châssis sur roulettes'],
      inclus: ['6 formes de cintrage', 'Galets d\'appui'] },
    { id: 'filiere', cat: 'tuyauterie', nom: 'Filière électrique 1/2" à 2"', jour: 40, weekend: 60, semaine: 160, caution: 1200, parc: 2, poids: 12,
      resume: 'Filetage conique BSPT sur chantier, 1 700 W.',
      caracs: ['Filetage 1/2" à 2" (BSPT)', 'Moteur 1 700 W, 2 vitesses', 'Arrêt automatique en fin de filetage'],
      inclus: ['Têtes de filière 1/2" à 2"', 'Bras de réaction', 'Huile de coupe 1 L'] },
    { id: 'coupe-orbital', cat: 'tuyauterie', nom: 'Coupe-tube orbital inox 6–170 mm', jour: 55, weekend: 85, semaine: 220, caution: 2000, parc: 2, poids: 19,
      resume: 'Coupe d\'équerre sans bavure pour le soudage orbital.',
      caracs: ['Tubes inox, acier, cuivre : Ø 6 à 170 mm', 'Épaisseur jusqu\'à 8 mm', 'Coupe sans copeau ni échauffement'],
      inclus: ['Mâchoires de serrage', '2 lames inox'] },
    { id: 'rainureuse', cat: 'tuyauterie', nom: 'Rainureuse à galets 1" à 12"', jour: 60, weekend: 90, semaine: 240, caution: 2500, parc: 1, poids: 75,
      resume: 'Rainurage des tubes pour raccords à emboîtement (sprinkler, eau glacée).',
      caracs: ['Tubes acier 1" à 12", épaisseur std', 'Galets 1"–1½" et 2"–12"', 'Entraînement électrique 1 000 W'],
      inclus: ['Support de tube', 'Jauge de profondeur'] },
    { id: 'tig', cat: 'soudage', nom: 'Poste TIG 200 A AC/DC', jour: 50, weekend: 80, semaine: 200, caution: 1500, parc: 3, poids: 18,
      resume: 'Inverter TIG pulsé pour inox, acier et aluminium.',
      caracs: ['200 A à 35 %', 'Courant continu et alternatif, pulsé', 'Alimentation 230 V mono', 'Torche refroidie par gaz'],
      inclus: ['Torche 4 m', 'Câble de masse', 'Détendeur argon'], note: 'Bouteille d\'argon non fournie.' },
    { id: 'orbital', cat: 'soudage', nom: 'Soudage orbital TIG, tête fermée 6–76 mm', jour: 180, weekend: 280, semaine: 720, caution: 8000, parc: 1, poids: 42,
      resume: 'Soudures inox hygiéniques répétables, programmes mémorisés.',
      caracs: ['Tubes Ø 6 à 76,1 mm', 'Générateur programmable, impression des paramètres', 'Protection gazeuse intérieure (purge)'],
      inclus: ['2 têtes fermées (6–38 et 19–76)', 'Mors de serrage', 'Kit de purge'], formation: 'Prise en main de 2 h comprise (sur rendez-vous).' },
    { id: 'mma', cat: 'soudage', nom: 'Poste à électrodes 160 A', jour: 25, weekend: 40, semaine: 100, caution: 400, parc: 4, poids: 6,
      resume: 'Inverter léger pour électrodes rutile et basiques jusqu\'à 4 mm.',
      caracs: ['160 A à 35 %', 'Électrodes Ø 1,6 à 4 mm', 'Hot start, arc force, anti-collage'],
      inclus: ['Pince porte-électrode', 'Câble de masse', 'Masque de soudeur'] },
    { id: 'nacelle', cat: 'acces', nom: 'Nacelle ciseaux électrique 8 m', jour: 120, weekend: 180, semaine: 480, caution: 3000, parc: 2, poids: 1950, porteEngin: true,
      resume: 'Hauteur de travail 8 m, 230 kg, passe les portes standard.',
      caracs: ['Hauteur de travail 8 m, plancher 6 m', 'Charge 230 kg (2 personnes)', 'Largeur 0,81 m, roues non marquantes', 'Batteries + chargeur embarqué'],
      inclus: ['Plateau extensible 0,9 m'], caces: 'CACES R486 catégorie B (ou autorisation de conduite) obligatoire.' },
    { id: 'echafaudage', cat: 'acces', nom: 'Échafaudage roulant 6 m', jour: 40, weekend: 60, semaine: 150, caution: 600, parc: 3, poids: 210,
      resume: 'Aluminium, montage sans outil, conforme NF EN 1004.',
      caracs: ['Hauteur de travail 6 m', 'Plateau 2,5 × 0,75 m', 'Stabilisateurs et plinthes', 'Garde-corps de montage'],
      inclus: ['Notice de montage'], caces: 'Montage par une personne formée (recommandation R457).' },
    { id: 'leve-gaine', cat: 'acces', nom: 'Lève-gaine 5 m, 250 kg', jour: 45, weekend: 70, semaine: 180, caution: 800, parc: 2, poids: 95,
      resume: 'Pose de gaines, CTA en faux plafond, tuyauteries en hauteur.',
      caracs: ['Levée jusqu\'à 5 m', 'Charge 250 kg', 'Fourches réglables', 'Treuil à frein automatique'],
      inclus: ['Fourches longues'] },
    { id: 'carotteuse', cat: 'percage', nom: 'Carotteuse sur colonne Ø 20–250 mm', jour: 65, weekend: 95, semaine: 260, caution: 1500, parc: 2, poids: 24,
      resume: 'Carottage à eau dans le béton armé, traversées de dalles et voiles.',
      caracs: ['Ø 20 à 250 mm', 'Moteur 2 800 W, 3 vitesses', 'Colonne inclinable, fixation par cheville ou ventouse'],
      inclus: ['Réservoir d\'eau sous pression', 'Kit de fixation'], note: 'Couronnes diamantées facturées à l\'usure (0,80 € HT / cm de profondeur).' },
    { id: 'perforateur', cat: 'percage', nom: 'Perforateur-burineur SDS-max 8 kg', jour: 30, weekend: 45, semaine: 120, caution: 400, parc: 4, poids: 8,
      resume: 'Perçage jusqu\'à 45 mm et petits travaux de démolition.',
      caracs: ['Perçage béton 12 à 45 mm', 'Énergie de frappe 11 J', 'Anti-vibrations'],
      inclus: ['Coffret', 'Burin pointu et burin plat'] },
    { id: 'pompe-epreuve', cat: 'mesure', nom: 'Pompe d\'épreuve électrique 60 bar', jour: 30, weekend: 45, semaine: 120, caution: 500, parc: 3, poids: 15,
      resume: 'Épreuves hydrauliques des réseaux de chauffage, eau et sprinkler.',
      caracs: ['Jusqu\'à 60 bar', 'Débit 6 L/min', 'Bac 12 L', 'Manomètre glycérine Ø 100'],
      inclus: ['Flexible 1,5 m', 'Raccord 1/2"'], },
    { id: 'camera', cat: 'mesure', nom: 'Caméra d\'inspection 30 m', jour: 70, weekend: 100, semaine: 280, caution: 2500, parc: 1, poids: 11,
      resume: 'Inspection des canalisations Ø 40 à 150 mm, enregistrement vidéo.',
      caracs: ['Câble de poussée 30 m, compteur métrique', 'Tête autonivelante Ø 25 mm', 'Écran 7", enregistrement sur clé USB', 'Sonde de localisation 512 Hz'],
      inclus: ['Clé USB 32 Go', 'Patins de centrage'] },
    { id: 'recuperation', cat: 'mesure', nom: 'Station de récupération de fluide frigorigène', jour: 45, weekend: 70, semaine: 180, caution: 1200, parc: 2, poids: 13,
      resume: 'Récupération liquide et vapeur, tous fluides HFC et HFO usuels.',
      caracs: ['Compresseur sans huile', 'R32, R410A, R134a, R1234yf…', 'Arrêt automatique en fin de récupération'],
      inclus: ['Flexibles 1/4" avec vanne', 'Filtre déshydrateur'], caces: 'Attestation de capacité fluides frigorigènes demandée au retrait.' },
    { id: 'groupe', cat: 'energie', nom: 'Groupe électrogène 6 kVA', jour: 50, weekend: 75, semaine: 200, caution: 1000, parc: 2, poids: 88,
      resume: 'Essence, démarrage électrique, prises 230 V et 400 V.',
      caracs: ['6 kVA mono / 5,5 kVA tri', 'Autonomie 8 h à 75 %', 'Régulation AVR (outillage électronique)'],
      inclus: ['Plein fait au départ'], note: 'Carburant consommé refacturé au retour s\'il n\'est pas refait.' },
  ];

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

  const materiel = id => MATERIELS.find(m => m.id === id);
  const categorie = id => CATEGORIES.find(c => c.id === id);
  const arrondi = n => Math.round(n * 100) / 100;

  // Forfait week-end : retrait le vendredi après 16 h ou le samedi, retour le dimanche soir ou le lundi avant 9 h
  function estWeekend(debut, fin) {
    const j = ecart(debut, fin) + 1, a = jourSemaine(debut), b = jourSemaine(fin);
    return j <= 4 && (a === 5 || a === 6) && (b === 0 || b === 1);
  }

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
    if (j >= REMISE_LONGUE.jours) { montant *= 1 - REMISE_LONGUE.taux; formule += ` − ${REMISE_LONGUE.taux * 100} % longue durée`; }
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

  // Total d'une réservation. lignes : [{ materiel, qte, debut, fin }] ; options : { livraison, assurance }
  function totaliser(lignes, options = {}, ctx = {}) {
    if (!Array.isArray(lignes) || !lignes.length) throw new Error('Aucun matériel sélectionné');
    if (lignes.length > 30) throw new Error('30 lignes au plus par réservation');
    const out = lignes.map(l => {
      const m = materiel(l.materiel);
      if (!m) throw new Error('Matériel inconnu');
      const qte = Math.floor(+l.qte);
      if (!(qte >= 1 && qte <= m.parc)) throw new Error(`${m.nom} : quantité entre 1 et ${m.parc}`);
      controlerPeriode(l.debut, l.fin, ctx);
      const p = prixUnitaire(m, l.debut, l.fin);
      return { materiel: m.id, nom: m.nom, qte, debut: l.debut, fin: l.fin, jours: p.jours, formule: p.formule,
        unitaire: p.montant, montant: arrondi(p.montant * qte), caution: m.caution * qte };
    });
    const location = arrondi(out.reduce((s, l) => s + l.montant, 0));
    const liv = LIVRAISONS.find(z => z.id === options.livraison) || LIVRAISONS[0];
    const porteEngin = liv.id !== 'agence' && out.some(l => materiel(l.materiel).porteEngin) ? PORTE_ENGIN : 0;
    const assurance = options.assurance ? arrondi(location * ASSURANCE) : 0;
    const ht = arrondi(location + liv.prix + porteEngin + assurance);
    const tva = arrondi(ht * TVA);
    return { lignes: out, location, livraison: { id: liv.id, nom: liv.nom, prix: liv.prix }, porteEngin, assurance: !!options.assurance,
      montantAssurance: assurance, ht, tva, ttc: arrondi(ht + tva), caution: out.reduce((s, l) => s + l.caution, 0) };
  }

  const euros = n => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const dateCourte = s => { const d = enDate(s); return d ? `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}` : ''; };

  return { TVA, ASSURANCE, REMISE_LONGUE, DUREE_MAX, PORTE_ENGIN, CATEGORIES, MATERIELS, LIVRAISONS, STATUTS, STATUTS_BLOQUANTS,
    materiel, categorie, enDate, ajouterJours, ecart, jourSemaine, aujourdhui, estWeekend, prixUnitaire, controlerPeriode,
    occupation, disponibles, calendrier, totaliser, euros, dateCourte, MOIS, JOURS };
});
