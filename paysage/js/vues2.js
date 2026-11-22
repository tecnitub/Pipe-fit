// Paysage CRM : encaissement sur le téléphone, location de matériel, attestations fiscales CESU, réglages.
(function () {
  'use strict';
  const C = window.Calc, A = window.App;
  const { esc, ico, champ, $ } = A;
  const eur = C.eur, fr = C.fr;
  const OUVERT = ['à payer', 'partielle', 'en retard'];
  A.ui.journal = 'mois'; A.ui.locOnglet = 'locations'; A.ui.locFiltre = 'actives';

  // ================= ENCAISSER =================
  A.filtres.encaisser = () => {
    const q = A.ui.q.encaisser || '';
    return A.S.factures.map(f => ({ f, e: A.etatF(f) })).filter(({ f, e }) => OUVERT.includes(e.statut) && A.chercher([f.numero, f.objet, A.nomContact(A.contact(f.contactId))].join(' '), q))
      .sort((a, b) => (a.e.statut === 'en retard' ? -1 : 1) - (b.e.statut === 'en retard' ? -1 : 1) || a.f.date.localeCompare(b.f.date))
      .map(({ f, e }) => `<a class="row" href="#paiement-${f.id}"><div class="row-main"><strong>${esc(A.nomContact(A.contact(f.contactId)))}</strong><span class="sub">${esc(f.numero)} · ${fr(f.date)} · ${esc(f.objet)}</span></div>
        <div class="row-end"><strong class="num gros">${eur(e.reste)}</strong>${A.pillStatut(e.statut)}</div></a>`).join('')
      || A.vide('Aucune facture à encaisser.', '<button type="button" class="btn primary" data-act="nouvelle-facture">Créer une facture</button>');
  };
  function periode() {
    const a = A.auj();
    if (A.ui.journal === 'jour') return [a, a, "aujourd'hui"];
    if (A.ui.journal === 'semaine') return [C.ajouterJours(a, -6), a, '7 derniers jours'];
    if (A.ui.journal === 'annee') return [a.slice(0, 4) + '-01-01', a, 'depuis le 1er janvier'];
    return [a.slice(0, 7) + '-01', a, 'ce mois-ci'];
  }
  A.vues.encaisser = () => {
    const [du, au, lib] = periode();
    const ps = A.S.paiements.filter(p => p.date >= du && p.date <= au).sort((a, b) => b.date.localeCompare(a.date));
    const parMode = {}; ps.forEach(p => { parMode[p.mode] = (parMode[p.mode] || 0) + C.num(p.montant); });
    const total = ps.reduce((s, p) => s + C.num(p.montant), 0);
    return `<section class="page">
      <div class="page-head"><div><h1>Encaisser</h1><p class="sub">Choisissez la facture, puis le moyen de paiement : sans contact sur le téléphone, lien de paiement, QR code de virement, chèque, espèces ou CESU.</p></div>
        <button type="button" class="btn primary" data-act="nouvelle-facture">${ico('plus')}<span>Facture rapide</span></button></div>
      <div class="outils">${A.recherche('encaisser', 'Client, numéro de facture…')}</div>
      <div class="rows" id="liste">${A.filtres.encaisser()}</div>
      <div class="bloc"><div class="bloc-head"><h2>Journal de caisse</h2><button type="button" class="btn ghost" data-act="export-caisse">Export CSV</button></div>
        ${A.chips('journal', A.ui.journal, [['jour', "Aujourd'hui"], ['semaine', '7 jours'], ['mois', 'Ce mois'], ['annee', 'Cette année']])}
        <div class="caisse-total"><span>Total encaissé ${lib}</span><strong>${eur(total)}</strong></div>
        <div class="modes">${Object.entries(parMode).sort((a, b) => b[1] - a[1]).map(([m, v]) => `<div class="mode-l"><span>${esc(m)}</span><span class="barre"><span style="width:${total ? Math.max(3, v / total * 100) : 0}%"></span></span><strong class="num">${eur(v)}</strong></div>`).join('')}</div>
        <div class="rows">${ps.map(p => { const f = A.S.factures.find(x => x.id === p.factureId); return `<div class="row"><div class="row-main"><strong>${esc(A.nomContact(A.contact(f?.contactId)))}</strong><span class="sub">${fr(p.date)} · ${esc(p.mode)} · ${esc(f?.numero || '')}</span></div><div class="row-end"><strong class="num">${eur(p.montant)}</strong><button type="button" class="btn ghost" data-act="voir-recu" data-id="${p.id}">Reçu</button></div></div>`; }).join('') || A.vide('Aucun encaissement sur la période.')}</div></div>
    </section>`;
  };
  A.actions['export-caisse'] = () => {
    const [du, au] = periode();
    const l = [['Date', 'Client', 'Facture', 'Mode', 'Référence', 'Montant']].concat(A.S.paiements.filter(p => p.date >= du && p.date <= au).sort((a, b) => a.date.localeCompare(b.date)).map(p => { const f = A.S.factures.find(x => x.id === p.factureId); return [p.date, A.nomContact(A.contact(f?.contactId)), f?.numero, p.mode, p.reference, String(p.montant).replace('.', ',')]; }));
    A.telecharger(`journal-caisse-${du}-${au}.csv`, '﻿' + C.csv(l), 'text/csv');
  };

  // ----- Écran d'encaissement d'une facture -----
  const MODES = [
    ['CB sans contact (téléphone)', 'Carte sans contact', 'encaisser'], ['Lien de paiement', 'Lien / QR de paiement', 'qr'], ['Virement', 'QR virement', 'qr'],
    ['Chèque', 'Chèque', 'factures'], ['Espèces', 'Espèces', 'encaisser'], ['CESU préfinancé', 'CESU préfinancé', 'cesu'],
  ];
  A.vues.paiement = id => {
    const f = A.S.factures.find(x => x.id === id); if (!f) return A.vues.encaisser();
    if (!f.numero) { A.apres = () => A.toast('Émettez la facture avant de l\'encaisser.', 'err'); return A.vues.facture(id); }
    const e = A.etatF(f), c = A.contact(f.contactId), s = A.S.settings;
    let p = A.ui.pay;
    if (!p || p.fid !== id) p = A.ui.pay = { fid: id, mode: 'CB sans contact (téléphone)', montant: Math.max(0, e.reste), date: A.auj(), reference: '', remis: '' };
    if (p.fait) return ecranFait(f, p);
    const lien = C.lienPaiement(s.lienPaiement, { montant: p.montant, reference: f.numero, client: A.nomContact(c) });
    const appli = C.lienPaiement(s.appEncaissement, { montant: p.montant, reference: f.numero, client: A.nomContact(c) });
    let panneau = '';
    if (p.mode === 'CB sans contact (téléphone)') panneau = appli
      ? `<a class="btn primary xl" href="${esc(appli)}">${ico('encaisser')}Ouvrir l'appli d'encaissement (${eur(p.montant)})</a>
         <p class="aide">Le client pose sa carte ou son téléphone au dos de votre smartphone. Quand l'appli affiche « paiement accepté », revenez ici et enregistrez l'encaissement.</p>`
      : `<div class="bandeau">${ico('encaisser')}<div>Pour encaisser une carte sans contact avec votre téléphone, installez l'appli de votre banque ou d'un prestataire (Tap to Pay sur iPhone, SumUp, Stripe, Viva Wallet…), puis indiquez son adresse d'ouverture dans <a href="#reglages">Réglages › Encaissement</a> pour l'ouvrir d'ici avec le montant. Sinon, encaissez dans l'appli puis enregistrez le paiement ci-dessous.</div></div>`;
    else if (p.mode === 'Lien de paiement') panneau = lien
      ? `<div class="qr-bloc">${A.qrSVG(lien, 220)}<div><p><strong>Faites scanner ce QR code</strong> au client, ou envoyez-lui le lien pour payer ${eur(p.montant)} par carte.</p>
          <p class="selectable petit">${esc(lien)}</p><div class="actions-ligne">${c?.tel ? `<a class="btn" href="${A.smsLien(c.tel, `Bonjour, voici le lien pour régler la facture ${f.numero} de ${eur(p.montant)} : ${lien}`)}">${ico('sms')}Envoyer par SMS</a>` : ''}<button type="button" class="btn" data-act="copier" data-txt="${esc(lien)}">${ico('copie')}Copier le lien</button><a class="btn ghost" href="${esc(lien)}" target="_blank" rel="noopener">Ouvrir</a></div></div></div>`
      : `<div class="bandeau">${ico('qr')}<div>Indiquez l'adresse de votre lien de paiement (SumUp, Stripe, PayPal, votre banque…) dans <a href="#reglages">Réglages › Encaissement</a>. Elle peut contenir {montant} et {ref} pour pré-remplir le montant et la référence de la facture.</div></div>`;
    else if (p.mode === 'Virement') panneau = C.ibanValide(s.iban)
      ? `<div class="qr-bloc">${A.qrSVG(C.qrVirement({ beneficiaire: s.titulaire || s.nom, iban: s.iban, bic: s.bic, montant: p.montant, reference: f.numero }), 220)}
          <div><p><strong>Le client scanne ce QR code avec son appli bancaire</strong> : bénéficiaire, IBAN, montant (${eur(p.montant)}) et référence sont pré-remplis.</p>
          <dl class="dl"><dt>Bénéficiaire</dt><dd>${esc(s.titulaire || s.nom)}</dd><dt>IBAN</dt><dd class="selectable">${esc(s.iban)}</dd>${s.bic ? `<dt>BIC</dt><dd class="selectable">${esc(s.bic)}</dd>` : ''}<dt>Référence</dt><dd>${esc(f.numero)}</dd></dl>
          <div class="actions-ligne">${c?.tel ? `<a class="btn" href="${A.smsLien(c.tel, `Bonjour, pour régler la facture ${f.numero} (${eur(p.montant)}) par virement : IBAN ${s.iban}${s.bic ? ', BIC ' + s.bic : ''}, bénéficiaire ${s.titulaire || s.nom}, référence ${f.numero}. Merci !`)}">${ico('sms')}Envoyer le RIB par SMS</a>` : ''}<button type="button" class="btn" data-act="copier" data-txt="${esc(s.iban)}">${ico('copie')}Copier l'IBAN</button></div></div></div>
          <p class="aide">Enregistrez l'encaissement quand le virement apparaît sur votre compte (ou dès maintenant s'il s'agit d'un virement instantané).</p>`
      : `<div class="bandeau">${ico('qr')}<div>Renseignez un IBAN valide dans <a href="#reglages">Réglages</a> pour afficher le QR code de virement.</div></div>`;
    else if (p.mode === 'Espèces') panneau = `<div class="grid2"><div class="field"><label for="pay-remis">Montant remis par le client</label><input id="pay-remis" data-pay="remis" inputmode="decimal" value="${esc(p.remis)}" placeholder="${C.r2(p.montant).toFixed(2).replace('.', ',')}"></div>
        <div class="field"><label>Monnaie à rendre</label><div class="rendu num" id="pay-rendu">${eur(Math.max(0, C.num(p.remis) - p.montant))}</div></div></div>`;
    else if (p.mode === 'Chèque') panneau = '<p class="aide">Indiquez le numéro du chèque et la banque dans la référence. À l\'ordre de : <strong>' + esc(s.titulaire || s.nom) + '</strong>.</p>';
    else if (p.mode === 'CESU préfinancé') panneau = `<p class="aide">Notez le nombre et la valeur des titres CESU dans la référence. Cette part apparaît séparément sur l'attestation fiscale du client (elle n'ouvre pas droit au crédit d'impôt).${s.sapNumero ? '' : ' <strong>Pensez à renseigner votre numéro de déclaration SAP dans les réglages.</strong>'}</p>`;
    return `<section class="page paiement">
      <a class="retour" href="#encaisser">‹ Encaisser</a>
      <div class="pay-head"><div><p class="eyebrow">Facture ${esc(f.numero)}</p><h1>${esc(A.nomContact(c))}</h1><p class="sub">${esc(f.objet)} · reste à payer ${eur(e.reste)}</p></div>
        ${c?.tel ? `<a class="icon-btn vert xl" href="${A.telLien(c.tel)}" aria-label="Appeler le client">${ico('tel')}</a>` : ''}</div>
      <div class="montant"><label for="pay-montant">Montant encaissé</label><div class="montant-in"><input id="pay-montant" data-pay="montant" inputmode="decimal" value="${C.r2(p.montant).toFixed(2).replace('.', ',')}"><span>€</span></div></div>
      <div class="modes-grille" role="radiogroup" aria-label="Moyen de paiement">${MODES.map(([m, l, i]) => `<button type="button" role="radio" aria-checked="${p.mode === m}" class="mode-btn${p.mode === m ? ' on' : ''}" data-act="pay-mode" data-mode="${esc(m)}">${ico(i)}<span>${esc(l)}</span></button>`).join('')}</div>
      <div class="bloc panneau">${panneau}</div>
      <div class="grid2"><div class="field"><label for="pay-date">Date</label><input type="date" id="pay-date" data-pay="date" value="${esc(p.date)}"></div>
        <div class="field"><label for="pay-ref">Référence (n° de chèque, transaction…)</label><input id="pay-ref" data-pay="reference" value="${esc(p.reference)}"></div></div>
      <button type="button" class="btn primary xl plein" data-act="pay-valider">Enregistrer l'encaissement de <span id="pay-lib">${eur(p.montant)}</span></button>
    </section>`;
  };
  function ecranFait(f, p) {
    const e = A.etatF(f), c = A.contact(f.contactId);
    return `<section class="page paiement"><div class="succes">${ico('cesu')}<h1>${eur(p.montantFait)} encaissés</h1><p>${esc(p.mode)} · facture ${esc(f.numero)} · ${esc(A.nomContact(c))}</p>
      <p class="sub">${e.reste > 0.005 ? `Reste à payer : <strong>${eur(e.reste)}</strong>` : 'Facture entièrement réglée.'}</p>
      <div class="actions-ligne centre"><button type="button" class="btn primary" data-act="voir-recu" data-id="${p.paiementId}">${ico('factures')}Reçu</button>
      ${c?.tel ? `<a class="btn" href="${A.smsLien(c.tel, `Bonjour, nous avons bien reçu votre paiement de ${eur(p.montantFait)} pour la facture ${f.numero}. Merci ! ${A.S.settings.nom}`)}">${ico('sms')}Confirmer par SMS</a>` : ''}
      ${e.reste > 0.005 ? `<button type="button" class="btn" data-act="pay-encore">Encaisser le reste</button>` : ''}<a class="btn ghost" href="#encaisser">Terminé</a></div></div></section>`;
  }
  document.addEventListener('input', e => {
    const k = e.target.dataset && e.target.dataset.pay; if (!k || !A.ui.pay) return;
    const p = A.ui.pay;
    if (k === 'montant') { p.montant = Math.max(0, C.num(e.target.value)); const l = $('#pay-lib'); if (l) l.textContent = eur(p.montant); }
    else p[k] = e.target.value;
    if (k === 'remis') { const r = $('#pay-rendu'); if (r) r.textContent = eur(Math.max(0, C.num(p.remis) - p.montant)); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'pay-montant' && ['Lien de paiement', 'Virement', 'CB sans contact (téléphone)'].includes(A.ui.pay?.mode)) { A.garderDefilement = true; A.rendre(); } });
  A.actions['pay-mode'] = el => { A.ui.pay.mode = el.dataset.mode; A.garderDefilement = true; A.rendre(); };
  A.actions['pay-valider'] = () => {
    const p = A.ui.pay, f = A.S.factures.find(x => x.id === p.fid), e = A.etatF(f);
    if (!(p.montant > 0)) { A.toast('Indiquez le montant encaissé.', 'err'); return; }
    if (p.montant > e.reste + 0.005) { A.toast(`Le montant dépasse le reste à payer (${eur(e.reste)}).`, 'err'); return; }
    const r = { id: A.uid('r'), factureId: f.id, date: p.date || A.auj(), montant: C.r2(p.montant), mode: p.mode, reference: p.reference || (p.mode === 'Espèces' && p.remis ? `Remis ${eur(C.num(p.remis))}` : '') };
    A.S.paiements.push(r); A.modifie();
    Object.assign(p, { fait: true, montantFait: r.montant, paiementId: r.id });
    A.toast('Encaissement enregistré'); A.rendre();
  };
  A.actions['pay-encore'] = () => { const id = A.ui.pay.fid; A.ui.pay = null; A.rendre(); void id; };
  A.actions.copier = el => A.copier(el.dataset.txt);
  // Quitter l'écran « encaissé » remet l'écran à zéro pour la prochaine fois
  window.addEventListener('hashchange', () => { if (A.ui.pay?.fait && !location.hash.startsWith('#paiement-')) A.ui.pay = null; });

  // ================= LOCATION DE MATÉRIEL =================
  const dispo = (m, jour) => A.S.locations.find(l => ['réservée', 'en cours'].includes(l.statut) && l.lignes.some(x => x.materielId === m.id) && l.debut <= jour && jour <= l.fin);
  A.vues.locations = () => {
    const ong = A.ui.locOnglet, a = A.auj();
    let contenu;
    if (ong === 'parc') {
      contenu = `<div class="rows">${A.S.materiel.map(m => {
        const l = dispo(m, a), prochaine = A.S.locations.filter(x => x.statut === 'réservée' && x.debut > a && x.lignes.some(y => y.materielId === m.id)).sort((x, y) => x.debut.localeCompare(y.debut))[0];
        return `<button type="button" class="row" data-act="modifier-materiel" data-id="${m.id}"><div class="row-main"><strong>${esc(m.nom)}</strong><span class="sub">${esc([m.ref, m.categorie].filter(Boolean).join(' · '))} · caution ${eur(m.caution)}</span></div>
          <div class="row-end"><span class="num">${eur(m.tarifJour)} / jour</span>${m.actif === false ? A.pill('Hors service', 'gris') : l ? A.pill((l.statut === 'en cours' ? 'Loué' : 'Réservé') + ' → ' + fr(l.fin), 'ambre') : A.pill('Disponible', 'vert')}${prochaine && !l ? `<span class="sub">réservé le ${fr(prochaine.debut)}</span>` : ''}</div></button>`;
      }).join('') || A.vide('Aucun matériel.')}</div>`;
    } else {
      const f = A.ui.locFiltre;
      const liste = A.S.locations.filter(l => f === 'toutes' || (f === 'actives' ? ['réservée', 'en cours'].includes(l.statut) : l.statut === f))
        .sort((x, y) => (x.statut === 'en cours' ? -1 : 0) - (y.statut === 'en cours' ? -1 : 0) || y.debut.localeCompare(x.debut));
      contenu = `${A.chips('locFiltre', f, [['actives', 'En cours et réservées'], ['rendue', 'À facturer'], ['facturée', 'Facturées'], ['toutes', 'Toutes']])}
        <div class="rows">${liste.map(l => { const retard = l.statut === 'en cours' && l.fin < a; return `<a class="row" href="#location-${l.id}"><div class="row-main"><strong>${esc(A.nomsMateriel(l))}</strong><span class="sub">${esc(l.numero)} · ${esc(A.nomContact(A.contact(l.contactId)))} · ${fr(l.debut)} → ${fr(l.fin)}</span></div>
          <div class="row-end"><span class="num">${eur(C.totaux(C.lignesLocation(l, A.S.materiel)).ttc)}</span>${retard ? A.pill('Retour en retard', 'rouge') : A.pillStatut(l.statut)}</div></a>`; }).join('') || A.vide('Aucune location.', '<button type="button" class="btn primary" data-act="nouvelle-location">Nouvelle location</button>')}</div>`;
    }
    return `<section class="page"><div class="page-head"><div><h1>Location de matériel</h1><p class="sub">${A.S.materiel.filter(m => m.actif !== false && !dispo(m, a)).length} matériel(s) disponible(s) aujourd'hui sur ${A.S.materiel.filter(m => m.actif !== false).length}</p></div>
      <div class="actions-ligne">${ong === 'parc' ? `<button type="button" class="btn" data-act="nouveau-materiel">${ico('plus')}<span>Matériel</span></button>` : ''}<button type="button" class="btn primary" data-act="nouvelle-location">${ico('plus')}<span>Location</span></button></div></div>
      <div class="onglets">${[['locations', 'Locations'], ['parc', 'Parc matériel']].map(([v, l]) => `<button type="button" class="onglet${ong === v ? ' on' : ''}" data-act="chip" data-nom="locOnglet" data-v="${v}">${l}</button>`).join('')}</div>
      ${contenu}</section>`;
  };
  function formMateriel(m) {
    const n = !m; m = m || { tva: 20, actif: true };
    A.fenetre(n ? 'Nouveau matériel' : 'Modifier le matériel', `<div class="grid2">
      ${champ('Nom', 'nom', m.nom, { cls: 'span2' })}${champ('Référence / n° de parc', 'ref', m.ref)}${champ('Catégorie', 'categorie', m.categorie)}
      ${champ('Tarif journée HT', 'tarifJour', m.tarifJour, { type: 'number' })}${champ('Tarif demi-journée HT', 'tarifDemi', m.tarifDemi, { type: 'number' })}
      ${champ('Tarif week-end HT', 'tarifWeekend', m.tarifWeekend, { type: 'number' })}${champ('Tarif semaine HT', 'tarifSemaine', m.tarifSemaine, { type: 'number' })}
      ${champ('Caution (€)', 'caution', m.caution, { type: 'number' })}${champ('TVA', 'tva', m.tva ?? 20, { type: 'select', opts: [[20, '20 %'], [10, '10 %'], [0, '0 %']] })}
      ${champ('En service (proposé à la location)', 'actif', m.actif !== false, { type: 'checkbox', cls: 'span2' })}
      ${champ('Notes (entretien, n° de série, état…)', 'notes', m.notes, { type: 'textarea', cls: 'span2' })}</div>`,
    { pied: n ? '' : `<button type="button" class="lien-danger" data-act="supprimer-materiel" data-id="${m.id}">Supprimer</button>`, valider: v => {
      if (!v.nom) { A.toast('Le nom est obligatoire.', 'err'); return false; }
      v.tva = C.num(v.tva);
      if (n) A.S.materiel.push({ id: A.uid('m'), ...v }); else Object.assign(m, v);
      A.modifie(); A.toast('Matériel enregistré'); A.garderDefilement = true; A.rendre();
    } });
  }
  A.actions['nouveau-materiel'] = () => formMateriel(null);
  A.actions['modifier-materiel'] = el => formMateriel(A.S.materiel.find(m => m.id === el.dataset.id));
  A.actions['supprimer-materiel'] = el => {
    if (A.S.locations.some(l => l.lignes.some(x => x.materielId === el.dataset.id))) { A.toast('Ce matériel figure dans des locations : passez-le « hors service » plutôt.', 'err'); return; }
    A.S.materiel = A.S.materiel.filter(m => m.id !== el.dataset.id); A.modifie(); A.fermer(); A.rendre();
  };
  A.actions['nouvelle-location'] = el => {
    const c = A.contact(el.dataset.contact), a = A.auj();
    const libre = A.S.materiel.find(m => m.actif !== false && !dispo(m, a));
    const l = { id: A.uid('l'), numero: C.prochainNumero(A.S.compteurs, 'L', a), contactId: c?.id || '', lignes: libre ? [{ materielId: libre.id, qte: 1 }] : [], debut: a, fin: a, formule: 'jour',
      caution: libre ? C.num(libre.caution) : 0, cautionMode: 'Chèque', cautionStatut: 'à recevoir', statut: 'réservée', etatDepart: '', etatRetour: '', notes: '' };
    A.S.locations.push(l); A.modifie(); A.aller('location-' + l.id);
  };

  A.vues.location = id => {
    const l = A.S.locations.find(x => x.id === id); if (!l) return A.vues.locations();
    A.docEdite = l; A.docEditeType = 'location';
    const fin = ['facturée'].includes(l.statut), dis = fin ? ' disabled' : '';
    const f = l.factureId && A.S.factures.find(x => x.id === l.factureId);
    return `<section class="page editeur">
      <a class="retour" href="#locations">‹ Locations</a>
      <div class="page-head"><div><h1>Location ${esc(l.numero)}</h1><p class="sub">${A.pillStatut(l.statut)}</p></div>
        <div class="actions-ligne"><button type="button" class="btn" data-act="voir-contrat">${ico('oeil')}<span>Contrat</span></button><button type="button" class="btn" data-act="signer-contrat">${ico('plume')}<span>Faire signer</span></button>
        ${l.statut === 'réservée' ? `<button type="button" class="btn primary" data-act="loc-depart">Départ du matériel</button>` : ''}
        ${l.statut === 'en cours' ? `<button type="button" class="btn primary" data-act="loc-retour">Retour du matériel</button>` : ''}
        ${l.statut === 'rendue' ? `<button type="button" class="btn primary" data-act="loc-facturer">${ico('factures')}<span>Facturer</span></button>` : ''}
        ${f ? `<a class="btn primary" href="#facture-${f.id}">Voir la facture</a>` : ''}</div></div>
      <div class="bloc"><div class="grid2">
        ${A.selectClient(l, fin)}
        <div class="field"><label for="l-debut">Début</label><input type="date" id="l-debut" data-k="debut" data-redessine value="${esc(l.debut)}"${dis}></div>
        <div class="field"><label for="l-fin">Fin (retour prévu)</label><input type="date" id="l-fin" data-k="fin" data-redessine value="${esc(l.fin)}"${dis}></div>
        <div class="field span2"><label for="l-formule">Formule</label><select id="l-formule" data-k="formule" data-redessine${dis}>${[['jour', 'À la journée'], ['demi', 'Demi-journée'], ['weekend', 'Week-end'], ['semaine', 'À la semaine']].map(([v, t]) => `<option value="${v}"${l.formule === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      </div></div>
      <div class="bloc"><h2>Matériel</h2><div id="loc-conflits"></div>
        <div class="rows">${l.lignes.map((x, i) => `<div class="row loc-ligne"><select aria-label="Matériel" data-loc-mat="${i}"${dis}>${A.S.materiel.filter(m => m.actif !== false || m.id === x.materielId).map(m => `<option value="${m.id}"${m.id === x.materielId ? ' selected' : ''}>${esc(m.nom)} — ${eur(m.tarifJour)}/j</option>`).join('')}</select>
          <label class="qte">Qté <input data-loc-qte="${i}" value="${esc(x.qte || 1)}" inputmode="numeric"${dis}></label>${fin ? '' : `<button type="button" class="icon-btn" data-act="loc-suppr" data-i="${i}" aria-label="Retirer">${ico('corbeille')}</button>`}</div>`).join('') || A.vide('Ajoutez le matériel loué.')}</div>
        ${fin ? '' : `<button type="button" class="btn" data-act="loc-ajout">${ico('plus')}Ajouter du matériel</button>`}
        <div id="loc-total"></div></div>
      <div class="bloc"><h2>Caution et état du matériel</h2><div class="grid2">
        <div class="field"><label for="l-caution">Caution (€)</label><input id="l-caution" type="number" step="any" inputmode="decimal" data-k="caution" value="${esc(l.caution)}"${dis}></div>
        <div class="field"><label for="l-cmode">Forme de la caution</label><select id="l-cmode" data-k="cautionMode"${dis}>${['Chèque', 'Empreinte CB', 'Espèces', 'Pièce d\'identité', 'Aucune'].map(v => `<option${l.cautionMode === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label for="l-cst">Caution</label><select id="l-cst" data-k="cautionStatut">${['à recevoir', 'déposée', 'restituée', 'encaissée (dommages)'].map(v => `<option${l.cautionStatut === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"></div>
        <div class="field span2"><label for="l-edep">État au départ (plein, accessoires, dégâts existants…)</label><textarea id="l-edep" data-k="etatDepart" rows="2">${esc(l.etatDepart)}</textarea></div>
        <div class="field span2"><label for="l-eret">État au retour</label><textarea id="l-eret" data-k="etatRetour" rows="2">${esc(l.etatRetour)}</textarea></div>
        <div class="field span2"><label for="l-notes">Notes (livraison, horaires…)</label><textarea id="l-notes" data-k="notes" rows="2">${esc(l.notes)}</textarea></div>
      </div></div>
      ${fin ? '' : '<div class="actions-ligne fin"><button type="button" class="lien-danger" data-act="loc-supprimer">Supprimer la location</button></div>'}
    </section>`;
  };
  A.majLocation = () => {
    const l = A.docEdite; if (!l || A.docEditeType !== 'location') return;
    const t = C.totaux(C.lignesLocation(l, A.S.materiel), { franchise: A.S.settings.franchise }), j = C.nbJours(l.debut, l.fin);
    const z = $('#loc-total'); if (z) z.innerHTML = `<dl class="totaux"><dt>Durée</dt><dd>${j} jour${j > 1 ? 's' : ''}</dd><dt>Total HT</dt><dd>${eur(t.ht)}</dd><dt class="ttc">Total TTC</dt><dd class="ttc">${eur(t.ttc)}</dd><dt>Caution</dt><dd>${eur(l.caution)}</dd></dl>`;
    const cf = C.conflits(l, A.S.locations), zc = $('#loc-conflits');
    if (zc) zc.innerHTML = l.fin < l.debut ? `<div class="bandeau rouge">La date de fin est avant la date de début.</div>` : cf.length && ['réservée', 'en cours'].includes(l.statut) ? `<div class="bandeau rouge">${ico('materiel')}<div>Déjà loué ou réservé sur cette période : ${cf.map(o => `<a href="#location-${o.id}">${esc(o.numero)}</a> (${esc(A.nomContact(A.contact(o.contactId)))}, ${fr(o.debut)} → ${fr(o.fin)})`).join(', ')}</div></div>` : '';
  };
  const _rendre = A.rendre;
  A.rendre = function () { _rendre(); if (location.hash.startsWith('#location-')) A.majLocation(); };
  document.addEventListener('change', e => {
    const l = A.docEdite; if (!l || A.docEditeType !== 'location') return;
    const d = e.target.dataset;
    if (d.locMat !== undefined) { l.lignes[+d.locMat].materielId = e.target.value; const m = A.S.materiel.find(x => x.id === e.target.value); if (m && l.lignes.length === 1) l.caution = C.num(m.caution); A.redessiner(); }
    if (d.locQte !== undefined) { l.lignes[+d.locQte].qte = Math.max(1, C.num(e.target.value) || 1); A.modifie(); A.majLocation(); }
  });
  A.actions['loc-ajout'] = () => { const l = A.docEdite, pris = new Set(l.lignes.map(x => x.materielId)); const m = A.S.materiel.find(x => x.actif !== false && !pris.has(x.id)) || A.S.materiel[0]; if (!m) { A.toast('Ajoutez d\'abord du matériel dans le parc.', 'err'); return; } l.lignes.push({ materielId: m.id, qte: 1 }); l.caution = C.num(l.caution) + C.num(m.caution); A.redessiner(); };
  A.actions['loc-suppr'] = el => { A.docEdite.lignes.splice(+el.dataset.i, 1); A.redessiner(); };
  A.actions['loc-supprimer'] = async () => { const l = A.docEdite; if (!await A.demander(`Supprimer la location ${l.numero} ?`, { oui: 'Supprimer', danger: true })) return; A.S.locations = A.S.locations.filter(x => x !== l); A.modifie(); A.aller('locations'); };
  A.actions['loc-depart'] = () => {
    const l = A.docEdite;
    if (!l.contactId || !l.lignes.length) { A.toast('Choisissez le client et le matériel.', 'err'); return; }
    if (C.conflits(l, A.S.locations).some(o => o.statut === 'en cours')) { A.toast('Ce matériel est encore dehors : enregistrez d\'abord son retour.', 'err'); return; }
    l.statut = 'en cours'; if (l.cautionStatut === 'à recevoir' && l.cautionMode !== 'Aucune') l.cautionStatut = 'déposée';
    A.modifie(); A.toast('Départ enregistré'); A.rendre();
  };
  A.actions['loc-retour'] = () => {
    const l = A.docEdite, a = A.auj();
    A.fenetre('Retour du matériel', `<div class="grid2">${champ('Date de retour', 'retourLe', a, { type: 'date' })}
      ${champ('Caution', 'cautionStatut', 'restituée', { type: 'select', opts: ['restituée', 'encaissée (dommages)', 'déposée'] })}
      ${champ('État au retour', 'etatRetour', l.etatRetour, { type: 'textarea', cls: 'span2' })}
      ${champ('Facturer les jours réels si le retour est en retard', 'ajuster', true, { type: 'checkbox', cls: 'span2' })}</div>`,
    { libelle: 'Enregistrer le retour', valider: v => {
      l.retourLe = v.retourLe; l.etatRetour = v.etatRetour; l.cautionStatut = v.cautionStatut; l.statut = 'rendue';
      if (v.ajuster && v.retourLe > l.fin) { l.fin = v.retourLe; if (l.formule !== 'jour' && l.formule !== 'semaine') l.formule = 'jour'; }
      A.modifie(); A.toast('Retour enregistré'); A.rendre();
    } });
  };
  A.actions['loc-facturer'] = () => {
    const l = A.docEdite;
    const f = A.nouvelleFacture({ contactId: l.contactId, objet: 'Location de matériel ' + l.numero, locationId: l.id, lignes: C.lignesLocation(l, A.S.materiel), intervention: l.debut });
    l.factureId = f.id; l.statut = 'facturée'; A.modifie(); A.toast('Facture créée en brouillon'); A.aller('facture-' + f.id);
  };
  A.actions['voir-contrat'] = () => { const l = A.docEdite, c = A.contact(l.contactId); A.docs.afficher('Contrat de location ' + l.numero, A.docs.locationDoc(l), { texte: `Bonjour,\n\nVotre location ${l.numero} : ${A.nomsMateriel(l)} du ${fr(l.debut)} au ${fr(l.fin)}. Caution : ${eur(l.caution)}.\n\n${A.S.settings.nom}${A.S.settings.tel ? '\n' + A.S.settings.tel : ''}`, tel: c?.tel, email: c?.email }); };
  A.actions['signer-contrat'] = () => { const l = A.docEdite; A.signature('Signature du locataire', A.nomContact(A.contact(l.contactId)), (img, nom) => { l.signature = img; l.signataire = nom; A.modifie(); A.toast('Contrat signé'); A.rendre(); }); };

  // ================= ATTESTATIONS CESU / SERVICES À LA PERSONNE =================
  A.vues.cesu = () => {
    const a = A.auj(), defaut = +a.slice(5, 7) <= 3 ? +a.slice(0, 4) - 1 : +a.slice(0, 4);
    const annee = A.ui.anneeCesu || String(defaut);
    const annees = [...new Set([String(defaut), String(+a.slice(0, 4)), ...A.S.paiements.map(p => p.date.slice(0, 4))])].sort().reverse();
    const lignes = A.S.contacts.map(c => ({ c, att: C.attestation(c.id, annee, A.S) })).filter(x => x.att.total > 0 || (x.c.sap && A.ui.cesuTous))
      .sort((x, y) => A.nomContact(x.c).localeCompare(A.nomContact(y.c), 'fr'));
    const tot = lignes.reduce((s, x) => s + x.att.total, 0);
    const s = A.S.settings;
    return `<section class="page"><div class="page-head"><div><h1>Attestations fiscales CESU</h1><p class="sub">Services à la personne : à remettre à chaque client avant le 31 mars pour sa déclaration de revenus (crédit d'impôt de 50 %).</p></div>
      ${lignes.length ? '<button type="button" class="btn primary" data-act="attestations-toutes">' + ico('imprimer') + '<span>Toutes les attestations</span></button>' : ''}</div>
      ${!s.sapNumero || !s.dirigeant ? `<div class="bandeau rouge">${ico('cesu')}<div>Renseignez votre <strong>numéro de déclaration SAP</strong> et le <strong>nom du signataire</strong> dans les <a href="#reglages">réglages</a> : ce sont des mentions obligatoires de l'attestation.</div></div>` : ''}
      <div class="outils">${A.chips('anneeCesu', annee, annees.map(y => [y, 'Année ' + y]))}<label class="check"><input type="checkbox" id="cesu-tous" data-act-check="cesuTous"${A.ui.cesuTous ? ' checked' : ''}><span>Afficher aussi les clients SAP sans paiement</span></label></div>
      <div class="caisse-total"><span>${lignes.filter(x => x.att.total > 0).length} client(s) · total des sommes attestées en ${annee}</span><strong>${eur(tot)}</strong></div>
      <div class="rows">${lignes.map(({ c, att }) => `<div class="row"><a class="row-main" href="#contact-${c.id}"><strong>${esc(A.nomContact(c))}</strong><span class="sub">${att.lignes.length} facture(s) · ${att.heures.toLocaleString('fr-FR')} h${att.cesu ? ' · dont CESU ' + eur(att.cesu) : ''} · crédit estimé ${eur(att.creditEstime)}</span></a>
        <div class="row-end"><strong class="num">${eur(att.total)}</strong><button type="button" class="btn" data-act="attestation" data-id="${c.id}" data-annee="${annee}"${att.total ? '' : ' disabled'}>${ico('cesu')}Attestation</button></div></div>`).join('') || A.vide(`Aucun paiement de services à la personne reçu en ${annee}.`)}</div>
      <p class="aide">Le montant attesté correspond aux sommes effectivement payées dans l'année pour les prestations marquées « SAP » (au prorata quand une facture mélange prestations éligibles et non éligibles : fournitures, création paysagère, location). Les CESU préfinancés sont indiqués à part car ils sont à déduire de la base du crédit d'impôt.</p></section>`;
  };
  document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.actCheck; if (k) { A.ui[k] = e.target.checked; A.garderDefilement = true; A.rendre(); } });
  A.actions['attestations-toutes'] = () => {
    const a = A.auj(), annee = A.ui.anneeCesu || String(+a.slice(5, 7) <= 3 ? +a.slice(0, 4) - 1 : +a.slice(0, 4));
    const ids = A.S.contacts.filter(c => C.attestation(c.id, annee, A.S).total > 0).map(c => c.id);
    A.docs.afficher(`Attestations fiscales ${annee} (${ids.length})`, ids.map(id => A.docs.attestationDoc(id, annee)).join(''));
  };

  // ================= RÉGLAGES =================
  const R = (label, k, opt = {}) => champ(label, 's-' + k, A.S.settings[k], { ...opt, attrs: `data-set="${k}" ${opt.attrs || ''}` });
  A.vues.reglages = () => {
    const s = A.S.settings, ibanOk = !s.iban || C.ibanValide(s.iban);
    return `<section class="page reglages"><div class="page-head"><div><h1>Réglages</h1><p class="sub">Enregistrement automatique. Les données restent sur cet appareil : pensez à la sauvegarde.</p></div></div>
      <div class="bloc"><h2>Entreprise</h2><div class="grid2">
        ${R('Nom commercial', 'nom', { cls: 'span2' })}${R('Forme juridique', 'forme', { type: 'select', opts: ['EI', 'Micro-entreprise', 'EURL', 'SARL', 'SAS', 'SASU', 'Autre'] })}${R('Nom du dirigeant (signataire)', 'dirigeant')}
        ${R('Adresse', 'adresse', { cls: 'span2' })}${R('Code postal', 'cp')}${R('Ville', 'ville')}${R('Téléphone', 'tel', { type: 'tel' })}${R('E-mail', 'email', { type: 'email' })}
        ${R('SIRET', 'siret')}${R('Code APE', 'ape')}${R('RCS / RM', 'rcs')}${R('N° de TVA intracommunautaire', 'tvaIntra')}
        ${R('Assurance RC professionnelle', 'assurance', { cls: 'span2' })}
        <div class="field span2"><label for="s-logo">Logo (sur les documents)</label><div class="inline">${s.logo ? `<img src="${s.logo}" alt="Logo" class="logo-apercu">` : ''}<input type="file" id="s-logo" accept="image/*">${s.logo ? '<button type="button" class="btn ghost" data-act="logo-suppr">Retirer</button>' : ''}</div></div>
      </div></div>
      <div class="bloc"><h2>Services à la personne (CESU)</h2><div class="grid2">
        ${R('N° de déclaration SAP', 'sapNumero', { aide: 'Récépissé de déclaration (nova.entreprises.gouv.fr).' })}${R('Date de la déclaration', 'sapDate', { type: 'date' })}
        ${R('Intervenants (noms séparés par des virgules)', 'intervenants', { cls: 'span2', aide: 'Repris sur les attestations fiscales annuelles.' })}</div></div>
      <div class="bloc"><h2>TVA, devis et factures</h2><div class="grid2">
        ${R('Franchise en base de TVA (art. 293 B du CGI)', 'franchise', { type: 'checkbox', cls: 'span2', aide: 'Micro-entreprise non assujettie : aucune TVA sur les documents émis.' })}
        ${R('Validité des devis (jours)', 'validiteDevis', { type: 'number' })}${R('Délai de paiement (jours, 0 = à réception)', 'delaiPaiement', { type: 'number', aide: '30 jours appliqués par défaut aux professionnels si 0.' })}
        ${R('Mentions sur les devis', 'mentionsDevis', { type: 'textarea', cls: 'span2' })}${R('Mentions sur les factures', 'mentionsFacture', { type: 'textarea', cls: 'span2' })}
        ${R('Pénalités de retard (clients professionnels)', 'penalites', { type: 'textarea', cls: 'span2' })}${R('Conditions générales de location', 'conditionsLocation', { type: 'textarea', cls: 'span2' })}</div></div>
      <div class="bloc"><h2>Encaissement</h2><div class="grid2">
        ${R('IBAN', 'iban', { aide: ibanOk ? 'Sert au QR code de virement sur les factures et à l\'écran Encaisser.' : '<strong class="alerte">IBAN invalide : vérifiez la saisie.</strong>' })}${R('BIC', 'bic')}
        ${R('Titulaire du compte', 'titulaire', { cls: 'span2' })}
        ${R('Lien de paiement par carte', 'lienPaiement', { cls: 'span2', attrs: 'placeholder="https://… (SumUp, Stripe, PayPal, banque)"', aide: 'Affiché en QR code au client ou envoyé par SMS. Variables possibles : {montant} (ex. 49.50), {montant100} (en centimes), {ref} (n° de facture), {client}.' })}
        ${R('Ouverture de l\'appli d\'encaissement sans contact', 'appEncaissement', { cls: 'span2', attrs: 'placeholder="adresse d\'ouverture de votre appli (avec {montant})"', aide: 'Adresse fournie par votre prestataire de paiement pour lancer l\'encaissement « Tap to Pay » avec le montant. Laisser vide si vous ouvrez l\'appli vous-même.' })}</div></div>
      <div class="bloc"><h2>Sauvegarde et données</h2><p class="aide">Les données sont enregistrées dans ce navigateur, sur cet appareil. Exportez régulièrement une sauvegarde, et importez-la sur un autre appareil (ordinateur ↔ téléphone) pour retrouver vos données.</p>
        <div class="actions-ligne"><button type="button" class="btn primary" data-act="sauver">Exporter une sauvegarde</button><label class="btn" for="restaurer">Importer une sauvegarde</label><input type="file" id="restaurer" accept=".json,application/json" hidden>
        <button type="button" class="btn ghost" data-act="export-contacts">Contacts (CSV)</button></div>
        <div class="actions-ligne"><button type="button" class="btn ghost" data-act="charger-demo">Recharger les données d'exemple</button><button type="button" class="lien-danger" data-act="repartir">Repartir de zéro</button></div></div>
      <p class="aide centre">Paysage CRM · ${A.S.contacts.length} contacts · ${A.S.devis.length} devis · ${A.S.factures.length} factures · ${A.S.locations.length} locations</p></section>`;
  };
  document.addEventListener('input', e => {
    const k = e.target.dataset && e.target.dataset.set; if (!k) return;
    A.S.settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? C.num(e.target.value) : e.target.value;
    A.modifie();
  });
  document.addEventListener('change', e => {
    if (e.target.dataset?.set === 'franchise' || e.target.dataset?.set === 'iban') { A.garderDefilement = true; A.rendre(); }
    if (e.target.id === 's-logo' && e.target.files[0]) {
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 360 / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); A.S.settings.logo = cv.toDataURL('image/png'); A.modifie(); A.rendre(); }; img.src = r.result; };
      r.readAsDataURL(e.target.files[0]);
    }
    if (e.target.id === 'restaurer' && e.target.files[0]) {
      const r = new FileReader();
      r.onload = async () => {
        let d; try { d = JSON.parse(r.result); } catch (x) { A.toast('Ce fichier n\'est pas une sauvegarde Paysage CRM.', 'err'); return; }
        if (!d || !Array.isArray(d.factures) || !d.settings) { A.toast('Ce fichier n\'est pas une sauvegarde Paysage CRM.', 'err'); return; }
        if (!await A.demander(`Remplacer toutes les données de cet appareil par la sauvegarde (${d.contacts?.length || 0} contacts, ${d.factures.length} factures) ?`, { oui: 'Remplacer', danger: true })) return;
        A.S = d; A.S.settings = Object.assign(window.Demo.reglagesDefaut(), d.settings); A.S.mainOeuvre = d.mainOeuvre || window.Demo.mainOeuvre(); A.modifie(); A.toast('Sauvegarde importée'); A.aller('accueil');
      };
      r.readAsText(e.target.files[0]);
    }
  });
  A.actions['logo-suppr'] = () => { A.S.settings.logo = ''; A.modifie(); A.rendre(); };
  A.actions.sauver = () => A.telecharger(`paysage-crm-sauvegarde-${A.auj()}.json`, JSON.stringify(A.S), 'application/json');
  A.actions['export-contacts'] = () => {
    const l = [['Type', 'Civilité', 'Prénom', 'Nom', 'Société', 'Téléphone', 'Téléphone 2', 'E-mail', 'Adresse', 'CP', 'Ville', 'SAP', 'Notes']].concat(A.S.contacts.map(c => [c.type, c.civilite, c.prenom, c.nom, c.societe, c.tel, c.tel2, c.email, c.adresse, c.cp, c.ville, c.sap ? 'oui' : 'non', c.notes]));
    A.telecharger('contacts.csv', '﻿' + C.csv(l), 'text/csv');
  };
  A.actions['charger-demo'] = async () => { if (!await A.demander('Remplacer toutes les données par les données d\'exemple ?', { oui: 'Remplacer', danger: true })) return; A.S = window.Demo.donnees(); A.modifie(); A.aller('accueil'); };
  A.actions.repartir = async () => {
    if (!await A.demander('Effacer clients, devis, factures, encaissements et locations ? La bibliothèque de prix et le parc de matériel sont conservés, ainsi que vos réglages s\'ils ne sont pas ceux de l\'exemple.', { oui: 'Tout effacer', danger: true })) return;
    const v = window.Demo.vide(); if (!A.S.demo) v.settings = A.S.settings; v.prix = A.S.prix; v.materiel = A.S.materiel; v.mainOeuvre = A.S.mainOeuvre; A.S = v; A.modifie(); A.toast('Données effacées. Commencez par vos réglages.'); A.aller('reglages');
  };

  A.demarrer();
})();
