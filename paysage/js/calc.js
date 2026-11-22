// Paysage CRM : calculs purs (montants, TVA, numérotation, locations, attestations fiscales, QR de virement).
// Sans accès à l'écran ni au stockage : testé par test/paysage.test.js.
(function (root) {
  'use strict';

  const r2 = x => Math.round((Number(x) || 0) * 100 + Number.EPSILON * 100) / 100;
  const num = x => { const n = parseFloat(String(x ?? '').replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0; };

  // Plafond annuel des dépenses de « petits travaux de jardinage » ouvrant droit au crédit d'impôt (art. 199 sexdecies CGI)
  const PLAFOND_JARDINAGE = 5000;
  const TAUX_CREDIT = 0.5;

  const MODES_PAIEMENT = ['CB sans contact (téléphone)', 'Lien de paiement', 'Virement', 'Chèque', 'Espèces', 'CESU préfinancé', 'Prélèvement'];

  // ---------- Lignes et totaux ----------
  function ligneHT(l) { return r2(num(l.qte) * num(l.pu) * (1 - num(l.remise) / 100)); }

  function totaux(lignes, opts = {}) {
    const franchise = !!opts.franchise;
    let ht = 0; const parTaux = {}; let sapHT = 0, sapTVA = 0;
    for (const l of lignes || []) {
      if (l.type === 'titre') continue;
      const h = ligneHT(l);
      const taux = franchise ? 0 : num(l.tva);
      ht += h;
      parTaux[taux] = parTaux[taux] || { base: 0, tva: 0 };
      parTaux[taux].base += h;
      if (l.sap) { sapHT += h; sapTVA += h * taux / 100; }
    }
    let tva = 0;
    const tvas = Object.keys(parTaux).map(Number).sort((a, b) => a - b).map(t => {
      const base = r2(parTaux[t].base), montant = r2(parTaux[t].base * t / 100);
      tva += montant; return { taux: t, base, montant };
    }).filter(x => x.taux > 0 || x.base !== 0);
    ht = r2(ht); tva = r2(tva);
    const ttc = r2(ht + tva);
    const sapTTC = r2(sapHT + sapTVA);
    return { ht, tva, ttc, tvas, sapTTC, partSAP: ttc ? Math.min(1, Math.max(0, sapTTC / ttc)) : 0 };
  }

  // ---------- Numérotation continue par année : D-2026-0001, F-2026-0001, L-2026-0001 ----------
  function prochainNumero(compteurs, prefixe, date) {
    const annee = String(date || new Date().toISOString()).slice(0, 4);
    const cle = prefixe + annee;
    const n = (compteurs[cle] || 0) + 1;
    compteurs[cle] = n;
    return `${prefixe}-${annee}-${String(n).padStart(4, '0')}`;
  }

  // ---------- Factures : paiements et statut ----------
  function etatFacture(facture, paiements, aujourdhui) {
    const t = totaux(facture.lignes, { franchise: facture.franchise });
    const paye = r2((paiements || []).filter(p => p.factureId === facture.id).reduce((s, p) => s + num(p.montant), 0));
    const reste = r2(t.ttc - paye);
    let statut;
    if (!facture.numero) statut = 'brouillon';
    else if (facture.annulee) statut = 'annulée';
    else if (t.ttc < 0) statut = 'avoir';
    else if (reste <= 0.005) statut = 'payée';
    else if (facture.echeance && facture.echeance < (aujourdhui || new Date().toISOString().slice(0, 10))) statut = 'en retard';
    else if (paye > 0) statut = 'partielle';
    else statut = 'à payer';
    return { ...t, paye, reste, statut };
  }

  // ---------- Locations de matériel ----------
  function nbJours(debut, fin) {
    if (!debut || !fin) return 0;
    const d = Date.parse(debut.slice(0, 10)), f = Date.parse(fin.slice(0, 10));
    return Math.max(1, Math.round((f - d) / 86400000) + 1);
  }

  // Tarif d'une ligne de location selon la formule choisie
  function tarifLocation(materiel, formule, jours) {
    const m = materiel || {};
    switch (formule) {
      case 'demi': return { qte: 1, unite: 'demi-journée', pu: num(m.tarifDemi) || r2(num(m.tarifJour) * 0.6) };
      case 'weekend': return { qte: 1, unite: 'week-end', pu: num(m.tarifWeekend) || r2(num(m.tarifJour) * 1.5) };
      case 'semaine': return { qte: Math.max(1, Math.ceil(jours / 7)), unite: 'semaine', pu: num(m.tarifSemaine) || r2(num(m.tarifJour) * 5) };
      default: return { qte: Math.max(1, jours), unite: 'jour', pu: num(m.tarifJour) };
    }
  }

  function lignesLocation(location, materiels) {
    const jours = nbJours(location.debut, location.fin);
    return (location.lignes || []).map(l => {
      const m = materiels.find(x => x.id === l.materielId) || { nom: 'Matériel', tarifJour: 0 };
      const t = tarifLocation(m, location.formule, jours);
      const q = Math.max(1, num(l.qte) || 1);
      return {
        designation: `Location ${m.nom}${q > 1 ? ' ×' + q : ''}`,
        description: `Du ${fr(location.debut)} au ${fr(location.fin)}${m.ref ? ' — réf. ' + m.ref : ''}`,
        qte: t.qte * q, unite: t.unite, pu: t.pu, tva: num(m.tva ?? 20), sap: false, remise: 0,
      };
    });
  }

  // Le matériel est-il déjà loué ou réservé sur la période ? (renvoie les locations en conflit)
  function conflits(location, locations) {
    const ids = new Set((location.lignes || []).map(l => l.materielId));
    return locations.filter(o => o.id !== location.id && ['réservée', 'en cours'].includes(o.statut)
      && (o.lignes || []).some(l => ids.has(l.materielId))
      && o.debut <= location.fin && location.debut <= o.fin);
  }

  // ---------- Attestation fiscale annuelle (services à la personne / CESU) ----------
  // Somme des paiements reçus dans l'année, pour la seule part « services à la personne » de chaque facture.
  function attestation(contactId, annee, etat) {
    const factures = etat.factures.filter(f => f.contactId === contactId && f.numero && !f.annulee);
    const lignes = []; let total = 0, cesu = 0, heures = 0;
    const natures = new Set(), modes = new Set();
    for (const f of factures) {
      const t = totaux(f.lignes, { franchise: f.franchise });
      if (!t.sapTTC) continue;
      const pays = etat.paiements.filter(p => p.factureId === f.id && String(p.date).slice(0, 4) === String(annee));
      if (!pays.length) continue;
      const paye = pays.reduce((s, p) => s + num(p.montant), 0);
      const eligible = r2(paye * t.partSAP);
      const cesuF = r2(pays.filter(p => p.mode === 'CESU préfinancé').reduce((s, p) => s + num(p.montant), 0) * t.partSAP);
      const hF = (f.lignes || []).filter(l => l.sap && /^h(eure)?s?$/i.test(String(l.unite || '').trim()))
        .reduce((s, l) => s + num(l.qte), 0) * (t.ttc ? Math.min(1, paye / t.ttc) : 0);
      (f.lignes || []).filter(l => l.sap && l.type !== 'titre').forEach(l => natures.add(l.designation));
      pays.forEach(p => modes.add(p.mode));
      lignes.push({ factureId: f.id, numero: f.numero, date: f.date, objet: f.objet || '', heures: r2(hF), paye: r2(paye), eligible, cesu: cesuF });
      total += eligible; cesu += cesuF; heures += hF;
    }
    total = r2(total); cesu = r2(cesu);
    const base = Math.min(Math.max(0, total - cesu), PLAFOND_JARDINAGE);
    return { lignes, total, cesu, heures: r2(heures), natures: [...natures], modes: [...modes], creditEstime: r2(base * TAUX_CREDIT), plafond: PLAFOND_JARDINAGE };
  }

  // ---------- QR code de virement SEPA (norme EPC, lu par les applis bancaires) ----------
  function qrVirement({ beneficiaire, iban, bic, montant, reference }) {
    const clean = s => String(s || '').replace(/[\r\n]+/g, ' ').trim();
    return ['BCD', '002', '1', 'SCT', clean(bic).replace(/\s/g, ''), clean(beneficiaire).slice(0, 70),
      clean(iban).replace(/\s/g, '').toUpperCase(), 'EUR' + r2(montant).toFixed(2), '', '', clean(reference).slice(0, 140)].join('\n');
  }

  function ibanValide(iban) {
    const s = String(iban || '').replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
    let m = 0; for (const ch of r) m = (m * 10 + Number(ch)) % 97;
    return m === 1;
  }

  // Remplit un modèle d'adresse de paiement : {montant} {montant100} {ref} {client}
  function lienPaiement(modele, { montant, reference, client }) {
    if (!modele) return '';
    return modele.replace(/\{montant\}/g, r2(montant).toFixed(2))
      .replace(/\{montant100\}/g, String(Math.round(r2(montant) * 100)))
      .replace(/\{ref\}/g, encodeURIComponent(reference || ''))
      .replace(/\{client\}/g, encodeURIComponent(client || ''));
  }

  // ---------- Formats ----------
  const eur = x => (Number(x) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  function fr(d) { if (!d) return ''; const [y, m, j] = String(d).slice(0, 10).split('-'); return `${j}/${m}/${y}`; }
  function ajouterJours(d, n) { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + Number(n || 0)); return x.toISOString().slice(0, 10); }

  function csv(lignes) {
    return lignes.map(l => l.map(v => {
      const s = v == null ? '' : String(v);
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(';')).join('\r\n');
  }

  const api = { r2, num, PLAFOND_JARDINAGE, TAUX_CREDIT, MODES_PAIEMENT, ligneHT, totaux, prochainNumero, etatFacture, nbJours, tarifLocation, lignesLocation, conflits, attestation, qrVirement, ibanValide, lienPaiement, eur, fr, ajouterJours, csv };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : globalThis);
