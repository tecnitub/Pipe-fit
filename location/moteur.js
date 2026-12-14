// Règles de gestion des réservations, sans stockage : partagées par le serveur (SQLite) et la démonstration (stockage de l'appareil).
// Toutes les données reçues du navigateur sont filtrées ici ; prix et disponibilités sont recalculés avec le catalogue.
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./catalogue'), require('./besoins'));
  else racine.Moteur = fabrique(racine.Catalogue, racine.Besoins);
})(typeof self !== 'undefined' ? self : this, function (C, B) {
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

  // Nouvelle demande de réservation (statut « demande », confirmée ensuite par l'agence)
  function creer(b, { reservations = [], blocages = [], numero, maintenant = new Date().toISOString(), aujourdhui = C.aujourdhui() }) {
    const cl = client(b.client), liv = livraison(b.livraison);
    if (!b.cgl) throw erreur('Acceptez les conditions générales de location');
    const assurance = !!b.assurance;
    if (!assurance && !b.attestation) throw erreur('Sans la garantie casse-vol, une attestation d\'assurance est demandée au retrait : cochez la case correspondante');
    const lignes = (Array.isArray(b.lignes) ? b.lignes : []).slice(0, 30).map(ligne);
    let total;
    try { total = C.totaliser(lignes, { livraison: liv.zone, assurance }, { aujourdhuiIso: aujourdhui }); } catch (e) { throw erreur(e.message); }
    verifierDisponibilite(total.lignes, reservations, blocages);
    return { numero, statut: 'demande', created_at: maintenant, updated_at: maintenant, client: cl,
      reference: texte(b.reference, 60), chantier: texte(b.chantier, 120), message: texte(b.message, 2000),
      ...(b.certificats ? { certificats: true } : {}),
      ...total, livraison: { ...liv, nom: total.livraison.nom }, livraisonPrix: total.livraison.prix,
      historique: [{ statut: 'demande', date: maintenant }] };
  }

  // Ce que le client voit dans le suivi (sans les notes internes)
  const vueClient = r => ({ numero: r.numero, statut: r.statut, libelle: C.STATUTS[r.statut], created_at: r.created_at, historique: r.historique,
    lignes: r.lignes.map(l => ({ nom: l.nom, qte: l.qte, debut: l.debut, fin: l.fin, jours: l.jours, montant: l.montant })),
    livraison: { nom: r.livraison.nom, ville: r.livraison.ville }, ht: r.ht, ttc: r.ttc, caution: r.caution,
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
      try { t = C.totaliser(lignes, { livraison: r.livraison.zone, assurance: r.assurance }, { admin: true }); } catch (e) { throw erreur(e.message); }
      const ancienne = l.fin;
      Object.assign(r, { lignes: t.lignes, location: t.location, montantAssurance: t.montantAssurance, porteEngin: t.porteEngin, ht: t.ht, tva: t.tva, ttc: t.ttc, caution: t.caution });
      r.historique.push({ statut: r.statut, date: maintenant, par: 'agence', detail: `Prolongation : ${t.lignes[i].nom} jusqu'au ${C.dateCourte(fin)} (au lieu du ${C.dateCourte(ancienne)})` });
    }
    if (b.avisDemande) {
      if (r.statut !== 'retournee') throw erreur('L\'avis se demande une fois le matériel rendu');
      r.avisDemande = maintenant;
      r.historique.push({ statut: r.statut, date: maintenant, par: 'agence', detail: 'Avis Google demandé au client' });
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

  return { erreur, texte, creer, vueClient, annulerParClient, modifierAdmin, blocage, numero, verifierDisponibilite, STATUTS_URGENCE, urgence, modifierUrgence };
});
