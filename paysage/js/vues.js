// Paysage CRM : écrans accueil, contacts, devis, factures (éditeur de lignes partagé), bibliothèque de prix.
(function () {
  'use strict';
  const C = window.Calc, A = window.App;
  const { esc, ico, champ, $, $$ } = A;
  const eur = C.eur, fr = C.fr;
  A.ui = { contactsFiltre: 'tous', devisFiltre: 'tous', facturesFiltre: 'tous', prixCat: 'toutes', q: {} };
  A.filtres = {};

  const pill = (txt, cls) => `<span class="pill ${cls || ''}">${esc(txt)}</span>`;
  const CLS_STATUT = { 'brouillon': 'gris', 'envoyé': 'bleu', 'accepté': 'vert', 'refusé': 'rouge', 'expiré': 'ambre', 'à payer': 'bleu', 'partielle': 'ambre', 'en retard': 'rouge', 'payée': 'vert', 'annulée': 'gris', 'avoir': 'gris', 'réservée': 'bleu', 'en cours': 'ambre', 'rendue': 'vert', 'facturée': 'gris' };
  const pillStatut = s => pill(s, CLS_STATUT[s]);
  A.pillStatut = pillStatut; A.pill = pill;
  const etatF = f => C.etatFacture(f, A.S.paiements, A.auj());
  A.etatF = etatF;
  const statutDevis = d => d.statut === 'envoyé' && C.ajouterJours(d.date, d.validite || 30) < A.auj() ? 'expiré' : d.statut;
  const chercher = (txt, q) => !q || String(txt).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  A.chercher = chercher;

  function chips(nom, valeur, options) {
    return `<div class="chips" role="group">${options.map(([v, l]) => `<button type="button" class="chip${v === valeur ? ' on' : ''}" data-act="chip" data-nom="${nom}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  }
  A.chips = chips;
  A.actions.chip = el => { A.ui[el.dataset.nom] = el.dataset.v; A.garderDefilement = true; A.rendre(); };
  const recherche = (nom, ph) => `<div class="search">${ico('oeil')}<input type="search" id="q-${nom}" placeholder="${esc(ph)}" value="${esc(A.ui.q[nom] || '')}" data-filtre="${nom}" autocomplete="off"></div>`;
  A.recherche = recherche;
  document.addEventListener('input', e => {
    const f = e.target.dataset && e.target.dataset.filtre;
    if (f && A.filtres[f]) { A.ui.q[f] = e.target.value; const zone = e.target.closest('.sheet, .page') || document; const l = $('#liste', zone); if (l) l.innerHTML = A.filtres[f](); }
  });
  const vide = (txt, action = '') => `<div class="vide">${ico('feuille')}<p>${txt}</p>${action}</div>`;
  A.vide = vide;

  // ================= ACCUEIL =================
  A.vues.accueil = () => {
    const S = A.S, a = A.auj(), mois = a.slice(0, 7), annee = a.slice(0, 4);
    const encMois = S.paiements.filter(p => p.date.slice(0, 7) === mois).reduce((s, p) => s + C.num(p.montant), 0);
    const encAn = S.paiements.filter(p => p.date.slice(0, 4) === annee).reduce((s, p) => s + C.num(p.montant), 0);
    const ouvertes = S.factures.map(f => ({ f, e: etatF(f) })).filter(x => ['à payer', 'partielle', 'en retard'].includes(x.e.statut));
    const du = ouvertes.reduce((s, x) => s + x.e.reste, 0), retard = ouvertes.filter(x => x.e.statut === 'en retard');
    const attente = S.devis.filter(d => statutDevis(d) === 'envoyé');
    const montantAttente = attente.reduce((s, d) => s + C.totaux(d.lignes, { franchise: S.settings.franchise }).ttc, 0);
    const enCours = S.locations.filter(l => l.statut === 'en cours'), reservees = S.locations.filter(l => l.statut === 'réservée').sort((x, y) => x.debut.localeCompare(y.debut));
    const sansReglages = !S.settings.nom || !S.settings.siret;
    return `<section class="page">
      <div class="page-head"><div><p class="eyebrow">${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${esc(S.settings.nom || 'Paysage CRM')}</h1></div></div>
      ${S.demo ? `<div class="bandeau">${ico('feuille')}<div><strong>Données d'exemple.</strong> Explorez librement : clients, devis, factures et locations sont fictifs. Quand vous êtes prêt, ouvrez <a href="#reglages">Réglages</a> et choisissez « Repartir de zéro ».<div class="actions-ligne" style="margin-top:8px"><button type="button" class="btn primary" data-act="guide-test">Guide de test (5 min)</button></div></div></div>`
        : sansReglages ? `<div class="bandeau">${ico('reglages')}<div>Complétez vos <a href="#reglages">informations d'entreprise</a> (SIRET, n° SAP, IBAN) : elles apparaissent sur les devis, factures et attestations.</div></div>` : ''}
      <div class="actions-rapides">
        <button type="button" class="qa qa-main" data-act="aller" data-h="encaisser">${ico('encaisser')}<span>Encaisser</span></button>
        <button type="button" class="qa" data-act="nouveau-devis">${ico('devis')}<span>Nouveau devis</span></button>
        <button type="button" class="qa" data-act="nouvelle-facture">${ico('factures')}<span>Nouvelle facture</span></button>
        <button type="button" class="qa" data-act="nouvelle-location">${ico('materiel')}<span>Louer du matériel</span></button>
        <button type="button" class="qa" data-act="nouveau-contact">${ico('contacts')}<span>Nouveau contact</span></button>
      </div>
      <div class="kpis">
        <a class="kpi" href="#encaisser"><span class="kpi-l">Encaissé ce mois</span><strong>${eur(encMois)}</strong><span class="kpi-s">${eur(encAn)} depuis janvier</span></a>
        <a class="kpi" href="#factures"><span class="kpi-l">Reste à encaisser</span><strong>${eur(du)}</strong><span class="kpi-s ${retard.length ? 'alerte' : ''}">${retard.length} facture${retard.length > 1 ? 's' : ''} en retard</span></a>
        <a class="kpi" href="#devis"><span class="kpi-l">Devis en attente</span><strong>${eur(montantAttente)}</strong><span class="kpi-s">${attente.length} devis envoyé${attente.length > 1 ? 's' : ''}</span></a>
        <a class="kpi" href="#locations"><span class="kpi-l">Matériel dehors</span><strong>${enCours.length} / ${S.materiel.filter(m => m.actif !== false).length}</strong><span class="kpi-s">${reservees.length} réservation${reservees.length > 1 ? 's' : ''} à venir</span></a>
      </div>
      <div class="cols">
        <div class="bloc"><div class="bloc-head"><h2>À encaisser</h2><a href="#encaisser">Tout voir</a></div>
          <div class="rows">${ouvertes.sort((x, y) => (x.e.statut === 'en retard' ? -1 : 0) - (y.e.statut === 'en retard' ? -1 : 0)).slice(0, 6).map(({ f, e }) => `
            <a class="row" href="#paiement-${f.id}"><div class="row-main"><strong>${esc(A.nomContact(A.contact(f.contactId)))}</strong><span class="sub">${esc(f.numero)} · ${esc(f.objet)}</span></div>
            <div class="row-end"><strong class="num">${eur(e.reste)}</strong>${pillStatut(e.statut)}</div></a>`).join('') || vide('Rien à encaisser. Tout est réglé.')}</div></div>
        <div class="bloc"><div class="bloc-head"><h2>Matériel : départs et retours</h2><a href="#locations">Locations</a></div>
          <div class="rows">${[...enCours.map(l => ({ l, quand: l.fin, txt: 'Retour prévu le ' + fr(l.fin), alerte: l.fin < a })), ...reservees.slice(0, 4).map(l => ({ l, quand: l.debut, txt: 'Départ le ' + fr(l.debut) }))].map(({ l, txt, alerte }) => `
            <a class="row" href="#location-${l.id}"><div class="row-main"><strong>${esc(nomsMateriel(l))}</strong><span class="sub">${esc(A.nomContact(A.contact(l.contactId)))}</span></div>
            <div class="row-end"><span class="sub ${alerte ? 'alerte' : ''}">${alerte ? 'En retard · ' : ''}${txt}</span>${pillStatut(l.statut)}</div></a>`).join('') || vide('Aucun matériel loué ni réservé.')}</div></div>
        <div class="bloc"><div class="bloc-head"><h2>Devis à relancer</h2><a href="#devis">Devis</a></div>
          <div class="rows">${attente.map(d => ({ d, c: A.contact(d.contactId) })).map(({ d, c }) => `
            <div class="row"><a class="row-main" href="#devis-${d.id}"><strong>${esc(A.nomContact(c))}</strong><span class="sub">${esc(d.objet)} · envoyé le ${fr(d.date)}</span></a>
            <div class="row-end"><strong class="num">${eur(C.totaux(d.lignes, { franchise: S.settings.franchise }).ttc)}</strong>${c?.tel ? `<a class="icon-btn vert" href="${A.telLien(c.tel)}" aria-label="Appeler ${esc(A.nomContact(c))}">${ico('tel')}</a>` : ''}</div></div>`).join('') || vide('Aucun devis en attente de réponse.')}</div></div>
      </div></section>`;
  };
  A.actions.aller = el => A.aller(el.dataset.h);
  // Parcours de démonstration à suivre sur le téléphone
  A.actions['guide-test'] = () => {
    const S = A.S, bernard = S.contacts.find(c => c.nom === 'Bernard'), durand = S.contacts.find(c => c.nom === 'Durand');
    const fB = bernard && S.factures.find(f => f.contactId === bernard.id && OUV.includes(etatF(f).statut));
    const loc = S.locations.find(l => l.statut === 'réservée');
    const E = (titre, txt, h, bouton) => `<li><strong>${titre}</strong><p>${txt}</p>${h ? `<a class="btn" href="#${h}" data-act="fermer-aller" data-h="${h}">${bouton}</a>` : ''}</li>`;
    A.fenetre('Guide de test', `<ol class="guide">
      ${E('Encaisser un client', 'Facture en retard de Mme Bernard : touchez « QR virement » (vous pouvez le scanner avec votre appli bancaire, sans valider), puis « Espèces », tapez 300 dans « montant remis » pour voir la monnaie à rendre, et enregistrez. Ouvrez ensuite le reçu.', fB && 'paiement-' + fB.id, 'Ouvrir l\'encaissement')}
      ${E('Faire un devis et le faire signer', 'Choisissez un client, ajoutez « Taille de haie » depuis la bibliothèque, changez la quantité, puis « Faire signer » avec le doigt. Touchez ensuite « Facturer » puis « Émettre et encaisser ».', 'devis', 'Aller aux devis')}
      ${E('Appeler ou écrire à un client', 'Fiche de Mme Durand : boutons Appeler, SMS et Itinéraire. Les numéros d\'exemple sont fictifs (06 39 98…, réservés à la fiction).', durand && 'contact-' + durand.id, 'Ouvrir la fiche')}
      ${E('Louer du matériel', 'Réservation de la mini-pelle : « Départ du matériel », puis « Retour du matériel », puis « Facturer ». Essayez aussi « Contrat » et la signature du locataire.', loc && 'location-' + loc.id, 'Ouvrir la location')}
      ${E('Attestation fiscale CESU', 'Ouvrez l\'attestation de Mme Durand ou de M. Lefèvre (part payée en CESU préfinancé indiquée à part).', 'cesu', 'Attestations')}
      ${E('Photos de la zone devisée', 'Dans un devis, touchez « Prendre une photo » (ou « Depuis la galerie »), puis entourez au doigt la haie ou le massif à traiter, point par point. Ajoutez une légende : la photo est jointe au devis en annexe (« Aperçu / PDF »).', 'devis', 'Aller aux devis')}
      ${E('Bibliothèque et main-d\'œuvre', 'Onglet « Biblio » : prestations, postes de main-d\'œuvre (taux de vente et coût horaire) et matériel de location. Ajoutez un poste de main-d\'œuvre à un devis : la marge apparaît sous les totaux.', 'prix', 'Bibliothèque')}
      </ol><p class="aide">Pour recommencer le test : Réglages › « Recharger les données d'exemple ». Dans cet aperçu en ligne, l'impression PDF et les téléchargements sont désactivés ; ils fonctionnent dans l'application installée.</p>`);
  };
  const OUV = ['à payer', 'partielle', 'en retard'];
  function nomsMateriel(l) { return (l.lignes || []).map(x => (A.S.materiel.find(m => m.id === x.materielId) || {}).nom).filter(Boolean).join(', ') || 'Matériel'; }
  A.nomsMateriel = nomsMateriel;

  // ================= CONTACTS =================
  A.filtres.contacts = () => {
    const q = A.ui.q.contacts || '', f = A.ui.contactsFiltre;
    const liste = A.S.contacts.filter(c => (f === 'tous' || (f === 'sap' ? c.sap : c.type === f))
      && chercher([A.nomContact(c), c.societe, c.nom, c.prenom, c.ville, c.tel, c.email].join(' '), q))
      .sort((a, b) => A.nomContact(a).localeCompare(A.nomContact(b), 'fr'));
    return liste.map(c => {
      const du = A.S.factures.filter(x => x.contactId === c.id).reduce((s, x) => { const e = etatF(x); return s + (['à payer', 'partielle', 'en retard'].includes(e.statut) ? e.reste : 0); }, 0);
      return `<div class="row"><a class="row-main" href="#contact-${c.id}"><strong>${esc(A.nomContact(c))}</strong><span class="sub">${esc([c.ville, c.tel].filter(Boolean).join(' · '))}</span></a>
        <div class="row-end">${du > 0 ? `<span class="num alerte">${eur(du)} dû</span>` : ''}${c.sap ? pill('SAP', 'vert') : ''}${c.type === 'professionnel' ? pill('Pro', 'bleu') : ''}
        ${c.tel ? `<a class="icon-btn vert" href="${A.telLien(c.tel)}" aria-label="Appeler">${ico('tel')}</a><a class="icon-btn" href="${A.smsLien(c.tel)}" aria-label="SMS">${ico('sms')}</a>` : ''}</div></div>`;
    }).join('') || vide(q ? 'Aucun contact ne correspond.' : 'Aucun contact pour l\'instant.', '<button type="button" class="btn primary" data-act="nouveau-contact">Ajouter un contact</button>');
  };
  A.vues.contacts = () => `<section class="page">
    <div class="page-head"><h1>Contacts</h1><button type="button" class="btn primary" data-act="nouveau-contact">${ico('plus')}<span>Nouveau</span></button></div>
    <div class="outils">${recherche('contacts', 'Nom, ville, téléphone…')}${chips('contactsFiltre', A.ui.contactsFiltre, [['tous', 'Tous'], ['particulier', 'Particuliers'], ['professionnel', 'Professionnels'], ['sap', 'Services à la personne']])}</div>
    <div class="rows" id="liste">${A.filtres.contacts()}</div></section>`;

  function formContact(c, apres) {
    const n = !c; c = c || { type: 'particulier', sap: true, civilite: 'Mme' };
    A.fenetre(n ? 'Nouveau contact' : 'Modifier le contact', `<div class="grid2">
      ${champ('Type', 'type', c.type, { type: 'select', opts: [['particulier', 'Particulier'], ['professionnel', 'Professionnel']] })}
      ${champ('Civilité', 'civilite', c.civilite, { type: 'select', opts: ['', 'Mme', 'M.', 'M. et Mme', 'Mmes', 'MM.'] })}
      ${champ('Prénom', 'prenom', c.prenom, { attrs: 'autocomplete="off"' })}${champ('Nom', 'nom', c.nom, { attrs: 'autocomplete="off"' })}
      ${champ('Société / copropriété', 'societe', c.societe, { cls: 'span2' })}
      ${champ('Téléphone', 'tel', c.tel, { type: 'tel', attrs: 'inputmode="tel"' })}${champ('Autre téléphone', 'tel2', c.tel2, { type: 'tel' })}
      ${champ('E-mail', 'email', c.email, { type: 'email', cls: 'span2' })}
      ${champ('Adresse', 'adresse', c.adresse, { cls: 'span2' })}${champ('Code postal', 'cp', c.cp, { attrs: 'inputmode="numeric"' })}${champ('Ville', 'ville', c.ville)}
      ${champ('Client particulier en services à la personne (attestation fiscale annuelle)', 'sap', c.sap, { type: 'checkbox', cls: 'span2' })}
      ${champ('Notes (accès, portail, habitudes…)', 'notes', c.notes, { type: 'textarea', cls: 'span2' })}</div>`,
    { valider: v => {
      if (!v.nom && !v.societe && !v.prenom) { A.toast('Indiquez au moins un nom ou une société.', 'err'); return false; }
      if (n) { c = { id: A.uid('c'), cree: A.auj(), ...v }; A.S.contacts.push(c); } else Object.assign(c, v);
      A.modifie(); A.toast(n ? 'Contact ajouté' : 'Contact enregistré');
      if (apres) apres(c); else A.aller('contact-' + c.id);
    } });
  }
  A.formContact = formContact;
  A.actions['nouveau-contact'] = () => formContact(null);
  A.actions['modifier-contact'] = el => formContact(A.contact(el.dataset.id), () => A.rendre());
  A.actions['supprimer-contact'] = async el => {
    const c = A.contact(el.dataset.id);
    if (A.S.factures.some(f => f.contactId === c.id && f.numero)) { A.toast('Ce contact a des factures émises : il doit être conservé.', 'err'); return; }
    if (!await A.demander(`Supprimer ${A.nomContact(c)} et ses devis ?`, { oui: 'Supprimer', danger: true })) return;
    A.S.contacts = A.S.contacts.filter(x => x !== c); A.S.devis = A.S.devis.filter(d => d.contactId !== c.id);
    A.S.factures = A.S.factures.filter(f => f.contactId !== c.id); A.S.locations = A.S.locations.filter(l => l.contactId !== c.id);
    A.modifie(); A.aller('contacts');
  };

  A.vues.contact = id => {
    const c = A.contact(id); if (!c) return A.vues.contacts();
    const fs = A.S.factures.filter(f => f.contactId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const ds = A.S.devis.filter(d => d.contactId === id).sort((a, b) => b.date.localeCompare(a.date));
    const ls = A.S.locations.filter(l => l.contactId === id).sort((a, b) => b.debut.localeCompare(a.debut));
    const du = fs.reduce((s, f) => { const e = etatF(f); return s + (['à payer', 'partielle', 'en retard'].includes(e.statut) ? e.reste : 0); }, 0);
    const adr = A.adresseContact(c);
    const annees = [...new Set(A.S.paiements.filter(p => fs.some(f => f.id === p.factureId)).map(p => p.date.slice(0, 4)))].sort().reverse();
    return `<section class="page">
      <a class="retour" href="#contacts">‹ Contacts</a>
      <div class="page-head"><div><h1>${esc(A.nomContact(c))}</h1><p class="sub">${c.type === 'professionnel' ? 'Professionnel' : 'Particulier'}${c.sap ? ' · services à la personne' : ''}${c.societe && c.type === 'professionnel' && (c.prenom || c.nom) ? ' · ' + esc([c.civilite, c.prenom, c.nom].filter(Boolean).join(' ')) : ''}</p></div>
        <button type="button" class="btn" data-act="modifier-contact" data-id="${c.id}">Modifier</button></div>
      <div class="contact-actions">
        ${c.tel ? `<a class="ca vert" href="${A.telLien(c.tel)}">${ico('tel')}<span>Appeler</span></a><a class="ca" href="${A.smsLien(c.tel)}">${ico('sms')}<span>SMS</span></a>` : ''}
        ${c.email ? `<a class="ca" href="mailto:${esc(c.email)}">${ico('mail')}<span>E-mail</span></a>` : ''}
        ${adr ? `<a class="ca" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adr)}" target="_blank" rel="noopener">${ico('carte')}<span>Itinéraire</span></a>` : ''}
      </div>
      <div class="cols">
        <div class="bloc"><h2>Coordonnées</h2><dl class="dl">
          ${c.tel ? `<dt>Téléphone</dt><dd><span class="selectable">${esc(c.tel)}</span>${c.tel2 ? ' · ' + esc(c.tel2) : ''}</dd>` : ''}
          ${c.email ? `<dt>E-mail</dt><dd class="selectable">${esc(c.email)}</dd>` : ''}
          ${adr ? `<dt>Adresse</dt><dd>${esc(adr)}</dd>` : ''}
          <dt>Solde dû</dt><dd class="${du > 0 ? 'alerte' : ''}"><strong>${eur(du)}</strong></dd>
          ${c.notes ? `<dt>Notes</dt><dd class="pre">${esc(c.notes)}</dd>` : ''}</dl>
          <div class="actions-ligne"><button type="button" class="btn primary" data-act="nouveau-devis" data-contact="${c.id}">Devis</button><button type="button" class="btn" data-act="nouvelle-facture" data-contact="${c.id}">Facture</button><button type="button" class="btn" data-act="nouvelle-location" data-contact="${c.id}">Location</button></div>
          ${c.sap ? `<div class="actions-ligne">${(annees.length ? annees : [A.auj().slice(0, 4)]).map(y => `<button type="button" class="btn ghost" data-act="attestation" data-id="${c.id}" data-annee="${y}">${ico('cesu')}Attestation ${y}</button>`).join('')}</div>` : ''}
          <button type="button" class="lien-danger" data-act="supprimer-contact" data-id="${c.id}">Supprimer ce contact</button></div>
        <div class="bloc"><h2>Factures</h2><div class="rows">${fs.map(f => { const e = etatF(f); return `<a class="row" href="#facture-${f.id}"><div class="row-main"><strong>${esc(f.numero || 'Brouillon')}</strong><span class="sub">${fr(f.date)} · ${esc(f.objet)}</span></div><div class="row-end"><span class="num">${eur(e.ttc)}</span>${pillStatut(e.statut)}</div></a>`; }).join('') || vide('Aucune facture.')}</div>
          <h2>Devis</h2><div class="rows">${ds.map(d => `<a class="row" href="#devis-${d.id}"><div class="row-main"><strong>${esc(d.numero)}</strong><span class="sub">${fr(d.date)} · ${esc(d.objet)}</span></div><div class="row-end"><span class="num">${eur(C.totaux(d.lignes, { franchise: A.S.settings.franchise }).ttc)}</span>${pillStatut(statutDevis(d))}</div></a>`).join('') || vide('Aucun devis.')}</div>
          ${ls.length ? `<h2>Locations</h2><div class="rows">${ls.map(l => `<a class="row" href="#location-${l.id}"><div class="row-main"><strong>${esc(nomsMateriel(l))}</strong><span class="sub">${esc(l.numero)} · ${fr(l.debut)} → ${fr(l.fin)}</span></div><div class="row-end">${pillStatut(l.statut)}</div></a>`).join('')}</div>` : ''}</div>
      </div></section>`;
  };

  // ================= ÉDITEUR DE LIGNES (devis et factures) =================
  const TVAS = [[20, '20 %'], [10, '10 %'], [5.5, '5,5 %'], [0, '0 %']];
  const UNITES = ['h', 'ml', 'm²', 'm³', 'u', 'forfait', 'jour', 'demi-journée', 'week-end', 'semaine', 'mois', 'passage', 'kg', 't'];
  function editeurLignes(doc, verrou) {
    const dis = verrou ? ' disabled' : '';
    const fra = A.S.settings.franchise;
    return `<datalist id="unites">${UNITES.map(u => `<option value="${u}">`).join('')}</datalist>
    <div class="lignes" id="lignes">${doc.lignes.map((l, i) => l.type === 'titre' ? `
      <div class="ligne titre"><input aria-label="Titre de section" data-l="${i}" data-f="designation" value="${esc(l.designation)}" placeholder="Titre de section"${dis}>${verrou ? '' : ctrlLigne(i, doc.lignes.length)}</div>` : `
      <div class="ligne">
        <div class="l-main"><input class="l-des" aria-label="Désignation" data-l="${i}" data-f="designation" value="${esc(l.designation)}" placeholder="Désignation"${dis}>
          <textarea aria-label="Détail" data-l="${i}" data-f="description" rows="1" placeholder="Détail (facultatif)"${dis}>${esc(l.description)}</textarea></div>
        <div class="l-nums">
          <label>Qté<input data-l="${i}" data-f="qte" value="${esc(l.qte)}" inputmode="decimal"${dis}></label>
          <label>Unité<input data-l="${i}" data-f="unite" value="${esc(l.unite)}" list="unites"${dis}></label>
          <label>PU HT<input data-l="${i}" data-f="pu" value="${esc(l.pu)}" inputmode="decimal"${dis}></label>
          ${fra ? '' : `<label>TVA<select data-l="${i}" data-f="tva"${dis}>${TVAS.map(([v, t]) => `<option value="${v}"${C.num(l.tva) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`}
          <label>Remise %<input data-l="${i}" data-f="remise" value="${esc(l.remise || '')}" inputmode="decimal" placeholder="0"${dis}></label>
          <label class="l-sap" title="Prestation de services à la personne (crédit d'impôt)"><input type="checkbox" data-l="${i}" data-f="sap"${l.sap ? ' checked' : ''}${dis}>SAP</label>
          <div class="l-total num" id="lt-${i}">${eur(C.ligneHT(l))}</div>
        </div>${verrou ? '' : ctrlLigne(i, doc.lignes.length)}
      </div>`).join('') || `<p class="aide">Ajoutez des prestations depuis la bibliothèque de prix ou une ligne libre.</p>`}</div>
    ${verrou ? '' : `<div class="actions-ligne"><button type="button" class="btn primary" data-act="biblio">${ico('prix')}Depuis la bibliothèque</button><button type="button" class="btn" data-act="ligne-libre">${ico('plus')}Ligne libre</button><button type="button" class="btn ghost" data-act="ligne-titre">Titre de section</button></div>`}`;
  }
  const ctrlLigne = (i, n) => `<div class="l-ctrl">${i > 0 ? `<button type="button" class="icon-btn" data-act="ligne-monter" data-i="${i}" aria-label="Monter">${ico('haut')}</button>` : ''}${i < n - 1 ? `<button type="button" class="icon-btn" data-act="ligne-descendre" data-i="${i}" aria-label="Descendre">${ico('bas')}</button>` : ''}<button type="button" class="icon-btn" data-act="ligne-suppr" data-i="${i}" aria-label="Supprimer la ligne">${ico('corbeille')}</button></div>`;

  function moResume(doc) {
    const ls = doc.lignes.filter(l => l.type !== 'titre' && (l.mo || /^h(eure)?s?$/i.test(String(l.unite || '').trim())));
    if (!ls.length) return '';
    const h = ls.reduce((s, l) => s + C.num(l.qte), 0);
    const avecCout = ls.filter(l => l.mo && A.S.mainOeuvre.find(m => m.id === l.mo));
    const cout = avecCout.reduce((s, l) => s + C.num(l.qte) * C.num(A.S.mainOeuvre.find(m => m.id === l.mo).cout), 0);
    const vente = avecCout.reduce((s, l) => s + C.ligneHT(l), 0);
    return `<dt class="mo">Main-d'œuvre prévue</dt><dd class="mo">${h.toLocaleString('fr-FR')} h</dd>${avecCout.length ? `<dt class="mo">Coût / marge main-d'œuvre</dt><dd class="mo">${eur(cout)} · ${vente ? Math.round((vente - cout) / vente * 100) : 0} %</dd>` : ''}`;
  }
  function blocTotaux(doc, avecPaiements) {
    const fra = doc.franchise ?? A.S.settings.franchise;
    const t = avecPaiements ? etatF(doc) : C.totaux(doc.lignes, { franchise: fra });
    const credit = t.sapTTC ? C.r2(Math.min(t.sapTTC, C.PLAFOND_JARDINAGE) * C.TAUX_CREDIT) : 0;
    return `<dl class="totaux"><dt>Total HT</dt><dd>${eur(t.ht)}</dd>
      ${fra ? '<dt>TVA</dt><dd>non applicable (293 B)</dd>' : t.tvas.map(x => `<dt>TVA ${x.taux.toLocaleString('fr-FR')} %</dt><dd>${eur(x.montant)}</dd>`).join('')}
      <dt class="ttc">Total TTC</dt><dd class="ttc">${eur(t.ttc)}</dd>
      ${t.sapTTC ? `<dt class="sap">Part services à la personne</dt><dd class="sap">${eur(t.sapTTC)}</dd><dt class="sap">Crédit d'impôt client (50 %)</dt><dd class="sap">${eur(credit)}</dd>` : ''}
      ${moResume(doc)}
      ${avecPaiements && doc.numero ? `<dt>Déjà réglé</dt><dd>${eur(t.paye)}</dd><dt class="ttc">Reste à payer</dt><dd class="ttc">${eur(Math.max(0, t.reste))}</dd>` : ''}</dl>`;
  }

  // Saisie dans l'éditeur : mise à jour sans redessiner l'écran (le curseur reste en place)
  function surSaisie(e) {
    const el = e.target, doc = A.docEdite;
    if (!doc || !el.dataset) return;
    if (el.dataset.l !== undefined) {
      const l = doc.lignes[+el.dataset.l], f = el.dataset.f;
      if (!l) return;
      if (el.type === 'checkbox') l[f] = el.checked;
      else if (f === 'tva') l[f] = C.num(el.value);
      else if (['qte', 'pu', 'remise'].includes(f)) l[f] = el.value === '' ? '' : C.num(el.value);
      else l[f] = el.value;
      const lt = $('#lt-' + el.dataset.l); if (lt) lt.textContent = eur(C.ligneHT(l));
      if (el.tagName === 'TEXTAREA') { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
    } else if (el.dataset.k !== undefined) {
      doc[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? C.num(el.value) : el.value;
      if (el.dataset.k === 'contactId' && 'adresseChantier' in doc && !doc.adresseChantier) doc.adresseChantier = A.adresseContact(A.contact(doc.contactId));
      if (e.type === 'change' && el.dataset.redessine !== undefined) { A.modifie(); A.garderDefilement = true; A.rendre(); return; }
    } else return;
    if (A.docEditeType === 'location') { A.modifie(); if (A.majLocation) A.majLocation(); return; }
    const t = $('#totaux'); if (t) t.innerHTML = blocTotaux(doc, A.docEditeType === 'facture');
    A.modifie();
  }
  document.addEventListener('input', surSaisie);
  document.addEventListener('change', e => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.dataset?.redessine !== undefined) surSaisie(e); });

  const redessiner = () => { A.modifie(); A.garderDefilement = true; A.rendre(); };
  A.redessiner = redessiner;
  A.actions['ligne-libre'] = () => { A.docEdite.lignes.push({ designation: '', description: '', qte: 1, unite: 'u', pu: 0, tva: A.S.settings.franchise ? 0 : 20, sap: false, remise: 0 }); redessiner(); };
  A.actions['ligne-titre'] = () => { A.docEdite.lignes.push({ type: 'titre', designation: '' }); redessiner(); };
  A.actions['ligne-suppr'] = el => { A.docEdite.lignes.splice(+el.dataset.i, 1); redessiner(); };
  const bouger = (i, d) => { const L = A.docEdite.lignes; [L[i], L[i + d]] = [L[i + d], L[i]]; redessiner(); };
  A.actions['ligne-monter'] = el => bouger(+el.dataset.i, -1);
  A.actions['ligne-descendre'] = el => bouger(+el.dataset.i, 1);

  // Sélecteur dans la bibliothèque de prix (prestations et location de matériel)
  A.actions.biblio = () => {
    A.ui.pickCat = A.ui.pickCat || 'toutes';
    A.fenetre('Bibliothèque de prix', `${recherche('pick', 'Rechercher une prestation, un matériel…')}<div id="pick-cats"></div><div class="rows pick" id="liste"></div>`, { large: true });
    const majCats = () => { $('#pick-cats').innerHTML = chips('pickCat', A.ui.pickCat, [['toutes', 'Toutes'], ...categories().map(c => [c, c]), ['__mo', 'Main d\'œuvre'], ['__loc', 'Location de matériel']]); };
    majCats(); $('#liste').innerHTML = A.filtres.pick();
    $('#modal .sheet-body').addEventListener('click', e => {
      const ch = e.target.closest('[data-act=chip]'); if (ch) { e.stopPropagation(); A.ui.pickCat = ch.dataset.v; majCats(); $('#liste').innerHTML = A.filtres.pick(); }
    }, true);
    $('#modal .sheet-body').insertAdjacentHTML('afterend', `<footer class="sheet-foot"><span class="aide" id="pick-n">Touchez une ligne pour l'ajouter.</span><span class="grow"></span><button type="button" class="btn primary" data-act="fermer">Terminé</button></footer>`);
  };
  const categories = () => [...new Set(A.S.prix.map(p => p.categorie).filter(Boolean))];
  A.categories = categories;
  A.filtres.pick = () => {
    const q = A.ui.q.pick || '', cat = A.ui.pickCat;
    const mos = (cat === 'toutes' || cat === '__mo') ? (A.S.mainOeuvre || []).filter(m => chercher('main d oeuvre ' + m.intitule + ' ' + m.domaine + ' ' + (m.nom || ''), q)) : [];
    const prix = cat === '__loc' || cat === '__mo' ? [] : A.S.prix.filter(p => (cat === 'toutes' || p.categorie === cat) && chercher(p.designation + ' ' + p.categorie + ' ' + (p.description || ''), q));
    const mats = (cat === 'toutes' || cat === '__loc') ? A.S.materiel.filter(m => m.actif !== false && chercher('location ' + m.nom + ' ' + m.categorie, q)) : [];
    return mos.map(m => `<button type="button" class="row" data-act="pick-mo" data-id="${m.id}"><div class="row-main"><strong>Main-d'œuvre — ${esc(m.intitule)}</strong><span class="sub">${esc([m.domaine, m.nom].filter(Boolean).join(' · '))}${m.sap ? ' · SAP' : ''}</span></div><div class="row-end"><span class="num">${eur(m.taux)} / h</span>${ico('plus')}</div></button>`).join('')
      + prix.map(p => `<button type="button" class="row" data-act="pick-prix" data-id="${p.id}"><div class="row-main"><strong>${esc(p.designation)}</strong><span class="sub">${esc(p.categorie)}${p.sap ? ' · SAP' : ''}</span></div><div class="row-end"><span class="num">${eur(p.pu)} / ${esc(p.unite)}</span>${ico('plus')}</div></button>`).join('')
      + mats.map(m => `<button type="button" class="row" data-act="pick-mat" data-id="${m.id}"><div class="row-main"><strong>Location ${esc(m.nom)}</strong><span class="sub">Matériel · ${esc(m.ref || '')}</span></div><div class="row-end"><span class="num">${eur(m.tarifJour)} / jour</span>${ico('plus')}</div></button>`).join('')
      || vide('Aucun résultat.');
  };
  const ajouteLigne = (l, nom) => { A.docEdite.lignes.push(l); A.modifie(); A.garderDefilement = true; A.rendre(); A.toast('Ajouté : ' + nom); const n = $('#pick-n'); if (n) n.textContent = A.docEdite.lignes.length + ' ligne(s) dans le document'; };
  A.actions['pick-prix'] = el => { const p = A.S.prix.find(x => x.id === el.dataset.id); ajouteLigne({ designation: p.designation, description: p.description || '', qte: 1, unite: p.unite, pu: p.pu, tva: A.S.settings.franchise ? 0 : p.tva, sap: !!p.sap, remise: 0 }, p.designation); };
  A.actions['pick-mo'] = el => { const m = A.S.mainOeuvre.find(x => x.id === el.dataset.id); ajouteLigne({ designation: 'Main-d\'œuvre — ' + m.intitule, description: m.nom || '', qte: 1, unite: 'h', pu: m.taux, tva: A.S.settings.franchise ? 0 : m.tva, sap: !!m.sap, remise: 0, mo: m.id }, m.intitule); };
  A.actions['pick-mat'] = el => { const m = A.S.materiel.find(x => x.id === el.dataset.id); ajouteLigne({ designation: 'Location ' + m.nom, description: m.ref ? 'Réf. ' + m.ref : '', qte: 1, unite: 'jour', pu: m.tarifJour, tva: A.S.settings.franchise ? 0 : (m.tva ?? 20), sap: false, remise: 0 }, m.nom); };

  function selectClient(doc, verrou) {
    return `<div class="field span2"><label for="f-client">Client</label><div class="inline"><select id="f-client" data-k="contactId" data-redessine${verrou ? ' disabled' : ''}>
      <option value="">— Choisir un client —</option>${[...A.S.contacts].sort((a, b) => A.nomContact(a).localeCompare(A.nomContact(b), 'fr')).map(c => `<option value="${c.id}"${c.id === doc.contactId ? ' selected' : ''}>${esc(A.nomContact(c))}${c.ville ? ' — ' + esc(c.ville) : ''}</option>`).join('')}</select>
      ${verrou ? '' : `<button type="button" class="btn" data-act="client-nouveau">${ico('plus')}<span>Nouveau</span></button>`}</div></div>`;
  }
  A.selectClient = selectClient;
  A.actions['client-nouveau'] = () => { const d = A.docEdite; A.formContact(null, c => { d.contactId = c.id; if ('adresseChantier' in d && !d.adresseChantier) d.adresseChantier = A.adresseContact(c); A.modifie(); A.rendre(); }); };
  const texteDoc = (type, numero, d, t, c) => `Bonjour ${[c?.civilite, c?.nom].filter(Boolean).join(' ') || ''},\n\nVoici ${type} ${numero}${d.objet ? ' (' + d.objet + ')' : ''} d'un montant de ${eur(t)} TTC.\n\nCordialement,\n${A.S.settings.nom}${A.S.settings.tel ? '\n' + A.S.settings.tel : ''}`;

  // ================= DEVIS =================
  A.filtres.devis = () => {
    const q = A.ui.q.devis || '', f = A.ui.devisFiltre;
    return A.S.devis.filter(d => (f === 'tous' || statutDevis(d) === f) && chercher([d.numero, d.objet, A.nomContact(A.contact(d.contactId))].join(' '), q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.numero.localeCompare(a.numero))
      .map(d => `<a class="row" href="#devis-${d.id}"><div class="row-main"><strong>${esc(A.nomContact(A.contact(d.contactId)))}</strong><span class="sub">${esc(d.numero)} · ${fr(d.date)} · ${esc(d.objet)}</span></div>
        <div class="row-end"><strong class="num">${eur(C.totaux(d.lignes, { franchise: A.S.settings.franchise }).ttc)}</strong>${pillStatut(statutDevis(d))}</div></a>`).join('')
      || vide('Aucun devis.', '<button type="button" class="btn primary" data-act="nouveau-devis">Créer un devis</button>');
  };
  A.vues.devis = id => {
    if (id) return vueDevis(id);
    return `<section class="page"><div class="page-head"><h1>Devis</h1><button type="button" class="btn primary" data-act="nouveau-devis">${ico('plus')}<span>Nouveau</span></button></div>
      <div class="outils">${recherche('devis', 'Client, objet, numéro…')}${chips('devisFiltre', A.ui.devisFiltre, [['tous', 'Tous'], ['brouillon', 'Brouillons'], ['envoyé', 'Envoyés'], ['accepté', 'Acceptés'], ['refusé', 'Refusés'], ['expiré', 'Expirés']])}</div>
      <div class="rows" id="liste">${A.filtres.devis()}</div></section>`;
  };
  A.actions['nouveau-devis'] = el => {
    const c = A.contact(el.dataset.contact);
    const d = { id: A.uid('d'), numero: C.prochainNumero(A.S.compteurs, 'D', A.auj()), contactId: c?.id || '', date: A.auj(), validite: A.S.settings.validiteDevis || 30,
      objet: '', adresseChantier: A.adresseContact(c), intervention: '', notes: '', statut: 'brouillon', lignes: [], signature: '' };
    A.S.devis.push(d); A.modifie(); A.aller('devis-' + d.id);
  };
  function vueDevis(id) {
    const d = A.S.devis.find(x => x.id === id); if (!d) return A.vues.devis();
    A.docEdite = d; A.docEditeType = 'devis';
    const st = statutDevis(d), facture = d.factureId && A.S.factures.find(f => f.id === d.factureId);
    return `<section class="page editeur">
      <a class="retour" href="#devis">‹ Devis</a>
      <div class="page-head"><div><h1>Devis ${esc(d.numero)}</h1><p class="sub">${pillStatut(st)} ${d.signature ? `Signé le ${fr(d.signeLe)}` : ''}</p></div>
        <div class="actions-ligne"><button type="button" class="btn" data-act="voir-devis">${ico('oeil')}<span>Aperçu / PDF</span></button>
        <button type="button" class="btn" data-act="signer-devis">${ico('plume')}<span>Faire signer</span></button>
        ${facture ? `<a class="btn primary" href="#facture-${facture.id}">Voir la facture</a>` : `<button type="button" class="btn primary" data-act="devis-facture">${ico('factures')}<span>Facturer</span></button>`}</div></div>
      <div class="bloc"><div class="grid2">
        ${selectClient(d)}
        <div class="field span2"><label for="f-objet">Objet</label><input id="f-objet" data-k="objet" value="${esc(d.objet)}" placeholder="Ex. : taille de haie de thuyas"></div>
        <div class="field"><label for="f-date">Date</label><input type="date" id="f-date" data-k="date" value="${esc(d.date)}"></div>
        <div class="field"><label for="f-val">Validité (jours)</label><input type="number" id="f-val" data-k="validite" value="${esc(d.validite)}" inputmode="numeric"></div>
        <div class="field span2"><label for="f-adr">Lieu d'intervention</label><input id="f-adr" data-k="adresseChantier" value="${esc(d.adresseChantier)}"></div>
        <div class="field"><label for="f-int">Intervention prévue</label><input type="date" id="f-int" data-k="intervention" value="${esc(d.intervention || '')}"></div>
        <div class="field"><label for="f-st">Statut</label><select id="f-st" data-k="statut" data-redessine>${['brouillon', 'envoyé', 'accepté', 'refusé'].map(s => `<option${s === d.statut ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
      </div></div>
      <div class="bloc"><h2>Prestations</h2>${editeurLignes(d, false)}</div>
      ${A.photos.blocPhotos(d)}
      <div class="cols cols-fin"><div class="bloc"><div class="field"><label for="f-notes">Remarques sur le devis</label><textarea id="f-notes" data-k="notes" rows="3">${esc(d.notes)}</textarea></div></div>
        <div class="bloc" id="totaux">${blocTotaux(d)}</div></div>
      <div class="actions-ligne fin"><button type="button" class="btn" data-act="envoyer-devis">${ico('partage')}Envoyer</button><button type="button" class="btn" data-act="dupliquer-devis">${ico('copie')}Dupliquer</button><button type="button" class="lien-danger" data-act="supprimer-devis">Supprimer le devis</button></div>
    </section>`;
  }
  const devisCourant = () => A.docEdite;
  A.actions['voir-devis'] = () => { const d = devisCourant(), c = A.contact(d.contactId), t = C.totaux(d.lignes, { franchise: A.S.settings.franchise }).ttc; A.docs.afficher('Devis ' + d.numero, A.docs.devisDoc(d) + A.photos.annexe(d), { texte: texteDoc('le devis', d.numero, d, t, c) + ((d.photos || []).length ? `\n\n${d.photos.length} photo(s) de la zone devisée jointe(s) en annexe.` : ''), tel: c?.tel, email: c?.email }); };
  A.actions['envoyer-devis'] = () => { A.actions['voir-devis'](); A.actions['doc-partager'](); const d = devisCourant(); if (d.statut === 'brouillon') { d.statut = 'envoyé'; A.modifie(); } };
  A.actions['signer-devis'] = () => {
    const d = devisCourant(); if (!d.lignes.length) { A.toast('Ajoutez au moins une prestation avant de faire signer.', 'err'); return; }
    A.signature('Bon pour accord du client', A.nomContact(A.contact(d.contactId)), (img, nom) => { d.signature = img; d.signataire = nom; d.signeLe = A.auj(); d.statut = 'accepté'; A.modifie(); A.toast('Devis signé et accepté'); A.rendre(); });
  };
  A.actions['dupliquer-devis'] = () => { const d = devisCourant(); const n = { ...JSON.parse(JSON.stringify(d)), id: A.uid('d'), numero: C.prochainNumero(A.S.compteurs, 'D', A.auj()), date: A.auj(), statut: 'brouillon', signature: '', signeLe: '', factureId: '' }; A.S.devis.push(n); A.modifie(); A.toast('Devis dupliqué'); A.aller('devis-' + n.id); };
  A.actions['supprimer-devis'] = async () => { const d = devisCourant(); if (!await A.demander(`Supprimer le devis ${d.numero} ?`, { oui: 'Supprimer', danger: true })) return; A.S.devis = A.S.devis.filter(x => x !== d); A.modifie(); A.aller('devis'); };
  A.actions['devis-facture'] = () => {
    const d = devisCourant(); if (!d.contactId) { A.toast('Choisissez d\'abord le client.', 'err'); return; }
    const f = nouvelleFacture({ contactId: d.contactId, objet: d.objet, adresseChantier: d.adresseChantier, intervention: d.intervention, devisId: d.id, lignes: JSON.parse(JSON.stringify(d.lignes)), notes: d.numero ? `Selon devis ${d.numero} du ${fr(d.date)}.` : '' });
    d.factureId = f.id; if (d.statut !== 'accepté') d.statut = 'accepté';
    A.modifie(); A.toast('Facture créée en brouillon depuis le devis'); A.aller('facture-' + f.id);
  };

  // ================= FACTURES =================
  function nouvelleFacture(o) {
    const f = { id: A.uid('f'), numero: '', contactId: '', date: A.auj(), echeance: '', objet: '', adresseChantier: '', intervention: '', notes: '', lignes: [], ...o };
    A.S.factures.push(f); return f;
  }
  A.nouvelleFacture = nouvelleFacture;
  A.filtres.factures = () => {
    const q = A.ui.q.factures || '', fl = A.ui.facturesFiltre;
    const ouvert = ['à payer', 'partielle', 'en retard'];
    return A.S.factures.map(f => ({ f, e: etatF(f) })).filter(({ f, e }) => (fl === 'tous' || (fl === 'ouvertes' ? ouvert.includes(e.statut) : e.statut === fl))
      && chercher([f.numero, f.objet, A.nomContact(A.contact(f.contactId))].join(' '), q))
      .sort((a, b) => (!a.f.numero ? -1 : 0) - (!b.f.numero ? -1 : 0) || (b.f.date || '').localeCompare(a.f.date || '') || (b.f.numero || '').localeCompare(a.f.numero || ''))
      .map(({ f, e }) => `<a class="row" href="#facture-${f.id}"><div class="row-main"><strong>${esc(A.nomContact(A.contact(f.contactId)))}</strong><span class="sub">${esc(f.numero || 'Brouillon')} · ${fr(f.date)} · ${esc(f.objet)}</span></div>
        <div class="row-end"><strong class="num">${eur(e.ttc)}</strong>${ouvert.includes(e.statut) && e.paye ? `<span class="sub">reste ${eur(e.reste)}</span>` : ''}${pillStatut(e.statut)}</div></a>`).join('')
      || vide('Aucune facture.', '<button type="button" class="btn primary" data-act="nouvelle-facture">Créer une facture</button>');
  };
  A.vues.factures = () => {
    const S = A.S, annee = A.auj().slice(0, 4);
    const emises = S.factures.filter(f => f.numero && f.date.slice(0, 4) === annee);
    const ca = emises.reduce((s, f) => s + C.totaux(f.lignes, { franchise: f.franchise }).ht, 0);
    return `<section class="page"><div class="page-head"><div><h1>Factures</h1><p class="sub">Chiffre d'affaires ${annee} : <strong>${eur(ca)} HT</strong> · ${emises.length} facture(s)</p></div>
      <div class="actions-ligne"><button type="button" class="btn ghost" data-act="export-factures">Export CSV</button><button type="button" class="btn primary" data-act="nouvelle-facture">${ico('plus')}<span>Nouvelle</span></button></div></div>
      <div class="outils">${recherche('factures', 'Client, objet, numéro…')}${chips('facturesFiltre', A.ui.facturesFiltre, [['tous', 'Toutes'], ['ouvertes', 'À encaisser'], ['en retard', 'En retard'], ['payée', 'Payées'], ['brouillon', 'Brouillons']])}</div>
      <div class="rows" id="liste">${A.filtres.factures()}</div></section>`;
  };
  A.actions['nouvelle-facture'] = el => { const c = A.contact(el.dataset.contact); const f = nouvelleFacture({ contactId: c?.id || '', adresseChantier: A.adresseContact(c) }); A.modifie(); A.aller('facture-' + f.id); };
  A.vues.facture = id => {
    const f = A.S.factures.find(x => x.id === id); if (!f) return A.vues.factures();
    A.docEdite = f; A.docEditeType = 'facture';
    const e = etatF(f), verrou = !!f.numero, pays = A.S.paiements.filter(p => p.factureId === f.id).sort((a, b) => a.date.localeCompare(b.date));
    const devis = f.devisId && A.S.devis.find(d => d.id === f.devisId), loc = f.locationId && A.S.locations.find(l => l.id === f.locationId);
    return `<section class="page editeur">
      <a class="retour" href="#factures">‹ Factures</a>
      <div class="page-head"><div><h1>${e.ttc < 0 ? 'Avoir' : 'Facture'} ${esc(f.numero || '(brouillon)')}</h1><p class="sub">${pillStatut(e.statut)}${devis ? ` Issue du <a href="#devis-${devis.id}">devis ${esc(devis.numero)}</a>` : ''}${loc ? ` Location <a href="#location-${loc.id}">${esc(loc.numero)}</a>` : ''}</p></div>
        <div class="actions-ligne"><button type="button" class="btn" data-act="voir-facture">${ico('oeil')}<span>Aperçu / PDF</span></button>
        ${!verrou ? `<button type="button" class="btn" data-act="emettre">Émettre</button><button type="button" class="btn primary" data-act="emettre-encaisser">${ico('encaisser')}<span>Émettre et encaisser</span></button>`
          : e.reste > 0.005 && e.ttc > 0 ? `<a class="btn primary" href="#paiement-${f.id}">${ico('encaisser')}<span>Encaisser ${eur(e.reste)}</span></a>` : ''}</div></div>
      ${verrou ? `<p class="aide">Facture émise : elle n'est plus modifiable (numérotation continue). Pour la corriger, créez un avoir.</p>` : ''}
      <div class="bloc"><div class="grid2">
        ${selectClient(f, verrou)}
        <div class="field span2"><label for="f-objet">Objet</label><input id="f-objet" data-k="objet" value="${esc(f.objet)}"${verrou ? ' disabled' : ''}></div>
        <div class="field"><label for="f-date">Date de facture</label><input type="date" id="f-date" data-k="date" value="${esc(f.date)}"${verrou ? ' disabled' : ''}></div>
        <div class="field"><label for="f-ech">Échéance</label><input type="date" id="f-ech" data-k="echeance" value="${esc(f.echeance || '')}"${verrou ? ' disabled' : ''}><p class="aide">Vide = paiement à réception.</p></div>
        <div class="field span2"><label for="f-adr">Lieu d'intervention</label><input id="f-adr" data-k="adresseChantier" value="${esc(f.adresseChantier || '')}"${verrou ? ' disabled' : ''}></div>
        <div class="field"><label for="f-int">Date d'intervention</label><input type="date" id="f-int" data-k="intervention" value="${esc(f.intervention || '')}"${verrou ? ' disabled' : ''}></div>
      </div></div>
      <div class="bloc"><h2>Prestations</h2>${editeurLignes(f, verrou)}</div>
      <div class="cols cols-fin"><div class="bloc"><div class="field"><label for="f-notes">Remarques sur la facture</label><textarea id="f-notes" data-k="notes" rows="3"${verrou ? ' disabled' : ''}>${esc(f.notes)}</textarea></div>
        ${verrou ? `<h2>Encaissements</h2><div class="rows">${pays.map(p => `<div class="row"><div class="row-main"><strong>${eur(p.montant)}</strong><span class="sub">${fr(p.date)} · ${esc(p.mode)}${p.reference ? ' · ' + esc(p.reference) : ''}</span></div><div class="row-end"><button type="button" class="btn ghost" data-act="voir-recu" data-id="${p.id}">Reçu</button><button type="button" class="icon-btn" data-act="suppr-paiement" data-id="${p.id}" aria-label="Supprimer l'encaissement">${ico('corbeille')}</button></div></div>`).join('') || vide('Aucun encaissement.')}</div>` : ''}</div>
        <div class="bloc" id="totaux">${blocTotaux(f, true)}</div></div>
      <div class="actions-ligne fin">${verrou ? `<button type="button" class="btn" data-act="envoyer-facture">${ico('partage')}Envoyer</button>${e.ttc > 0 && !f.annulee ? '<button type="button" class="btn ghost" data-act="avoir">Créer un avoir</button>' : ''}` : ''}
        <button type="button" class="btn ghost" data-act="dupliquer-facture">${ico('copie')}Dupliquer</button>${!verrou ? '<button type="button" class="lien-danger" data-act="supprimer-facture">Supprimer le brouillon</button>' : ''}</div>
    </section>`;
  };
  const factureCourante = () => A.docEdite;
  function emettre(f) {
    if (!f.contactId) { A.toast('Choisissez le client avant d\'émettre la facture.', 'err'); return false; }
    if (!f.lignes.some(l => l.type !== 'titre')) { A.toast('La facture ne contient aucune prestation.', 'err'); return false; }
    const derniere = A.S.factures.filter(x => x.numero).map(x => x.date).sort().pop();
    if (!f.date || (derniere && f.date < derniere)) f.date = derniere && derniere > A.auj() ? derniere : A.auj();
    f.numero = C.prochainNumero(A.S.compteurs, 'F', f.date);
    f.franchise = !!A.S.settings.franchise;
    if (f.franchise) f.lignes.forEach(l => { if (l.type !== 'titre') l.tva = 0; });
    const c = A.contact(f.contactId), delai = C.num(A.S.settings.delaiPaiement) || (c?.type === 'professionnel' ? 30 : 0);
    if (!f.echeance) f.echeance = C.ajouterJours(f.date, delai);
    if (f.avoirDe) { const o = A.S.factures.find(x => x.id === f.avoirDe); if (o && Math.abs(C.totaux(o.lignes, { franchise: o.franchise }).ttc + C.totaux(f.lignes, { franchise: f.franchise }).ttc) < 0.01) o.annulee = true; }
    A.modifie(); A.toast('Facture ' + f.numero + ' émise'); return true;
  }
  A.emettre = emettre;
  A.actions.emettre = async () => { const f = factureCourante(); if (!await A.demander('Émettre la facture ? Elle recevra son numéro définitif et ne sera plus modifiable.', { oui: 'Émettre' })) return; if (emettre(f)) A.rendre(); };
  A.actions['emettre-encaisser'] = () => { const f = factureCourante(); if (emettre(f)) A.aller('paiement-' + f.id); };
  A.actions['voir-facture'] = () => { const f = factureCourante(), c = A.contact(f.contactId), e = etatF(f); A.docs.afficher((e.ttc < 0 ? 'Avoir ' : 'Facture ') + (f.numero || 'brouillon'), A.docs.factureDoc(f), { texte: texteDoc('la facture', f.numero, f, e.ttc, c) + (e.reste > 0 && A.S.settings.iban ? `\n\nRèglement par virement : IBAN ${A.S.settings.iban}, référence ${f.numero}.` : ''), tel: c?.tel, email: c?.email }); };
  A.actions['envoyer-facture'] = () => { A.actions['voir-facture'](); A.actions['doc-partager'](); };
  A.actions['dupliquer-facture'] = () => { const f = factureCourante(); const n = nouvelleFacture({ contactId: f.contactId, objet: f.objet, adresseChantier: f.adresseChantier, lignes: JSON.parse(JSON.stringify(f.lignes)) }); A.modifie(); A.toast('Copie créée en brouillon'); A.aller('facture-' + n.id); };
  A.actions['supprimer-facture'] = async () => { const f = factureCourante(); if (f.numero) return; if (!await A.demander('Supprimer ce brouillon de facture ?', { oui: 'Supprimer', danger: true })) return; A.S.factures = A.S.factures.filter(x => x !== f); A.S.devis.forEach(d => { if (d.factureId === f.id) d.factureId = ''; }); A.S.locations.forEach(l => { if (l.factureId === f.id) { l.factureId = ''; l.statut = 'rendue'; } }); A.modifie(); A.aller('factures'); };
  A.actions.avoir = async () => {
    const f = factureCourante(); if (!await A.demander(`Créer un avoir qui annule la facture ${f.numero} ? Vous pourrez ajuster les lignes avant de l'émettre.`, { oui: 'Créer l\'avoir' })) return;
    const a = nouvelleFacture({ contactId: f.contactId, objet: 'Avoir sur facture ' + f.numero, avoirDe: f.id, lignes: f.lignes.map(l => l.type === 'titre' ? { ...l } : { ...l, qte: -C.num(l.qte) }) });
    A.modifie(); A.aller('facture-' + a.id);
  };
  A.actions['suppr-paiement'] = async el => { if (!await A.demander('Supprimer cet encaissement ?', { oui: 'Supprimer', danger: true })) return; A.S.paiements = A.S.paiements.filter(p => p.id !== el.dataset.id); A.modifie(); A.rendre(); };
  A.actions['voir-recu'] = el => { const p = A.S.paiements.find(x => x.id === el.dataset.id), f = A.S.factures.find(x => x.id === p.factureId), c = A.contact(f?.contactId); A.docs.afficher('Reçu ' + (f?.numero || ''), A.docs.recuDoc(p), { texte: `Bonjour,\n\nNous confirmons la bonne réception de votre paiement de ${eur(p.montant)} (${p.mode}) le ${fr(p.date)} pour la facture ${f?.numero}.\n\nMerci et à bientôt,\n${A.S.settings.nom}`, tel: c?.tel, email: c?.email }); };
  A.actions['export-factures'] = () => {
    const l = [['Numéro', 'Date', 'Échéance', 'Client', 'Objet', 'Total HT', 'TVA', 'Total TTC', 'Part SAP TTC', 'Réglé', 'Reste', 'Statut']];
    A.S.factures.filter(f => f.numero).sort((a, b) => a.numero.localeCompare(b.numero)).forEach(f => { const e = etatF(f); l.push([f.numero, f.date, f.echeance, A.nomContact(A.contact(f.contactId)), f.objet, e.ht, e.tva, e.ttc, e.sapTTC, e.paye, e.reste, e.statut].map(v => typeof v === 'number' ? String(v).replace('.', ',') : v)); });
    A.telecharger('factures.csv', '﻿' + C.csv(l), 'text/csv');
  };
  A.actions.attestation = el => { const c = A.contact(el.dataset.id); A.docs.afficher(`Attestation fiscale ${el.dataset.annee} — ${A.nomContact(c)}`, A.docs.attestationDoc(c.id, el.dataset.annee), { texte: `Bonjour,\n\nVeuillez trouver votre attestation fiscale ${el.dataset.annee} pour les services à la personne (crédit d'impôt de 50 %).\n\nCordialement,\n${A.S.settings.nom}`, tel: c.tel, email: c.email }); };

  // ================= BIBLIOTHÈQUE DE PRIX =================
  A.filtres.prix = () => {
    const q = A.ui.q.prix || '', cat = A.ui.prixCat;
    const liste = A.S.prix.filter(p => (cat === 'toutes' || p.categorie === cat) && chercher(p.designation + ' ' + p.categorie + ' ' + (p.description || ''), q));
    const groupes = {}; liste.forEach(p => { (groupes[p.categorie || 'Divers'] = groupes[p.categorie || 'Divers'] || []).push(p); });
    return Object.entries(groupes).map(([g, ps]) => `<h3 class="groupe">${esc(g)} <span>${ps.length}</span></h3>${ps.map(p => `
      <button type="button" class="row" data-act="modifier-prix" data-id="${p.id}"><div class="row-main"><strong>${esc(p.designation)}</strong>${p.description ? `<span class="sub">${esc(p.description)}</span>` : ''}</div>
      <div class="row-end"><strong class="num">${eur(p.pu)}</strong><span class="sub">HT / ${esc(p.unite)} · TVA ${C.num(p.tva).toLocaleString('fr-FR')} %</span>${p.sap ? pill('SAP', 'vert') : ''}</div></button>`).join('')}`).join('')
      || vide('Aucune prestation.', '<button type="button" class="btn primary" data-act="nouveau-prix">Ajouter une prestation</button>');
  };
  A.ui.biblio = 'prestations';
  const ongletsBiblio = () => `<div class="onglets">${[['prestations', 'Prestations'], ['mo', 'Main-d\'œuvre'], ['materiel', 'Matériel de location']].map(([v, l]) => `<button type="button" class="onglet${A.ui.biblio === v ? ' on' : ''}" data-act="chip" data-nom="biblio" data-v="${v}">${l}</button>`).join('')}</div>`;
  A.vues.prix = () => A.ui.biblio === 'mo' ? vueMO() : A.ui.biblio === 'materiel' ? vueMatBiblio() : vuePrestations();
  function vueMO() {
    const L = A.S.mainOeuvre || [];
    return `<section class="page"><div class="page-head"><div><h1>Bibliothèque</h1><p class="sub">${L.length} postes de main-d'œuvre · taux horaires HT. Ajoutez-les au devis depuis « Depuis la bibliothèque ».</p></div>
      <button type="button" class="btn primary" data-act="nouveau-mo">${ico('plus')}<span>Nouveau poste</span></button></div>${ongletsBiblio()}
      <div class="rows">${L.map(m => { const marge = m.taux ? Math.round((m.taux - m.cout) / m.taux * 100) : 0; return `<button type="button" class="row" data-act="modifier-mo" data-id="${m.id}"><div class="row-main"><strong>${esc(m.intitule)}</strong><span class="sub">${esc([m.domaine, m.nom].filter(Boolean).join(' · '))}</span></div>
        <div class="row-end"><strong class="num">${eur(m.taux)} / h</strong><span class="sub">coût ${eur(m.cout)} · marge ${marge} % · TVA ${C.num(m.tva).toLocaleString('fr-FR')} %</span>${m.sap ? pill('SAP', 'vert') : ''}${marge < 20 ? pill('marge faible', 'ambre') : ''}</div></button>`; }).join('') || vide('Aucun poste de main-d\'œuvre.', '<button type="button" class="btn primary" data-act="nouveau-mo">Ajouter un poste</button>')}</div>
      <p class="aide">Coût horaire : salaire chargé, ou votre propre rémunération horaire visée. Il sert à calculer la marge de main-d'œuvre affichée sous les totaux du devis ; il n'apparaît jamais sur les documents du client.</p></section>`;
  }
  function vueMatBiblio() {
    return `<section class="page"><div class="page-head"><div><h1>Bibliothèque</h1><p class="sub">${A.S.materiel.length} matériels · tarifs HT de location. Disponibilités et réservations dans <a href="#locations">Location</a>.</p></div>
      <button type="button" class="btn primary" data-act="nouveau-materiel">${ico('plus')}<span>Matériel</span></button></div>${ongletsBiblio()}
      <div class="rows">${A.S.materiel.map(m => `<button type="button" class="row" data-act="modifier-materiel" data-id="${m.id}"><div class="row-main"><strong>${esc(m.nom)}</strong><span class="sub">${esc([m.ref, m.categorie].filter(Boolean).join(' · '))}</span></div>
        <div class="row-end"><strong class="num">${eur(m.tarifJour)} / jour</strong><span class="sub">½ j ${eur(m.tarifDemi)} · week-end ${eur(m.tarifWeekend)} · semaine ${eur(m.tarifSemaine)} · caution ${eur(m.caution)}</span>${m.actif === false ? pill('Hors service', 'gris') : ''}</div></button>`).join('') || vide('Aucun matériel.')}</div></section>`;
  }
  function formMO(m) {
    const n = !m; m = m || { domaine: 'Aménagement', cout: 25, taux: 40, tva: 20, sap: false };
    A.fenetre(n ? 'Nouveau poste de main-d\'œuvre' : 'Modifier le poste', `<div class="grid2">
      ${champ('Intitulé (repris sur le devis)', 'intitule', m.intitule, { cls: 'span2', attrs: 'placeholder="Ex. : Ouvrier paysagiste"' })}
      ${champ('Domaine', 'domaine', m.domaine)}${champ('Salarié (facultatif)', 'nom', m.nom)}
      ${champ('Taux de vente HT / heure', 'taux', m.taux, { type: 'number' })}${champ('Coût horaire chargé', 'cout', m.cout, { type: 'number', aide: 'Interne, pour la marge.' })}
      ${champ('TVA', 'tva', m.tva, { type: 'select', opts: TVAS })}
      ${champ('Services à la personne (crédit d\'impôt)', 'sap', m.sap, { type: 'checkbox' })}</div>`,
    { pied: n ? '' : `<button type="button" class="lien-danger" data-act="supprimer-mo" data-id="${m.id}">Supprimer</button>`, valider: v => {
      if (!v.intitule) { A.toast('L\'intitulé est obligatoire.', 'err'); return false; }
      v.tva = C.num(v.tva);
      if (n) A.S.mainOeuvre.push({ id: A.uid('mo'), ...v }); else Object.assign(m, v);
      A.modifie(); A.toast('Poste enregistré'); A.garderDefilement = true; A.rendre();
    } });
  }
  A.actions['nouveau-mo'] = () => formMO(null);
  A.actions['modifier-mo'] = el => formMO(A.S.mainOeuvre.find(m => m.id === el.dataset.id));
  A.actions['supprimer-mo'] = el => { A.S.mainOeuvre = A.S.mainOeuvre.filter(m => m.id !== el.dataset.id); A.modifie(); A.fermer(); A.garderDefilement = true; A.rendre(); A.toast('Poste supprimé'); };
  const vuePrestations = () => `<section class="page"><div class="page-head"><div><h1>Bibliothèque</h1><p class="sub">${A.S.prix.length} prestations · tarifs HT.</p></div>
    <div class="actions-ligne"><button type="button" class="btn ghost" data-act="export-prix">Export CSV</button><label class="btn ghost" for="import-prix">Import CSV</label><input type="file" id="import-prix" accept=".csv,text/csv" hidden data-act-change="import-prix"><button type="button" class="btn primary" data-act="nouveau-prix">${ico('plus')}<span>Nouvelle</span></button></div></div>
    ${ongletsBiblio()}
    <div class="outils">${recherche('prix', 'Rechercher une prestation…')}${chips('prixCat', A.ui.prixCat, [['toutes', 'Toutes'], ...categories().map(c => [c, c])])}</div>
    <div class="rows" id="liste">${A.filtres.prix()}</div>
    <p class="aide">« SAP » : petits travaux de jardinage chez un particulier, ouvrant droit au crédit d'impôt (taille de haies, tonte, débroussaillage, désherbage, évacuation des déchets verts). La création paysagère, l'élagage et la location n'y ouvrent pas droit. Taux de TVA à valider avec votre comptable.</p></section>`;
  function formPrix(p) {
    const n = !p; p = p || { categorie: A.ui.prixCat !== 'toutes' ? A.ui.prixCat : '', unite: 'h', tva: 10, sap: true };
    A.fenetre(n ? 'Nouvelle prestation' : 'Modifier la prestation', `<datalist id="cats">${categories().map(c => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="unites2">${UNITES.map(u => `<option value="${u}">`).join('')}</datalist><div class="grid2">
      ${champ('Catégorie', 'categorie', p.categorie, { liste: 'cats', cls: 'span2' })}${champ('Désignation', 'designation', p.designation, { cls: 'span2' })}
      ${champ('Détail (repris sur le devis)', 'description', p.description, { cls: 'span2' })}
      ${champ('Prix unitaire HT (€)', 'pu', p.pu, { type: 'number' })}${champ('Unité', 'unite', p.unite, { liste: 'unites2' })}
      ${champ('TVA', 'tva', p.tva, { type: 'select', opts: TVAS })}
      ${champ('Services à la personne (crédit d\'impôt)', 'sap', p.sap, { type: 'checkbox' })}</div>`,
    { pied: n ? '' : `<button type="button" class="lien-danger" data-act="supprimer-prix" data-id="${p.id}">Supprimer</button>`, valider: v => {
      if (!v.designation) { A.toast('La désignation est obligatoire.', 'err'); return false; }
      v.tva = C.num(v.tva);
      if (n) A.S.prix.push({ id: A.uid('p'), ...v }); else Object.assign(p, v);
      A.modifie(); A.toast('Prestation enregistrée'); A.garderDefilement = true; A.rendre();
    } });
  }
  A.actions['nouveau-prix'] = () => formPrix(null);
  A.actions['modifier-prix'] = el => formPrix(A.S.prix.find(p => p.id === el.dataset.id));
  A.actions['supprimer-prix'] = el => { A.S.prix = A.S.prix.filter(p => p.id !== el.dataset.id); A.modifie(); A.fermer(); A.garderDefilement = true; A.rendre(); A.toast('Prestation supprimée'); };
  A.actions['export-prix'] = () => {
    const l = [['Catégorie', 'Désignation', 'Détail', 'Unité', 'PU HT', 'TVA', 'SAP']].concat(A.S.prix.map(p => [p.categorie, p.designation, p.description, p.unite, String(p.pu).replace('.', ','), String(p.tva).replace('.', ','), p.sap ? 'oui' : 'non']));
    A.telecharger('bibliotheque-prix.csv', '﻿' + C.csv(l), 'text/csv');
  };
  document.addEventListener('change', e => {
    if (e.target.id !== 'import-prix' || !e.target.files[0]) return;
    const r = new FileReader();
    r.onload = () => {
      const lignes = String(r.result).replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map(l => l.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x => x.replace(/^"|"$/g, '').replace(/""/g, '"')));
      let n = 0;
      lignes.slice(1).forEach(([categorie, designation, description, unite, pu, tva, sap]) => {
        if (!designation) return;
        const ex = A.S.prix.find(p => p.designation === designation && p.categorie === categorie);
        const v = { categorie, designation, description: description || '', unite: unite || 'u', pu: C.num(pu), tva: C.num(tva), sap: /^(oui|1|true|x)$/i.test(sap || '') };
        if (ex) Object.assign(ex, v); else A.S.prix.push({ id: A.uid('p'), ...v }); n++;
      });
      A.modifie(); A.toast(n + ' prestation(s) importée(s)'); A.rendre();
    };
    r.readAsText(e.target.files[0], 'utf-8');
  });
})();
