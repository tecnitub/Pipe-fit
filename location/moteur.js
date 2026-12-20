// Règles de gestion des réservations, sans stockage : partagées par le serveur (SQLite) et la démonstration (stockage de l'appareil).
// Toutes les données reçues du navigateur sont filtrées ici ; prix et disponibilités sont recalculés avec le catalogue.
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./catalogue'), require('./besoins'), require('./services'), require('./chantiers'));
  else racine.Moteur = fabrique(racine.Catalogue, racine.Besoins, racine.Services, racine.Chantiers);
})(typeof self !== 'undefined' ? self : this, function (C, B, S, K) {
  'use strict';

  const erreur = (message, status = 400) => Object.assign(new Error(message), { status });
  const texte = (v, max = 200) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  const emailValide = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

  function client(c = {}) {
    const r = { societe: texte(c.societe, 120), siret: texte(c.siret, 20).replace(/\s/g, ''), nom: texte(c.nom, 100), email: texte(c.email, 160).toLowerCase(),
      tel: texte(c.tel, 30), adresse: texte(c.adresse, 200), cp: texte(c.cp, 10), ville: texte(c.ville, 80) };
    if (!r.nom) throw erreur('Nom obligatoire');
    if (!emailValide(r.email)) throw erreur('Adresse e-mail invalide');
    if (!/^[\d +().-]{10,}$/.test(r.tel)) throw erreur('Téléphone obligatoire (nous appelons la veille du retrait)');
    if (r.siret && !/^\d{14}$/.test(r.siret)) throw erreur('Le SIRET comporte 14 chiffres');
    return r;
  }
  function livraison(l = {}) {
    const zone = C.LIVRAISONS.some(z => z.id === l.zone) ? l.zone : 'agence';
    const r = { zone, adresse: texte(l.adresse, 200), cp: texte(l.cp, 10), ville: texte(l.ville, 80), contact: texte(l.contact, 100), creneau: texte(l.creneau, 100) };
    if (zone !== 'agence' && (!r.adresse || !/^\d{5}$/.test(r.cp) || !r.ville)) throw erreur('Adresse du chantier incomplète (code postal à 5 chiffres)');
    return r;
  }
  const ligne = (l = {}) => ({ materiel: texte(l.materiel, 40), qte: Math.floor(+l.qte) || 0, debut: texte(l.debut, 10), fin: texte(l.fin, 10) });

  // Vérifie que chaque matériel a assez d'unités libres sur sa période, en comptant aussi les autres lignes de la même demande
  function verifierDisponibilite(lignes, reservations, blocages, ignorer) {
    const parMateriel = {};
    lignes.forEach(l => (parMateriel[l.materiel] = parMateriel[l.materiel] || []).push(l));
    for (const [id, ls] of Object.entries(parMateriel)) {
      const m = C.materiel(id);
      const debut = ls.reduce((a, l) => (l.debut < a ? l.debut : a), ls[0].debut), fin = ls.reduce((a, l) => (l.fin > a ? l.fin : a), ls[0].fin);
      const occ = C.occupation(id, debut, fin, reservations, blocages, ignorer);
      ls.forEach(l => { for (let s = l.debut; s <= l.fin; s = C.ajouterJours(s, 1)) occ[s] += l.qte; });
      const pire = Object.entries(occ).find(([, n]) => n > m.parc);
      if (pire) {
        const libres = C.disponibles(id, debut, fin, reservations, blocages, ignorer);
        throw erreur(`${m.nom} : ${libres ? `${libres} disponible${libres > 1 ? 's' : ''} seulement` : 'plus disponible'} le ${C.dateCourte(pire[0])} : changez les dates ou la quantité.`, 409);
      }
    }
  }

  // Compte professionnel ouvert pour cette adresse e-mail (demande « compte-pro » acceptée par l'agence avec une remise).
  // comptes : le compte du client connecté à l'espace pro (aucun sinon) : la remise n'est jamais accordée sur la seule adresse e-mail.
  const comptePour = (email, comptes = []) => comptes.find(c => c.email === email) || null;
  function comptesPro(demandes = []) {
    return demandes.filter(d => d.type === 'compte-pro' && d.statut === 'acceptee' && d.remise > 0 && d.email)
      .map(d => ({ email: d.email, societe: d.societe, remise: d.remise, numero: d.numero, mensuelle: !!(d.details && d.details.mensuelle) }));
  }

  // Nouvelle demande de réservation (statut « demande », confirmée ensuite par l'agence)
  function creer(b, { reservations = [], blocages = [], comptes = [], numero, maintenant = new Date().toISOString(), aujourdhui = C.aujourdhui() }) {
    const cl = client(b.client), liv = livraison(b.livraison);
    if (!b.cgl) throw erreur('Acceptez les conditions générales de location');
    const assurance = !!b.assurance;
    if (!assurance && !b.attestation) throw erreur('Sans la garantie casse-vol, une attestation d\'assurance est demandée au retrait : cochez la case correspondante');
    const lignes = (Array.isArray(b.lignes) ? b.lignes : []).slice(0, 30).map(ligne);
    const compte = comptePour(cl.email, comptes);
    let total;
    try { total = C.totaliser(lignes, { livraison: liv.zone, assurance, remisePro: compte ? compte.remise : 0 }, { aujourdhuiIso: aujourdhui }); } catch (e) { throw erreur(e.message); }
    verifierDisponibilite(total.lignes, reservations, blocages);
    // Consommables estimés par l'assistant chantier : préparés par l'agence, facturés au réel au retour (hors total)
    const conso = K.controler(b.consommables, total.lignes);
    return { numero, statut: 'demande', created_at: maintenant, updated_at: maintenant, client: cl,
      ...(conso.length ? { consommables: conso, consommablesEstimes: K.totalConso(conso) } : {}),
      reference: texte(b.reference, 60), chantier: texte(b.chantier, 120), message: texte(b.message, 2000),
      ...(b.certificats ? { certificats: true } : {}),
      ...(compte ? { comptePro: { societe: compte.societe, remise: compte.remise, mensuelle: compte.mensuelle, numero: compte.numero } } : {}),
      ...total, livraison: { ...liv, nom: total.livraison.nom }, livraisonPrix: total.livraison.prix,
      historique: [{ statut: 'demande', date: maintenant }] };
  }

  // Ce que le client voit dans le suivi (sans les notes internes)
  const vueClient = r => ({ numero: r.numero, statut: r.statut, libelle: C.STATUTS[r.statut], created_at: r.created_at, historique: r.historique,
    lignes: r.lignes.map(l => ({ nom: l.nom, qte: l.qte, debut: l.debut, fin: l.fin, jours: l.jours, montant: l.montant })),
    livraison: { nom: r.livraison.nom, ville: r.livraison.ville }, ht: r.ht, ttc: r.ttc, caution: r.caution,
    ...(r.remisePro ? { remisePro: r.remisePro } : {}),
    ...(r.consommables ? { consommables: r.consommables, consommablesEstimes: r.consommablesEstimes } : {}),
    annulable: ['demande', 'confirmee'].includes(r.statut) && r.lignes.every(l => l.debut > C.aujourdhui()) });

  function annulerParClient(r, maintenant = new Date().toISOString()) {
    if (!vueClient(r).annulable) throw erreur('Cette réservation ne peut plus être annulée en ligne : appelez l\'agence');
    r.statut = 'annulee'; r.updated_at = maintenant;
    r.historique.push({ statut: 'annulee', date: maintenant, par: 'client' });
    return r;
  }

  // Modifications de l'agence : statut, prolongation d'une ligne, état au retour, note interne
  function modifierAdmin(r, b, { reservations = [], blocages = [], maintenant = new Date().toISOString() }) {
    if (b.statut != null && b.statut !== r.statut) {
      if (!C.STATUTS[b.statut]) throw erreur('Statut inconnu');
      if (C.STATUTS_BLOQUANTS.includes(b.statut) && !C.STATUTS_BLOQUANTS.includes(r.statut)) verifierDisponibilite(r.lignes, reservations, blocages, r.numero);
      r.statut = b.statut;
      r.historique.push({ statut: b.statut, date: maintenant, par: 'agence' });
    }
    if (b.prolonger) {
      const i = Math.floor(+b.prolonger.index), l = r.lignes[i], fin = texte(b.prolonger.fin, 10);
      if (!l) throw erreur('Ligne introuvable');
      if (!C.enDate(fin) || fin <= l.fin) throw erreur('La nouvelle date de retour doit suivre la date actuelle');
      const lignes = r.lignes.map((x, j) => ({ materiel: x.materiel, qte: x.qte, debut: x.debut, fin: j === i ? fin : x.fin }));
      verifierDisponibilite([lignes[i]], reservations, blocages, r.numero);
      let t;
      try { t = C.totaliser(lignes, { livraison: r.livraison.zone, assurance: r.assurance, remisePro: r.remisePro ? r.remisePro.taux : 0 }, { admin: true }); } catch (e) { throw erreur(e.message); }
      const ancienne = l.fin;
      Object.assign(r, { lignes: t.lignes, location: t.location, montantAssurance: t.montantAssurance, porteEngin: t.porteEngin, ht: t.ht, tva: t.tva, ttc: t.ttc, caution: t.caution });
      if (t.remisePro) Object.assign(r, { brut: t.brut, remisePro: t.remisePro });
      r.historique.push({ statut: r.statut, date: maintenant, par: 'agence', detail: `Prolongation : ${t.lignes[i].nom} jusqu'au ${C.dateCourte(fin)} (au lieu du ${C.dateCourte(ancienne)})` });
    }
    if (b.avisDemande) {
      if (r.statut !== 'retournee') throw erreur('L\'avis se demande une fois le matériel rendu');
      r.avisDemande = maintenant;
      r.historique.push({ statut: r.statut, date: maintenant, par: 'agence', detail: 'Avis Google demandé au client' });
    }
    // N° de série remis au client (appareils étalonnés, engins à VGP) : relie la location aux certificats de ces unités
    if (b.series) {
      const i = Math.floor(+b.series.index), l = r.lignes[i];
      if (!l) throw erreur('Ligne introuvable');
      const series = (Array.isArray(b.series.series) ? b.series.series : String(b.series.series || '').split(/[,;\n]/)).map(x => texte(x, 60)).filter(Boolean);
      if (series.length > l.qte) throw erreur(`${l.qte} n° de série au plus pour cette ligne`);
      if (series.length) l.series = [...new Set(series)]; else delete l.series;
    }
    if (b.etatRetour != null) r.etatRetour = texte(b.etatRetour, 1000);
    if (b.note != null) r.note = texte(b.note, 2000);
    r.updated_at = maintenant;
    return r;
  }

  function blocage(b = {}, id) {
    const m = C.materiel(texte(b.materiel, 40));
    if (!m) throw erreur('Matériel inconnu');
    const debut = texte(b.debut, 10), fin = texte(b.fin, 10);
    if (!C.enDate(debut) || !C.enDate(fin) || fin < debut) throw erreur('Période invalide');
    const qte = Math.floor(+b.qte) || 1;
    if (qte < 1 || qte > m.parc) throw erreur(`Quantité entre 1 et ${m.parc}`);
    return { id, materiel: m.id, qte, debut, fin, motif: texte(b.motif, 120) || 'Entretien' };
  }

  const numero = (existants, annee = new Date().getFullYear(), prefixe = 'LOC') => {
    const n = existants.filter(x => String(x).startsWith(`${prefixe}-${annee}-`)).length + 1;
    return `${prefixe}-${annee}-${String(n).padStart(4, '0')}`;
  };

  /* ---------- Demandes d'urgence chauffage ---------- */
  const STATUTS_URGENCE = { nouvelle: 'Nouvelle', rappelee: 'Client rappelé', traitee: 'Traitée', sansSuite: 'Sans suite' };
  // Demande de chaufferie de secours : contact et lieu obligatoires, puissance de la chaudière ou surface chauffée facultatives.
  // La chaufferie conseillée est recalculée ici d'après la puissance (le navigateur ne fait que l'afficher).
  function urgence(b = {}, { numero: n, maintenant = new Date().toISOString() }) {
    const r = { numero: n, statut: 'nouvelle', created_at: maintenant, updated_at: maintenant,
      nom: texte(b.nom, 100), societe: texte(b.societe, 120), tel: texte(b.tel, 30), email: texte(b.email, 160).toLowerCase(),
      typeSite: B.TYPES_SITE.includes(b.typeSite) ? b.typeSite : 'Autre', adresse: texte(b.adresse, 200), cp: texte(b.cp, 10), ville: texte(b.ville, 80),
      kw: B.nombre(b.kw) ? Math.round(B.nombre(b.kw)) : null, surface: B.nombre(b.surface) ? Math.round(B.nombre(b.surface)) : null,
      ecs: !!b.ecs, energie: texte(b.energie, 60), message: texte(b.message, 2000) };
    if (!r.nom) throw erreur('Nom obligatoire');
    if (!/^[\d +().-]{10,}$/.test(r.tel)) throw erreur('Téléphone obligatoire : nous vous rappelons');
    if (r.email && !emailValide(r.email)) throw erreur('Adresse e-mail invalide');
    if (!/^\d{5}$/.test(r.cp) || !r.ville) throw erreur('Code postal (5 chiffres) et ville du site obligatoires');
    if (r.kw && r.kw > 20000) throw erreur('Puissance invalide (en kW)');
    const p = B.puissanceBesoin(r.kw, r.surface), c = p && B.chaufferiePour(p.kw);
    r.besoin = p ? { kw: p.kw, source: p.source, conseil: c ? c.materiel.id : null, plusieurs: c ? c.plusieurs : false } : null;
    r.historique = [{ statut: 'nouvelle', date: maintenant }];
    return r;
  }
  function modifierUrgence(r, b = {}, maintenant = new Date().toISOString()) {
    if (b.statut != null && b.statut !== r.statut) {
      if (!STATUTS_URGENCE[b.statut]) throw erreur('Statut inconnu');
      r.statut = b.statut;
      r.historique.push({ statut: b.statut, date: maintenant, par: 'agence' });
    }
    if (b.note != null) r.note = texte(b.note, 2000);
    r.updated_at = maintenant;
    return r;
  }

  /* ---------- Demandes de services : prestation, compte pro, occasion, contrat saisonnier ---------- */
  const oui = v => v === true || v === 'on' || v === 'true';
  const parmi = (v, liste, defaut = '') => (liste.includes(v) ? v : defaut);
  // annonces : matériel d'occasion en ligne (pour vérifier l'annonce demandée)
  function demande(b = {}, { numero: n, annonces = [], maintenant = new Date().toISOString() }) {
    const type = texte(b.type, 20);
    if (!S.TYPES[type]) throw erreur('Type de demande inconnu');
    const r = { numero: n, type, statut: 'nouvelle', created_at: maintenant, updated_at: maintenant,
      nom: texte(b.nom, 100), societe: texte(b.societe, 120), siret: texte(b.siret, 20).replace(/\s/g, ''), email: texte(b.email, 160).toLowerCase(),
      tel: texte(b.tel, 30), cp: texte(b.cp, 10), ville: texte(b.ville, 80), message: texte(b.message, 2000) };
    if (!r.nom) throw erreur('Nom obligatoire');
    if (!/^[\d +().-]{10,}$/.test(r.tel)) throw erreur('Téléphone obligatoire : nous vous rappelons');
    if ((r.email || type === 'compte-pro') && !emailValide(r.email)) throw erreur('Adresse e-mail invalide');
    if (r.siret && !/^\d{14}$/.test(r.siret)) throw erreur('Le SIRET comporte 14 chiffres');
    if (r.cp && !/^\d{5}$/.test(r.cp)) throw erreur('Code postal à 5 chiffres');
    const d = b.details || {};
    if (type === 'prestation') {
      const p = S.prestation(texte(d.prestation, 40));
      if (!p) throw erreur('Choisissez la prestation');
      if (!r.cp || !r.ville) throw erreur('Code postal et ville du site obligatoires');
      const date = texte(d.date, 10);
      r.details = { prestation: p.id, nom: p.nom, date: C.enDate(date) ? date : '', adresse: texte(d.adresse, 200), quantite: texte(d.quantite, 120) };
    } else if (type === 'compte-pro') {
      if (!r.societe) throw erreur('Raison sociale obligatoire');
      if (!r.siret) throw erreur('SIRET obligatoire pour ouvrir un compte professionnel');
      r.details = { activite: parmi(d.activite, S.COMPTE_PRO.activites, 'Autre'), volume: parmi(d.volume, S.COMPTE_PRO.volumes, S.COMPTE_PRO.volumes[0]),
        mensuelle: oui(d.mensuelle), adresseFacturation: texte(d.adresseFacturation, 300) };
    } else if (type === 'occasion') {
      // Sans annonce : demande d'alerte (« prévenez-moi quand ce matériel est en vente »)
      const id = texte(d.annonce, 40), recherche = texte(d.recherche, 300);
      if (!id) {
        if (!recherche) throw erreur('Indiquez le matériel recherché');
        r.details = { annonce: '', recherche };
      } else {
        const a = annonces.find(x => x.id === id);
        if (!a || a.statut === 'vendue') throw erreur('Cette annonce n\'est plus disponible');
        const offre = Math.round(+String(d.offre || '').replace(',', '.').replace(/[^\d.]/g, '')) || null;
        r.details = { annonce: a.id, titre: a.titre, prix: a.prix, offre: offre && offre < 10000000 ? offre : null, livraison: oui(d.livraison) };
      }
    } else if (type === 'saisonnier') {
      if (!r.cp || !r.ville) throw erreur('Code postal et ville du site obligatoires');
      const kw = B.nombre(d.kw) ? Math.round(B.nombre(d.kw)) : null;
      if (kw && kw > 20000) throw erreur('Puissance invalide (en kW)');
      const sites = Math.min(50, Math.max(1, Math.floor(+d.sites) || 1));
      r.details = { typeSite: parmi(d.typeSite, S.SAISONNIER.typesSite, 'Autre'), sites, kw, energie: texte(d.energie, 60), astreinte: oui(d.astreinte) };
    } else if (type === 'longue-duree') {
      const materiels = texte(d.materiels, 500), debut = texte(d.debut, 10), mois = Math.floor(+d.mois) || 0;
      if (!materiels) throw erreur('Indiquez le matériel souhaité');
      if (!(mois >= 1 && mois <= 60)) throw erreur('Durée en mois entre 1 et 60');
      r.details = { materiels, debut: C.enDate(debut) ? debut : '', mois, livraison: oui(d.livraison) };
    }
    r.historique = [{ statut: 'nouvelle', date: maintenant }];
    return r;
  }
  // Agence : statut, note interne ; pour un compte pro, remise accordée (en %, 30 % au plus) à l'acceptation
  function modifierDemande(r, b = {}, maintenant = new Date().toISOString()) {
    if (b.remise != null) {
      const taux = Math.round(+b.remise) / 100;
      if (!(taux >= 0 && taux <= C.REMISE_PRO_MAX)) throw erreur(`Remise entre 0 et ${C.REMISE_PRO_MAX * 100} %`);
      if (r.type !== 'compte-pro') throw erreur('Remise réservée aux comptes professionnels');
      r.remise = taux;
    }
    if (b.statut != null && b.statut !== r.statut) {
      if (!S.STATUTS[b.statut]) throw erreur('Statut inconnu');
      if (r.type === 'compte-pro' && b.statut === 'acceptee' && !(r.remise > 0)) throw erreur('Indiquez la remise accordée avant d\'ouvrir le compte');
      r.statut = b.statut;
      r.historique.push({ statut: b.statut, date: maintenant, par: 'agence', ...(r.type === 'compte-pro' && b.statut === 'acceptee' ? { detail: `Compte ouvert, remise ${Math.round(r.remise * 100)} %` } : {}) });
    }
    if (b.note != null) r.note = texte(b.note, 2000);
    r.updated_at = maintenant;
    return r;
  }
  // Annonce de matériel d'occasion (créée par l'agence)
  function annonce(b = {}, id, maintenant = new Date().toISOString()) {
    const m = C.materiel(texte(b.materiel, 40));
    const r = { id, materiel: m ? m.id : '', titre: texte(b.titre, 140) || (m ? m.nom : ''), prix: Math.round(+String(b.prix || '').replace(',', '.')) || 0,
      annee: Math.floor(+b.annee) || null, etat: parmi(b.etat, S.OCCASION.etats, S.OCCASION.etats[2]), description: texte(b.description, 1500),
      statut: 'vente', created_at: maintenant };
    if (!r.titre) throw erreur('Titre obligatoire');
    if (!(r.prix > 0 && r.prix < 1000000)) throw erreur('Prix de vente HT obligatoire');
    if (r.annee && (r.annee < 1980 || r.annee > new Date().getFullYear())) throw erreur('Année invalide');
    return r;
  }
  function modifierAnnonce(a, b = {}) {
    if (b.statut != null) { if (!S.STATUTS_ANNONCE[b.statut]) throw erreur('Statut inconnu'); a.statut = b.statut; }
    if (b.prix != null) { const p = Math.round(+b.prix); if (!(p > 0 && p < 1000000)) throw erreur('Prix invalide'); a.prix = p; }
    return a;
  }
  // Ce que le public voit d'une annonce (photo du matériel du catalogue)
  const vueAnnonce = a => { const m = C.materiel(a.materiel); return { id: a.id, titre: a.titre, prix: a.prix, annee: a.annee, etat: a.etat, description: a.description, statut: a.statut, materiel: a.materiel, photo: m && m.photo ? m.photo : null, ...(a.exemple ? { exemple: true } : {}) }; };

  /* ---------- Avis clients et références de chantiers (saisis par l'agence, affichés sur le site) ---------- */
  const SOURCES_AVIS = ['Google', 'Client (courrier, e-mail)'];
  const TYPES_REFERENCE = { location: 'Location de matériel', prestation: 'Prestation avec technicien', urgence: 'Chauffage de secours' };
  const annee = v => { const a = Math.floor(+v); return a >= 2000 && a <= new Date().getFullYear() ? a : null; };
  function avis(b = {}, id, maintenant = new Date().toISOString()) {
    const date = texte(b.date, 10);
    const r = { id, type: 'avis', auteur: texte(b.auteur, 60), societe: texte(b.societe, 80), note: Math.floor(+b.note) || 0, texte: texte(b.texte, 1200),
      date: /^\d{4}-\d{2}(-\d{2})?$/.test(date) ? date : '', source: parmi(b.source, SOURCES_AVIS, SOURCES_AVIS[0]), materiel: C.materiel(texte(b.materiel, 40)) ? texte(b.materiel, 40) : '',
      visible: b.visible !== false, created_at: maintenant };
    if (!r.auteur) throw erreur('Auteur obligatoire (prénom et initiale, avec son accord)');
    if (!(r.note >= 1 && r.note <= 5)) throw erreur('Note entre 1 et 5');
    if (!r.texte) throw erreur('Texte de l\'avis obligatoire');
    return r;
  }
  function reference(b = {}, id, maintenant = new Date().toISOString()) {
    const ids = (Array.isArray(b.materiels) ? b.materiels : String(b.materiels || '').split(',')).map(x => texte(x, 40)).filter(x => C.materiel(x));
    const r = { id, type: 'reference', titre: texte(b.titre, 140), client: texte(b.client, 120), lieu: texte(b.lieu, 80), annee: annee(b.annee),
      nature: parmi(b.nature, Object.keys(TYPES_REFERENCE), 'location'), prestation: S.prestation(texte(b.prestation, 40)) ? texte(b.prestation, 40) : '',
      materiels: [...new Set(ids)].slice(0, 10), description: texte(b.description, 1500), visible: b.visible !== false, created_at: maintenant };
    if (!r.titre) throw erreur('Titre obligatoire');
    if (!r.description) throw erreur('Description obligatoire');
    return r;
  }
  function modifierContenu(x, b = {}) {
    if (b.visible != null) x.visible = !!b.visible;
    return x;
  }
  // Note de la fiche Google de l'agence, recopiée par l'agence (pas d'accès automatique aux avis Google)
  function noteGoogle(b = {}) {
    const note = Math.round(+String(b.note || '').replace(',', '.') * 10) / 10, nombre = Math.floor(+b.nombre) || 0, url = texte(b.url, 300);
    if (!note && !nombre && !url) return null;
    if (!(note >= 1 && note <= 5)) throw erreur('Note Google entre 1 et 5');
    if (nombre < 1) throw erreur('Nombre d\'avis Google obligatoire');
    if (url && !/^https:\/\/[^\s"<>]+$/.test(url)) throw erreur('Lien de la fiche Google invalide (https://…)');
    return { note, nombre, url };
  }
  // Ce que le site publie : contenus visibles, avis les plus récents d'abord
  function vueVitrine(contenus = [], google = null) {
    const vis = contenus.filter(x => x.visible);
    const tri = (a, b) => ((b.date || b.created_at || '') > (a.date || a.created_at || '') ? 1 : -1);
    const pub = x => { const { visible, created_at, ...y } = x; return y; };
    return { avis: vis.filter(x => x.type === 'avis').sort(tri).map(pub), references: vis.filter(x => x.type === 'reference').sort((a, b) => (b.annee || 0) - (a.annee || 0) || tri(a, b)).map(pub), google };
  }

  /* ---------- Espace client pro ---------- */
  // Code d'accès remis par l'agence (téléphone, e-mail) : 8 caractères sans lettres ambiguës, ex. 7KQM-4TZP
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codeAcces = octets => { const c = Array.from(octets).slice(0, 8).map(o => ALPHABET[o % 32]).join(''); return `${c.slice(0, 4)}-${c.slice(4)}`; };
  const normaliserCode = c => texte(c, 20).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})$/, '$1-$2');
  const moisDe = r => (r.lignes.reduce((a, l) => (l.debut < a ? l.debut : a), r.lignes[0] ? r.lignes[0].debut : r.created_at.slice(0, 10))).slice(0, 7);
  // Tableau de bord du client : réservations et demandes de son adresse e-mail, synthèse par mois de retrait
  function vuePro(compte, reservations = [], demandes = [], documents = []) {
    const rs = reservations.filter(r => r.client && r.client.email === compte.email).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const synthese = {};
    rs.filter(r => r.statut !== 'annulee').forEach(r => {
      const m = moisDe(r), x = synthese[m] || (synthese[m] = { mois: m, reservations: 0, ht: 0, remise: 0 });
      x.reservations++; x.ht = Math.round((x.ht + r.ht) * 100) / 100; x.remise = Math.round((x.remise + (r.remisePro ? r.remisePro.montant : 0)) * 100) / 100;
    });
    return {
      compte: { email: compte.email, societe: compte.societe, remise: compte.remise, mensuelle: compte.mensuelle, numero: compte.numero },
      reservations: rs.map(r => ({ ...vueClient(r), chantier: r.chantier, reference: r.reference, certificats: !!r.certificats,
        lignes: r.lignes.map(l => ({ materiel: l.materiel, nom: l.nom, qte: l.qte, debut: l.debut, fin: l.fin, jours: l.jours, montant: l.montant, series: l.series || [],
          etalonnage: !!(C.materiel(l.materiel) && C.materiel(l.materiel).etalonnage), certificats: r.statut === 'annulee' ? [] : documentsLocation(l, documents) })) })),
      demandes: demandes.filter(d => d.email === compte.email).map(d => ({ numero: d.numero, type: d.type, libelle: S.TYPES[d.type], statut: d.statut, statutLibelle: S.STATUTS[d.statut], created_at: d.created_at,
        objet: d.details ? d.details.nom || d.details.titre || d.details.materiels || d.details.recherche || d.details.typeSite || '' : '' })),
      synthese: Object.values(synthese).sort((a, b) => (a.mois < b.mois ? 1 : -1)),
    };
  }

  /* ---------- Parc géré dans l'administration : fiches matériel et documents ---------- */
  const lignes = (v, max = 30) => (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => texte(x, 300)).filter(Boolean).slice(0, max);
  const montant = (v, max = 1000000) => { const n = Math.round(+String(v == null ? '' : v).replace(',', '.').replace(/\s/g, '') * 100) / 100; return n > 0 && n <= max ? n : null; };
  const slug = t => texte(t, 80).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'materiel';
  const FICHIER_PUBLIC = /^fichiers\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;
  // Consommables saisis une ligne par article : « nom ; prix HT ; unité » (prix vide ou 0 : sur devis)
  function consommables(v) {
    return lignes(v, 20).map(l => {
      const [nom, prix, unite, ref] = l.split(';').map(x => x.trim());
      const p = montant(prix, 100000);
      return nom ? { nom: texte(nom, 160), prix: p || 0, unite: texte(unite, 30) || (p ? 'pièce' : 'sur devis'), ...(ref ? { ref: texte(ref, 60) } : {}) } : null;
    }).filter(Boolean);
  }
  // Fiche d'un matériel saisie dans l'administration. existant : identifiants déjà pris (ajout).
  // Rend { id, ajout, champs } ; seuls les champs du formulaire remplacent ceux de la fiche d'origine.
  function materielAdmin(b = {}, { id, existants = [] } = {}) {
    const ajout = !id;
    const champs = {
      nom: texte(b.nom, 140), cat: texte(b.cat, 30), marque: texte(b.marque, 80), ref: texte(b.ref, 80),
      parc: Math.floor(+b.parc), valeur: montant(b.valeur), jour: montant(b.jour, 10000),
      resume: texte(b.resume, 400), plage: lignes(b.plage), caracs: lignes(b.caracs), inclus: lignes(b.inclus), conso: consommables(b.conso),
      note: texte(b.note, 600), caces: texte(b.caces, 600), porteEngin: oui(b.porteEngin), livraisonObligatoire: oui(b.livraisonObligatoire), retire: oui(b.retire),
    };
    if (b.conso === undefined && !ajout) delete champs.conso; // consommables non modifiés : ceux de la fiche d'origine restent
    if (champs.nom.length < 3) throw erreur('Nom du matériel obligatoire');
    if (!C.CATEGORIES.some(c => c.id === champs.cat)) throw erreur('Choisissez la catégorie');
    if (!(champs.parc >= 1 && champs.parc <= 99)) throw erreur('Nombre au parc entre 1 et 99 (pour ne plus louer : « Retiré de la location »)');
    if (!champs.valeur) throw erreur('Valeur d\'achat HT obligatoire (sert au calcul de la caution)');
    if (!champs.jour) throw erreur('Prix jour HT obligatoire');
    if (!champs.resume) throw erreur('Résumé obligatoire (affiché sur les cartes et la fiche)');
    for (const k of ['weekend', 'semaine', 'caution']) { const v = montant(b[k], 1000000); if (b[k] != null && String(b[k]).trim() !== '' && !v) throw erreur(`Prix ${k} invalide`); champs[k] = v || 0; }
    const poids = montant(b.poids, 100000); champs.poids = poids || 0;
    if (b.etalonnage === 'certificat' || b.etalonnage === 'sans-certificat') champs.etalonnage = { certificat: b.etalonnage === 'certificat', unites: [] };
    else champs.etalonnage = null;
    const photo = texte(b.photo, 80), fiche = texte(b.fiche, 80);
    if (photo) { if (!FICHIER_PUBLIC.test(photo) || /\.pdf$/.test(photo)) throw erreur('Photo invalide'); champs.photo = photo; champs.photoAgence = true; }
    if (fiche) { if (!FICHIER_PUBLIC.test(fiche) || !/\.pdf$/.test(fiche)) throw erreur('Fiche technique : PDF attendu'); champs.fiche = fiche; }
    if (ajout) { champs.picto = champs.cat; champs.modeleAConfirmer = false; }
    let ident = id;
    if (ajout) { const base = slug(champs.nom); ident = base; for (let n = 2; existants.includes(ident); n++) ident = `${base}-${n}`; }
    return { id: ident, ajout, champs };
  }
  // Document déposé pour un matériel (certificat, VGP, fiche…) ; fichier : nom du fichier enregistré par le serveur
  function document(b = {}, id, { fichier, maintenant = new Date().toISOString() } = {}) {
    const m = C.materiel(texte(b.materiel, 60)), t = C.TYPES_DOC[texte(b.type, 20)];
    if (!m) throw erreur('Matériel inconnu');
    if (!t) throw erreur('Type de document inconnu');
    if (!fichier) throw erreur('Fichier manquant');
    const r = { id, materiel: m.id, type: texte(b.type, 20), titre: texte(b.titre, 140), serie: texte(b.serie, 60), date: texte(b.date, 10), validite: texte(b.validite, 10),
      organisme: texte(b.organisme, 100), fichier, nomFichier: texte(b.nomFichier, 140) || 'document', archive: false, created_at: maintenant };
    if (!C.enDate(r.date)) throw erreur('Date du document obligatoire');
    if (r.date > C.aujourdhui()) throw erreur('La date du document est dans le futur');
    if (t.validite && !C.enDate(r.validite)) throw erreur('Date de fin de validité obligatoire');
    if (r.validite && (!C.enDate(r.validite) || r.validite <= r.date)) throw erreur('La fin de validité doit suivre la date du document');
    if (!t.validite) r.validite = r.validite && C.enDate(r.validite) ? r.validite : '';
    if (r.type === 'etalonnage' && !r.serie && m.parc > 1) throw erreur('N° de série obligatoire : plusieurs appareils au parc');
    return r;
  }
  // Un nouveau document remplace le précédent du même matériel, du même type et du même n° de série (archivé, consultable)
  const memeCible = (a, b) => a.materiel === b.materiel && a.type === b.type && (a.serie || '') === (b.serie || '');
  function archiverAnciens(documents, nouveau) {
    documents.filter(d => d !== nouveau && !d.archive && memeCible(d, nouveau) && d.date <= nouveau.date).forEach(d => { d.archive = true; });
  }
  // Ce que le site reçoit : fiches modifiées ou ajoutées, n° de série et validités, fiches techniques et notices déposées
  function perso(parc = [], documents = []) {
    const actifs = documents.filter(d => !d.archive), unites = {}, docs = {};
    for (const d of actifs.filter(x => x.type === 'etalonnage')) (unites[d.materiel] = unites[d.materiel] || []).push({ serie: d.serie, validite: d.validite });
    for (const d of actifs.filter(x => x.type === 'fiche' || x.type === 'notice')) (docs[d.materiel] = docs[d.materiel] || {})[d.type] = d.fichier;
    return { materiels: parc.map(x => ({ id: x.id, ajout: !!x.ajout, champs: x.champs })), unites, docs };
  }
  // Échéances : documents en vigueur dont la validité se termine dans les « jours » à venir, ou est dépassée
  function echeances(documents = [], jour = C.aujourdhui(), jours = 30) {
    return documents.filter(d => !d.archive && d.validite && C.TYPES_DOC[d.type] && C.TYPES_DOC[d.type].validite && C.ecart(jour, d.validite) <= jours)
      .map(d => ({ ...d, expire: d.validite < jour, restant: C.ecart(jour, d.validite) })).sort((a, b) => (a.validite < b.validite ? -1 : 1));
  }
  // Certificats d'une location : ceux qui couvrent la période, pour les n° de série remis (ou tous les appareils du modèle)
  function documentsLocation(l, documents = []) {
    // Pour chaque appareil (n° de série) : le certificat le plus récent couvrant la location
    const parSerie = {};
    for (const d of documents) {
      if (d.materiel !== l.materiel || d.type !== 'etalonnage' || d.date > l.fin || (d.validite && d.validite < l.debut)) continue;
      if (l.series && l.series.length && !l.series.includes(d.serie)) continue;
      const k = d.serie || '';
      if (!parSerie[k] || d.date > parSerie[k].date || (d.date === parSerie[k].date && !d.archive)) parSerie[k] = d;
    }
    return Object.values(parSerie).map(d => ({ id: d.id, serie: d.serie, date: d.date, validite: d.validite, organisme: d.organisme }));
  }

  return { materielAdmin, document, archiverAnciens, perso, echeances, documentsLocation, erreur, texte, creer, avis, reference, modifierContenu, noteGoogle, vueVitrine, SOURCES_AVIS, TYPES_REFERENCE, codeAcces, normaliserCode, vuePro, comptesPro, demande, modifierDemande, annonce, modifierAnnonce, vueAnnonce, vueClient, annulerParClient, modifierAdmin, blocage, numero, verifierDisponibilite, STATUTS_URGENCE, urgence, modifierUrgence };
});
