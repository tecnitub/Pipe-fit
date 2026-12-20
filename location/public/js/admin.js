// Administration de la location : départs et retours du jour, réservations, planning d'occupation du parc, immobilisations.
(function () {
  'use strict';
  const C = window.Catalogue, S = window.Services;
  const app = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euros = C.euros;
  const auj = () => C.aujourdhui();
  let donnees = { reservations: [], blocages: [], urgences: [], demandes: [], annonces: [], vitrine: [], acces: [], google: null };
  const codesAffiches = {}; // code d'accès espace pro tout juste créé (affiché une fois, jamais stocké)
  let filtreDemandes = 'ouvertes';
  let filtre = { statut: 'actives', texte: '' };
  let debutPlanning = null;

  let toastMinuteur;
  function toast(msg, err) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = `toast visible${err ? ' erreur' : ''}`;
    clearTimeout(toastMinuteur); toastMinuteur = setTimeout(() => { t.className = 'toast'; }, 3800);
  }
  async function api(chemin, methode = 'GET', corps) {
    const r = await fetch(`api/${chemin}`, { method: methode, headers: corps ? { 'Content-Type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && chemin !== 'admin/login') { connexion(); throw new Error('Connexion requise'); }
    if (!r.ok) throw new Error(j.error || 'Erreur du serveur');
    return j;
  }
  async function charger() {
    donnees = await api('admin/donnees'); ['urgences', 'demandes', 'annonces', 'vitrine', 'acces', 'parc', 'documents', 'echeances'].forEach(k => { donnees[k] = donnees[k] || []; });
    C.appliquerParc(donnees.perso); // matériels ajoutés ou modifiés dans l'administration
  }

  /* ---------- Connexion ---------- */
  function connexion() {
    document.getElementById('onglets').hidden = true;
    app.innerHTML = `<form class="connexion" id="f-login"><h1>Administration de la location</h1>
      <label>Mot de passe<input type="password" name="password" autocomplete="current-password" required autofocus></label>
      <button class="btn btn-primaire" type="submit">Se connecter</button><p class="erreur" id="err"></p></form>`;
    document.getElementById('f-login').addEventListener('submit', async e => {
      e.preventDefault();
      try { await api('admin/login', 'POST', { password: e.target.elements.password.value }); await demarrer(); }
      catch (err) { document.getElementById('err').textContent = err.message; }
    });
  }
  document.getElementById('deconnexion').addEventListener('click', async () => { await api('admin/logout', 'POST', {}).catch(() => {}); connexion(); });

  /* ---------- Outils de réservation ---------- */
  const statut = s => `<span class="statut ${s}">${esc(C.STATUTS[s] || s)}</span>`;
  const periode = r => {
    const d = r.lignes.reduce((a, l) => (l.debut < a ? l.debut : a), r.lignes[0].debut), f = r.lignes.reduce((a, l) => (l.fin > a ? l.fin : a), r.lignes[0].fin);
    return { debut: d, fin: f };
  };
  const resume = r => r.lignes.map(l => `${l.qte > 1 ? `${l.qte} × ` : ''}${l.nom}`).join(', ');
  const nomClient = r => r.client.societe ? `${r.client.societe} (${r.client.nom})` : r.client.nom;
  const enRetard = r => r.statut === 'sortie' && periode(r).fin < auj();
  const trouver = n => donnees.reservations.find(r => r.numero === n);

  async function changer(numero, corps, message) {
    try {
      const r = await api(`admin/reservations/${numero}`, 'PUT', corps);
      const i = donnees.reservations.findIndex(x => x.numero === numero);
      donnees.reservations[i] = r;
      toast(message || 'Enregistré');
      route();
      if (!document.getElementById('volet').hidden) detail(numero);
    } catch (e) { toast(e.message, true); }
  }
  function boutonsStatut(r, petit) {
    const c = petit ? 'btn btn-petit' : 'btn';
    const b = [];
    if (r.statut === 'demande') b.push(`<button class="${c} btn-primaire" data-statut="confirmee" data-num="${r.numero}">Confirmer</button>`);
    if (['demande', 'confirmee'].includes(r.statut)) b.push(`<button class="${c} btn-secondaire" data-statut="sortie" data-num="${r.numero}">Matériel sorti</button>`);
    if (r.statut === 'sortie') b.push(`<button class="${c} btn-primaire" data-statut="retournee" data-num="${r.numero}">Matériel rendu</button>`);
    if (!petit && ['demande', 'confirmee'].includes(r.statut)) b.push(`<button class="${c} btn-lien" data-statut="annulee" data-num="${r.numero}">Annuler</button>`);
    if (!petit && r.statut === 'annulee') b.push(`<button class="${c} btn-secondaire" data-statut="confirmee" data-num="${r.numero}">Rétablir</button>`);
    return b.join('');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-statut]');
    if (b) {
      e.stopPropagation();
      const s = b.dataset.statut;
      if (s === 'annulee' && !confirm('Annuler cette réservation ? Le matériel sera libéré.')) return;
      const corps = { statut: s };
      if (s === 'retournee') { const el = document.getElementById('etat-retour'); if (el) corps.etatRetour = el.value; }
      return changer(b.dataset.num, corps, `${b.dataset.num} : ${C.STATUTS[s].toLowerCase()}`);
    }
    const o = e.target.closest('[data-ouvrir]');
    if (o) return detail(o.dataset.ouvrir);
    if (e.target.closest('[data-fermer]')) fermerVolet();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fermerVolet(); });

  /* ---------- Volet de détail ---------- */
  function fermerVolet() { document.getElementById('volet').hidden = true; }
  function detail(numero) {
    const r = trouver(numero); if (!r) return;
    const c = r.client, l = r.livraison;
    document.getElementById('volet-corps').innerHTML = `
      <div class="volet-tete"><h2 id="volet-titre">${esc(r.numero)} ${statut(r.statut)} ${r.exemple ? '<span class="exemple">exemple</span>' : ''}</h2><button class="fermer" data-fermer aria-label="Fermer">×</button></div>
      ${enRetard(r) ? '<div class="alerte">Retour en retard : le matériel devait être rendu le ' + C.dateCourte(periode(r).fin) + '.</div>' : ''}
      <div class="actions-statut">${boutonsStatut(r)}</div>
      <dl class="infos">
        <dt>Client</dt><dd>${esc(c.societe || '—')}${c.siret ? ` <span class="discret">SIRET ${esc(c.siret)}</span>` : ''}<br>${esc(c.nom)}</dd>
        <dt>Contact</dt><dd><a href="tel:${esc(c.tel.replace(/\s/g, ''))}">${esc(c.tel)}</a> · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></dd>
        <dt>Mise à disposition</dt><dd>${esc(l.nom)}${l.zone !== 'agence' ? `<br>${esc(l.adresse)}, ${esc(l.cp)} ${esc(l.ville)}${l.contact ? `<br>Sur place : ${esc(l.contact)}` : ''}${l.creneau ? `<br>Créneau : ${esc(l.creneau)}` : ''}` : ''}</dd>
        ${r.chantier ? `<dt>Chantier</dt><dd>${esc(r.chantier)}</dd>` : ''}
        ${r.reference ? `<dt>Bon de commande</dt><dd>${esc(r.reference)}</dd>` : ''}
        ${r.message ? `<dt>Message</dt><dd>${esc(r.message)}</dd>` : ''}
        ${r.certificats ? `<dt>Étalonnage</dt><dd><strong>Mesures pour un rapport</strong> : joindre la copie des certificats d'étalonnage, n° de série et dates de validité sur le bon de location.</dd>` : ''}
        ${r.comptePro ? `<dt>Compte pro</dt><dd><strong>${esc(r.comptePro.societe)}</strong> : remise ${Math.round(r.comptePro.remise * 100)} %${r.comptePro.mensuelle ? ', facture mensuelle' : ''} <span class="discret">(${esc(r.comptePro.numero)})</span></dd>` : ''}
        <dt>Assurance</dt><dd>${r.assurance ? `Garantie casse-vol (${euros(r.montantAssurance)})` : 'Attestation du client à contrôler au retrait'}</dd>
      </dl>
      <table class="tableau"><thead><tr><th>Matériel</th><th>Période</th><th class="d">HT</th></tr></thead><tbody>
        ${r.lignes.map((x, i) => `<tr><td>${x.qte > 1 ? `${x.qte} × ` : ''}${esc(x.nom)}${C.materiel(x.materiel) && C.materiel(x.materiel).caces ? `<br><span class="discret">${esc(C.materiel(x.materiel).caces)}</span>` : ''}</td>
          <td>${C.dateCourte(x.debut)} → ${C.dateCourte(x.fin)}<br><span class="discret">${x.jours} j · ${esc(x.formule)}</span>
            ${C.materiel(x.materiel) && C.materiel(x.materiel).etalonnage ? `<div class="prolonger"><input list="series-${i}" value="${esc((x.series || []).join(', '))}" data-series="${i}" placeholder="N° de série remis" aria-label="N° de série remis au client"><datalist id="series-${i}">${(C.materiel(x.materiel).etalonnage.unites || []).map(u => `<option value="${esc(u.serie)}">`).join('')}</datalist><button class="btn btn-petit btn-secondaire" data-enreg-series="${i}">N° de série</button></div>` : ''}
            ${['confirmee', 'sortie', 'demande'].includes(r.statut) ? `<div class="prolonger"><input type="date" min="${C.ajouterJours(x.fin, 1)}" value="${C.ajouterJours(x.fin, 1)}" data-prol="${i}" aria-label="Nouvelle date de retour"><button class="btn btn-petit btn-secondaire" data-prolonger="${i}">Prolonger</button></div>` : ''}</td>
          <td class="d num">${euros(x.montant)}</td></tr>`).join('')}
        ${r.remisePro ? `<tr><td colspan="2">Remise compte pro (${Math.round(r.remisePro.taux * 100)} %)</td><td class="d num">−${euros(r.remisePro.montant)}</td></tr>` : ''}
        <tr><td colspan="2">Livraison${r.porteEngin ? ' + porte-engin' : ''}${r.assurance ? ' + garantie' : ''}</td><td class="d num">${euros(r.livraisonPrix + r.porteEngin + r.montantAssurance)}</td></tr>
        <tr><td colspan="2"><strong>Total</strong> (${euros(r.ht)} HT)</td><td class="d num"><strong>${euros(r.ttc)}</strong></td></tr>
        <tr><td colspan="2" class="discret">Caution</td><td class="d num discret">${euros(r.caution)}</td></tr>
      </tbody></table>
      ${r.consommables ? `<h3>Consommables à préparer <span class="discret">(estimation du client, facturés au réel)</span></h3><table class="tableau"><tbody>
        ${r.consommables.map(x => `<tr><td>${esc(x.nom)}</td><td class="d num">${x.qte} ${esc(x.unite)}</td><td class="d num">${x.prix ? euros(x.montant) : 'sur demande'}</td></tr>`).join('')}
        <tr><td colspan="2">Estimation HT</td><td class="d num">${euros(r.consommablesEstimes)}</td></tr></tbody></table>` : ''}
      ${r.statut === 'retournee' ? `<div class="bloc-avis"><strong>Avis Google</strong> ${r.avisDemande ? `<span class="discret">demandé le ${new Date(r.avisDemande).toLocaleDateString('fr-FR')}</span>` : '<span class="discret">pas encore demandé</span>'}<div class="actions">${liensAvis(r)}</div></div>` : ''}
      ${['sortie', 'retournee'].includes(r.statut) ? `<label>État au retour<textarea id="etat-retour" placeholder="Accessoires complets, propreté, dommages, carburant…">${esc(r.etatRetour || '')}</textarea></label>` : ''}
      <label>Note interne<textarea id="note">${esc(r.note || '')}</textarea></label>
      <button class="btn btn-secondaire" id="enreg-notes">Enregistrer les notes</button>
      <h3>Historique</h3>
      <ol class="etapes-suivi">${r.historique.map(h => `<li><span><strong>${esc(C.STATUTS[h.statut])}</strong> <span class="discret">${new Date(h.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}${h.par ? ` · ${esc(h.par)}` : ''}</span>${h.detail ? `<br><span class="discret">${esc(h.detail)}</span>` : ''}</span></li>`).join('')}</ol>`;
    document.getElementById('volet').hidden = false;
    const corps = document.getElementById('volet-corps');
    corps.querySelectorAll('[data-prolonger]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.prolonger, fin = corps.querySelector(`[data-prol="${i}"]`).value;
      changer(r.numero, { prolonger: { index: i, fin } }, 'Location prolongée');
    }));
    corps.querySelectorAll('[data-enreg-series]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.enregSeries, v = corps.querySelector(`[data-series="${i}"]`).value;
      changer(r.numero, { series: { index: i, series: v.split(/[,;]+/).map(x => x.trim()).filter(Boolean) } }, 'N° de série enregistrés : certificat visible dans l\'espace pro du client');
    }));
    document.getElementById('enreg-notes').addEventListener('click', () => {
      const corpsMaj = { note: document.getElementById('note').value };
      const er = document.getElementById('etat-retour'); if (er) corpsMaj.etatRetour = er.value;
      changer(r.numero, corpsMaj, 'Notes enregistrées');
    });
  }

  /* ---------- Demande d'avis Google après une location ---------- */
  const dateRetour = r => { const h = r.historique.filter(x => x.statut === 'retournee').pop(); return h ? h.date : r.updated_at; };
  const avisAFaire = r => r.statut === 'retournee' && !r.avisDemande && Date.now() - new Date(dateRetour(r)) < 14 * 86400000;
  function liensAvis(r, petit) {
    const url = (donnees.config || {}).avisUrl;
    if (!url) return '<span class="discret">Lien d\'avis Google à renseigner (variable LOCATION_AVIS_URL) pour demander un avis.</span>';
    const prenom = r.client.nom, objet = 'Votre location Tecniloc : votre avis compte';
    const mail = `Bonjour ${prenom},\n\nMerci d'avoir loué votre matériel chez Tecniloc (${resume(r)}).\n\nSi vous êtes satisfait, pouvez-vous nous laisser un avis sur Google ? Cela prend une minute et aide les professionnels de la région à nous trouver :\n${url}\n\nMerci et à bientôt,\nL'équipe Tecniloc — 04 75 32 42 31`;
    const sms = `Tecniloc : merci pour votre location ! Votre avis nous aide beaucoup, il prend une minute : ${url}`;
    const c = petit ? 'btn btn-petit' : 'btn';
    return `${r.client.email ? `<a class="${c} btn-secondaire" data-avis="${r.numero}" href="mailto:${encodeURIComponent(r.client.email)}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(mail)}">Avis par e-mail</a>` : ''}
      ${r.client.tel ? `<a class="${c} btn-secondaire" data-avis="${r.numero}" href="sms:${esc(r.client.tel.replace(/[^\d+]/g, ''))}?&body=${encodeURIComponent(sms)}">Avis par SMS</a>` : ''}`;
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-avis]');
    if (a) setTimeout(() => changer(a.dataset.avis, { avisDemande: true }, 'Demande d\'avis notée'), 300);
  });

  /* ---------- Demandes d'urgence chauffage ---------- */
  const STATUTS_URGENCE = { nouvelle: 'Nouvelle', rappelee: 'Client rappelé', traitee: 'Traitée', sansSuite: 'Sans suite' };
  const urgenceOuverte = u => ['nouvelle', 'rappelee'].includes(u.statut);
  const depuis = iso => { const min = Math.round((Date.now() - new Date(iso)) / 60000); return min < 60 ? `il y a ${Math.max(1, min)} min` : min < 1440 ? `il y a ${Math.round(min / 60)} h` : new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); };
  function carteUrgence(u) {
    const c = u.besoin && u.besoin.conseil && C.materiel(u.besoin.conseil);
    return `<div class="urgence-carte ${u.statut}">
      <div class="urgence-ligne"><strong>${esc(u.numero)}</strong> <span class="statut-urg ${u.statut}">${esc(STATUTS_URGENCE[u.statut])}</span> ${u.exemple ? '<span class="exemple">exemple</span>' : ''}<span class="discret">${depuis(u.created_at)}</span></div>
      <div class="urgence-ligne"><strong>${esc(u.societe || u.nom)}</strong>${u.societe ? ` · ${esc(u.nom)}` : ''} · <a href="tel:${esc(u.tel.replace(/\s/g, ''))}">${esc(u.tel)}</a>${u.email ? ` · <a href="mailto:${esc(u.email)}">${esc(u.email)}</a>` : ''}</div>
      <div>${esc(u.typeSite)} · ${esc([u.adresse, `${u.cp} ${u.ville}`].filter(Boolean).join(', '))}</div>
      <div>${u.kw ? `Chaudière ${u.kw} kW` : u.surface ? `${u.surface} m² chauffés` : 'Puissance inconnue'}${u.energie ? ` · ${esc(u.energie)}` : ''}${u.ecs ? ' · avec eau chaude sanitaire' : ''}${c ? ` → <strong>${esc(c.nom)}</strong>${u.besoin.plusieurs ? ' (plusieurs, sur étude)' : ''}` : ''}</div>
      ${u.message ? `<div class="discret">${esc(u.message)}</div>` : ''}
      <label class="urgence-note">Note interne<textarea data-unote="${u.numero}" rows="2">${esc(u.note || '')}</textarea></label>
      <div class="actions">${Object.keys(STATUTS_URGENCE).filter(k => k !== u.statut && k !== 'nouvelle').map(k => `<button class="btn btn-petit ${k === 'rappelee' ? 'btn-primaire' : 'btn-secondaire'}" data-urg="${u.numero}" data-ustatut="${k}">${esc(STATUTS_URGENCE[k])}</button>`).join('')}
        <button class="btn btn-petit btn-lien" data-urg="${u.numero}" data-ustatut="">Enregistrer la note</button></div>
    </div>`;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-urg]'); if (!b) return;
    const n = b.dataset.urg, note = document.querySelector(`[data-unote="${n}"]`);
    const corps = { note: note ? note.value : undefined };
    if (b.dataset.ustatut) corps.statut = b.dataset.ustatut;
    try {
      const u = await api(`admin/urgences/${n}`, 'PUT', corps);
      donnees.urgences[donnees.urgences.findIndex(x => x.numero === n)] = u;
      toast(b.dataset.ustatut ? `${n} : ${STATUTS_URGENCE[u.statut].toLowerCase()}` : 'Note enregistrée');
      route();
    } catch (err) { toast(err.message, true); }
  });
  function urgencesPage() {
    const l = donnees.urgences;
    app.innerHTML = `<div class="conteneur"><h1>Urgences chauffage</h1>
      <p class="discret">Demandes envoyées depuis la page « Urgence chauffage » du site. Rappelez le client, puis notez la suite donnée.</p>
      <div class="urgences">${l.map(carteUrgence).join('') || '<p class="discret">Aucune demande.</p>'}</div></div>`;
  }

  /* ---------- Demandes de services : prestation, compte pro, occasion, saisonnier, longue durée ---------- */
  const demandeOuverte = d => ['nouvelle', 'contacte', 'devis'].includes(d.statut);
  function detailsDemande(d) {
    const x = d.details || {};
    if (d.type === 'prestation') return `<strong>${esc(x.nom)}</strong>${x.date ? ` · souhaitée le ${C.dateCourte(x.date)}` : ''}${x.quantite ? ` · ${esc(x.quantite)}` : ''}${x.adresse ? `<br>${esc(x.adresse)}` : ''}`;
    if (d.type === 'compte-pro') return `${esc(x.activite)} · ${esc(x.volume)}${x.mensuelle ? ' · facture mensuelle' : ''}${d.siret ? ` · SIRET ${esc(d.siret)}` : ''}${x.adresseFacturation ? `<br>Facturation : ${esc(x.adresseFacturation)}` : ''}`;
    if (d.type === 'occasion') return x.annonce ? `<strong>${esc(x.titre)}</strong> · prix ${euros(x.prix)} HT${x.offre ? ` · <strong>offre ${euros(x.offre)} HT</strong>` : ''}${x.livraison ? ' · livraison' : ''}` : `Alerte : <strong>${esc(x.recherche)}</strong>`;
    if (d.type === 'saisonnier') return `${esc(x.typeSite)} · ${x.sites} site${x.sites > 1 ? 's' : ''}${x.kw ? ` · ${x.kw} kW` : ''}${x.energie ? ` · ${esc(x.energie)}` : ''}${x.astreinte ? ' · astreinte' : ''}`;
    if (d.type === 'longue-duree') return `<strong>${esc(x.materiels)}</strong><br>${x.mois} mois${x.debut ? ` dès le ${C.dateCourte(x.debut)}` : ''}${x.livraison ? ' · livraison' : ''}`;
    return '';
  }
  function carteDemande(d) {
    const pro = d.type === 'compte-pro';
    const suivants = Object.keys(S.STATUTS).filter(k => k !== d.statut && k !== 'nouvelle');
    return `<div class="urgence-carte demande-carte ${d.statut}">
      <div class="urgence-ligne"><strong>${esc(d.numero)}</strong> <span class="type-demande">${esc(S.TYPES[d.type])}</span> <span class="statut-dem ${d.statut}">${esc(S.STATUTS[d.statut])}</span> ${d.exemple ? '<span class="exemple">exemple</span>' : ''}<span class="discret">${depuis(d.created_at)}</span></div>
      <div class="urgence-ligne"><strong>${esc(d.societe || d.nom)}</strong>${d.societe ? ` · ${esc(d.nom)}` : ''} · <a href="tel:${esc(d.tel.replace(/\s/g, ''))}">${esc(d.tel)}</a>${d.email ? ` · <a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ''}${d.cp ? ` · ${esc(d.cp)} ${esc(d.ville)}` : ''}</div>
      <div>${detailsDemande(d)}</div>
      ${d.message ? `<div class="discret">${esc(d.message)}</div>` : ''}
      ${pro ? `<label class="remise-pro">Remise accordée (%)<input type="number" min="0" max="${C.REMISE_PRO_MAX * 100}" step="1" data-remise="${d.numero}" value="${d.remise ? Math.round(d.remise * 100) : ''}" placeholder="ex. ${S.COMPTE_PRO.remises.map(x => x * 100).join(', ')}"></label>` : ''}
      ${pro && d.statut === 'acceptee' ? `<div class="discret">Compte ouvert : la remise s'applique quand le client réserve connecté à son espace pro (${esc(d.email)}). Code d'accès à l'espace pro : panneau « Comptes professionnels ».</div>` : ''}
      <label class="urgence-note">Note interne<textarea data-dnote="${d.numero}" rows="2">${esc(d.note || '')}</textarea></label>
      <div class="actions">${suivants.map(k => `<button class="btn btn-petit ${k === 'contacte' || k === 'acceptee' ? 'btn-primaire' : 'btn-secondaire'}" data-dem="${d.numero}" data-dstatut="${k}">${esc(pro && k === 'acceptee' ? 'Ouvrir le compte' : S.STATUTS[k])}</button>`).join('')}
        <button class="btn btn-petit btn-lien" data-dem="${d.numero}" data-dstatut="">Enregistrer</button></div>
    </div>`;
  }
  // Accès à l'espace client pro : code à transmettre au client (affiché une seule fois)
  const accesDe = email => donnees.acces.find(a => a.email === email);
  function blocAcces(d) {
    const a = accesDe(d.email), code = codesAffiches[d.numero];
    const sujet = 'Votre accès à l\'espace client pro Tecniloc';
    const corps = `Bonjour,\n\nVotre espace client pro est ouvert : ${location.origin}/espace-pro\nE-mail : ${d.email}\nCode d'accès : ${code}\n\nVous y retrouvez vos réservations, votre remise de ${Math.round(d.remise * 100)} % et la synthèse mensuelle.\n\nL'agence Tecniloc`;
    return `<div class="bloc-acces"><strong>Espace pro</strong> ${a ? `<span class="discret">code créé le ${new Date(a.created_at).toLocaleDateString('fr-FR')}</span>` : '<span class="discret">pas encore de code d\'accès</span>'}
      ${code ? `<div class="code-acces"><span class="num">${esc(code)}</span> <a class="btn btn-petit btn-primaire" href="mailto:${esc(d.email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}">Envoyer par e-mail</a>
        <span class="discret">Notez-le ou envoyez-le maintenant : il ne sera plus affiché.</span></div>` : ''}
      <button class="btn btn-petit btn-secondaire" data-acces="${d.numero}">${a ? 'Nouveau code (remplace l\'ancien)' : 'Créer le code d\'accès'}</button></div>`;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-acces]'); if (!b) return;
    const d = donnees.demandes.find(x => x.numero === b.dataset.acces);
    if (accesDe(d.email) && !confirm('Créer un nouveau code ? L\'ancien ne fonctionnera plus et le client sera déconnecté.')) return;
    try {
      const r = await api(`admin/demandes/${d.numero}/acces`, 'POST', {});
      codesAffiches[d.numero] = r.code;
      donnees.acces = donnees.acces.filter(a => a.email !== r.email).concat([{ email: r.email, numero: d.numero, created_at: new Date().toISOString() }]);
      toast('Code d\'accès créé'); route();
    } catch (err) { toast(err.message, true); }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-dem]'); if (!b) return;
    const n = b.dataset.dem, note = document.querySelector(`[data-dnote="${n}"]`), remise = document.querySelector(`[data-remise="${n}"]`);
    const corps = { note: note ? note.value : undefined };
    if (remise && remise.value !== '') corps.remise = +remise.value;
    if (b.dataset.dstatut) corps.statut = b.dataset.dstatut;
    try {
      const d = await api(`admin/demandes/${n}`, 'PUT', corps);
      donnees.demandes[donnees.demandes.findIndex(x => x.numero === n)] = d;
      toast(b.dataset.dstatut ? `${n} : ${S.STATUTS[d.statut].toLowerCase()}` : 'Enregistré');
      route();
    } catch (err) { toast(err.message, true); }
  });
  function demandesPage() {
    const l = donnees.demandes.filter(d => filtreDemandes === 'toutes' || (filtreDemandes === 'ouvertes' ? demandeOuverte(d) : d.type === filtreDemandes));
    const comptes = donnees.demandes.filter(d => d.type === 'compte-pro' && d.statut === 'acceptee' && d.remise > 0);
    app.innerHTML = `<div class="conteneur"><h1>Demandes de services</h1>
      <p class="discret">Prestations avec technicien, comptes professionnels, matériel d'occasion, contrats saisonniers et longue durée, envoyés depuis le site. Rappelez le client, puis notez la suite donnée.</p>
      <div class="barre-outils"><label>Afficher<select id="f-dem"><option value="ouvertes">À traiter</option>${Object.entries(S.TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}<option value="toutes">Toutes</option></select></label></div>
      <div class="colonnes colonnes-demandes">
        <div class="urgences">${l.map(carteDemande).join('') || '<p class="discret">Aucune demande.</p>'}</div>
        <section class="panneau"><h2>Comptes professionnels <span class="badge">${comptes.length}</span></h2>
          ${comptes.map(d => `<div class="compte-pro"><div class="mouvement"><div class="qui"><strong>${esc(d.societe)}</strong><span>${esc(d.email)}${d.details && d.details.mensuelle ? ' · facture mensuelle' : ''}</span></div><div class="d"><strong>−${Math.round(d.remise * 100)} %</strong></div></div>${blocAcces(d)}</div>`).join('') || '<p class="discret">Aucun compte ouvert. Pour ouvrir un compte : indiquez la remise sur la demande, puis « Ouvrir le compte ».</p>'}
          <p class="discret">La remise (${C.REMISE_PRO_MAX * 100} % au plus) s'applique seulement aux réservations faites par le client connecté à son espace pro : créez-lui un code d'accès. Pour fermer un compte : passez la demande en « Sans suite » (l'espace pro est alors fermé aussi).</p></section>
      </div></div>`;
    const sel = document.getElementById('f-dem'); sel.value = filtreDemandes;
    sel.addEventListener('change', () => { filtreDemandes = sel.value; demandesPage(); });
  }

  /* ---------- Matériel d'occasion ---------- */
  function occasionAdmin() {
    const l = donnees.annonces;
    app.innerHTML = `<div class="conteneur"><h1>Matériel d'occasion</h1>
      <div class="colonnes">
        <section class="panneau"><h2>Mettre en vente</h2>
          <form class="grille-champs" id="f-annonce">
            <label class="large">Matériel du parc <span class="discret">(photo et fiche reprises)</span><select name="materiel"><option value="">Autre matériel</option>${C.MATERIELS.map(m => `<option value="${m.id}">${esc(m.nom)}</option>`).join('')}</select></label>
            <label class="large">Titre de l'annonce <span class="discret">(par défaut : nom du matériel)</span><input name="titre"></label>
            <label>Prix de vente HT (€)<input name="prix" inputmode="decimal" required></label>
            <label>Année<input name="annee" inputmode="numeric" maxlength="4"></label>
            <label>État<select name="etat">${S.OCCASION.etats.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
            <label class="large">Description<textarea name="description" placeholder="Heures, accessoires fournis, révision faite…"></textarea></label>
            <div class="large"><button class="btn btn-primaire" type="submit">Publier l'annonce</button></div>
          </form>
          <p class="discret">Pensez à retirer le matériel vendu du parc de location (<code>location/catalogue.js</code>) ou à l'immobiliser. ${esc(S.OCCASION.garantie)}</p></section>
        <section class="panneau"><h2>Annonces <span class="badge">${l.filter(a => a.statut !== 'vendue').length}</span></h2>
          ${l.map(a => `<div class="mouvement"><div class="qui"><strong>${esc(a.titre)}</strong> ${a.exemple ? '<span class="exemple">exemple</span>' : ''}<span>${euros(a.prix)} HT · ${esc(a.etat)}${a.annee ? ` · ${a.annee}` : ''} · <span class="statut-dem ${a.statut}">${esc(S.STATUTS_ANNONCE[a.statut])}</span></span></div>
            <div class="actions">${Object.keys(S.STATUTS_ANNONCE).filter(k => k !== a.statut).map(k => `<button class="btn btn-petit btn-secondaire" data-ann="${a.id}" data-astatut="${k}">${esc(S.STATUTS_ANNONCE[k])}</button>`).join('')}<button class="btn btn-petit btn-lien" data-ann-suppr="${a.id}">Retirer</button></div></div>`).join('') || '<p class="discret">Aucune annonce.</p>'}
        </section>
      </div></div>`;
    document.getElementById('f-annonce').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target.elements;
      try {
        const a = await api('admin/annonces', 'POST', { materiel: f.materiel.value, titre: f.titre.value, prix: f.prix.value, annee: f.annee.value, etat: f.etat.value, description: f.description.value });
        donnees.annonces.unshift(a); toast('Annonce publiée'); occasionAdmin();
      } catch (err) { toast(err.message, true); }
    });
    app.querySelectorAll('[data-ann]').forEach(b => b.addEventListener('click', async () => {
      try { const a = await api(`admin/annonces/${b.dataset.ann}`, 'PUT', { statut: b.dataset.astatut }); donnees.annonces[donnees.annonces.findIndex(x => x.id === a.id)] = a; toast(`Annonce : ${S.STATUTS_ANNONCE[a.statut].toLowerCase()}`); occasionAdmin(); }
      catch (err) { toast(err.message, true); }
    }));
    app.querySelectorAll('[data-ann-suppr]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Retirer cette annonce du site ?')) return;
      try { await api(`admin/annonces/${b.dataset.annSuppr}`, 'DELETE'); donnees.annonces = donnees.annonces.filter(x => x.id !== b.dataset.annSuppr); toast('Annonce retirée'); occasionAdmin(); }
      catch (err) { toast(err.message, true); }
    }));
  }

  /* ---------- Vitrine : avis clients, références de chantiers, note Google ---------- */
  const SOURCES_AVIS = ['Google', 'Client (courrier, e-mail)'];
  const NATURES = { location: 'Location de matériel', prestation: 'Prestation avec technicien', urgence: 'Chauffage de secours' };
  const optionsMateriels = () => C.MATERIELS.map(m => `<option value="${m.id}">${esc(m.nom)}</option>`).join('');
  function vitrinePage() {
    const avis = donnees.vitrine.filter(x => x.type === 'avis'), refs = donnees.vitrine.filter(x => x.type === 'reference'), g = donnees.google || {};
    const ligne = x => `<div class="mouvement${x.visible ? '' : ' masque'}"><div class="qui"><strong>${esc(x.type === 'avis' ? `${'★'.repeat(x.note)} ${x.auteur}` : x.titre)}</strong> ${x.exemple ? '<span class="exemple">exemple</span>' : ''}${x.visible ? '' : ' <span class="statut-dem sansSuite">masqué</span>'}
        <span>${esc(x.type === 'avis' ? x.texte : [x.client, x.lieu, x.annee].filter(Boolean).join(' · '))}</span></div>
      <div class="actions"><button class="btn btn-petit btn-secondaire" data-vit="${x.id}" data-visible="${x.visible ? '' : '1'}">${x.visible ? 'Masquer' : 'Afficher'}</button><button class="btn btn-petit btn-lien" data-vit-suppr="${x.id}">Supprimer</button></div></div>`;
    app.innerHTML = `<div class="conteneur"><h1>Vitrine : avis et références</h1>
      <p class="discret">Ce qui est publié sur la page d'accueil, la page « Avis et références », les fiches matériel et les pages de prestation. Publiez un avis ou le nom d'un client <strong>seulement avec son accord</strong>.</p>
      <section class="panneau"><h2>Note de la fiche Google</h2>
        <form class="grille-champs" id="f-google">
          <label>Note moyenne (sur 5)<input name="note" inputmode="decimal" value="${g.note ? String(g.note).replace('.', ',') : ''}" placeholder="ex. 4,8"></label>
          <label>Nombre d'avis<input name="nombre" inputmode="numeric" value="${g.nombre || ''}"></label>
          <label class="large">Lien de la fiche Google <span class="discret">(avis visibles par tous)</span><input name="url" value="${esc(g.url || '')}" placeholder="https://g.page/r/…"></label>
          <div class="large"><button class="btn btn-primaire" type="submit">Enregistrer</button> <span class="discret">Recopiez la note affichée sur votre fiche Google Business Profile (mise à jour à la main). Champs vides : rien n'est affiché.</span></div>
        </form></section>
      <div class="colonnes">
        <section class="panneau"><h2>Ajouter un avis</h2>
          <form class="grille-champs" id="f-avis">
            <label>Auteur <span class="discret">(prénom, initiale)</span><input name="auteur" required placeholder="ex. Marc D."></label>
            <label>Entreprise <span class="discret">(facultatif)</span><input name="societe"></label>
            <label>Note<select name="note">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)} ${n}/5</option>`).join('')}</select></label>
            <label>Date de l'avis<input name="date" type="month"></label>
            <label>Source<select name="source">${SOURCES_AVIS.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
            <label>Matériel concerné <span class="discret">(facultatif)</span><select name="materiel"><option value="">—</option>${optionsMateriels()}</select></label>
            <label class="large">Texte de l'avis<textarea name="texte" required></textarea></label>
            <div class="large"><button class="btn btn-primaire" type="submit">Publier l'avis</button></div>
          </form>
          <h2>Avis <span class="badge">${avis.filter(x => x.visible).length}</span></h2>${avis.map(ligne).join('') || '<p class="discret">Aucun avis.</p>'}</section>
        <section class="panneau"><h2>Ajouter une référence de chantier</h2>
          <form class="grille-champs" id="f-ref">
            <label class="large">Titre<input name="titre" required placeholder="ex. Équilibrage aéraulique d'un collège de 640 élèves"></label>
            <label>Client <span class="discret">(avec son accord)</span><input name="client"></label>
            <label>Lieu<input name="lieu" placeholder="ex. Annonay (07)"></label>
            <label>Année<input name="annee" inputmode="numeric" maxlength="4" value="${new Date().getFullYear()}"></label>
            <label>Nature<select name="nature">${Object.entries(NATURES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
            <label>Prestation <span class="discret">(si technicien)</span><select name="prestation"><option value="">—</option>${S.PRESTATIONS.map(p => `<option value="${p.id}">${esc(p.court)}</option>`).join('')}</select></label>
            <label class="large">Matériels utilisés <span class="discret">(Ctrl + clic pour plusieurs)</span><select name="materiels" multiple size="5">${optionsMateriels()}</select></label>
            <label class="large">Description<textarea name="description" required placeholder="Contexte, contraintes, ce qui a été fait, résultat (délai, mesures remises…)"></textarea></label>
            <div class="large"><button class="btn btn-primaire" type="submit">Publier la référence</button></div>
          </form>
          <h2>Références <span class="badge">${refs.filter(x => x.visible).length}</span></h2>${refs.map(ligne).join('') || '<p class="discret">Aucune référence.</p>'}</section>
      </div></div>`;
    const envoyer = (id, f) => document.getElementById(id).addEventListener('submit', async e => { e.preventDefault(); try { await f(e.target.elements); } catch (err) { toast(err.message, true); } });
    envoyer('f-google', async f => { const r = await api('admin/google', 'PUT', { note: f.note.value, nombre: f.nombre.value, url: f.url.value.trim() }); donnees.google = r.google; toast('Note Google enregistrée'); vitrinePage(); });
    envoyer('f-avis', async f => {
      const x = await api('admin/vitrine', 'POST', { type: 'avis', auteur: f.auteur.value, societe: f.societe.value, note: f.note.value, date: f.date.value, source: f.source.value, materiel: f.materiel.value, texte: f.texte.value });
      donnees.vitrine.unshift(x); toast('Avis publié'); vitrinePage();
    });
    envoyer('f-ref', async f => {
      const x = await api('admin/vitrine', 'POST', { type: 'reference', titre: f.titre.value, client: f.client.value, lieu: f.lieu.value, annee: f.annee.value, nature: f.nature.value, prestation: f.prestation.value,
        materiels: [...f.materiels.selectedOptions].map(o => o.value), description: f.description.value });
      donnees.vitrine.unshift(x); toast('Référence publiée'); vitrinePage();
    });
    app.querySelectorAll('[data-vit]').forEach(b => b.addEventListener('click', async () => {
      try { const x = await api(`admin/vitrine/${b.dataset.vit}`, 'PUT', { visible: !!b.dataset.visible }); donnees.vitrine[donnees.vitrine.findIndex(y => y.id === x.id)] = x; toast(x.visible ? 'Affiché sur le site' : 'Masqué du site'); vitrinePage(); }
      catch (err) { toast(err.message, true); }
    }));
    app.querySelectorAll('[data-vit-suppr]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Supprimer définitivement ?')) return;
      try { await api(`admin/vitrine/${b.dataset.vitSuppr}`, 'DELETE'); donnees.vitrine = donnees.vitrine.filter(x => x.id !== b.dataset.vitSuppr); toast('Supprimé'); vitrinePage(); }
      catch (err) { toast(err.message, true); }
    }));
  }

  /* ---------- Aujourd'hui ---------- */
  function jour() {
    const a = auj(), rs = donnees.reservations;
    const departs = rs.filter(r => ['demande', 'confirmee'].includes(r.statut) && periode(r).debut <= a);
    const retours = rs.filter(r => r.statut === 'sortie' && periode(r).fin <= a);
    const demandes = rs.filter(r => r.statut === 'demande');
    const demain = C.ajouterJours(a, 1);
    const departsDemain = rs.filter(r => ['demande', 'confirmee'].includes(r.statut) && periode(r).debut === demain);
    const sorties = rs.filter(r => r.statut === 'sortie');
    const unitesSorties = sorties.reduce((s, r) => s + r.lignes.reduce((t, l) => t + l.qte, 0), 0);
    const parcTotal = C.MATERIELS.reduce((s, m) => s + m.parc, 0);
    const mois = a.slice(0, 7);
    const ca = rs.filter(r => r.statut !== 'annulee' && periode(r).debut.slice(0, 7) === mois).reduce((s, r) => s + r.ht, 0);
    const ligneMvt = (r, quand) => `<div class="mouvement"><div class="qui"><button type="button" class="btn-lien lien-client" data-ouvrir="${r.numero}"><strong>${esc(nomClient(r))}</strong></button>
        <span>${esc(r.numero)} · ${esc(resume(r))}</span><span>${quand(r)} · ${esc(r.livraison.zone === 'agence' ? 'à l\'agence' : `livraison ${r.livraison.ville}`)}</span></div>
        <div class="actions">${statut(r.statut)}${boutonsStatut(r, true)}</div></div>`;
    const urg = donnees.urgences.filter(urgenceOuverte);
    app.innerHTML = `<div class="conteneur">
      <h1>Aujourd'hui, ${C.dateCourte(a)}</h1>
      ${blocEcheances('Certificats et contrôles à renouveler')}
      ${(l => (l.length ? `<section class="panneau"><h2>Nouvelles demandes de services <span class="badge">${l.length}</span></h2>${l.map(d => `<div class="mouvement"><div class="qui"><a href="#/demandes"><strong>${esc(d.societe || d.nom)}</strong></a><span>${esc(d.numero)} · ${esc(S.TYPES[d.type])} · ${depuis(d.created_at)}</span></div></div>`).join('')}</section>` : ''))(donnees.demandes.filter(d => d.statut === 'nouvelle'))}
      ${urg.length ? `<section class="panneau panneau-urgence"><h2>Urgences chauffage à traiter <span class="badge">${urg.length}</span></h2><div class="urgences">${urg.map(carteUrgence).join('')}</div></section>` : ''}
      <div class="kpis">
        <div class="kpi"><small>Demandes à confirmer</small><strong>${demandes.length}</strong></div>
        <div class="kpi"><small>Matériels en location</small><strong>${unitesSorties} / ${parcTotal}</strong></div>
        <div class="kpi ${retours.some(enRetard) ? 'alerte-kpi' : ''}"><small>Retours en retard</small><strong>${retours.filter(enRetard).length}</strong></div>
        <div class="kpi"><small>Locations du mois (HT)</small><strong>${euros(Math.round(ca))}</strong></div>
      </div>
      <div class="colonnes">
        <section class="panneau"><h2>Départs <span class="badge">${departs.length}</span></h2>${departs.map(r => ligneMvt(r, x => periode(x).debut < a ? `<span class="erreur">prévu le ${C.dateCourte(periode(x).debut)}</span>` : 'aujourd\'hui')).join('') || '<p class="discret">Aucun départ prévu.</p>'}</section>
        <section class="panneau"><h2>Retours <span class="badge">${retours.length}</span></h2>${retours.map(r => ligneMvt(r, x => enRetard(x) ? `<span class="erreur">attendu le ${C.dateCourte(periode(x).fin)}</span>` : 'aujourd\'hui')).join('') || '<p class="discret">Aucun retour attendu.</p>'}</section>
        <section class="panneau"><h2>À confirmer <span class="badge">${demandes.length}</span></h2>${demandes.map(r => ligneMvt(r, x => `retrait le ${C.dateCourte(periode(x).debut)}`)).join('') || '<p class="discret">Aucune demande en attente.</p>'}</section>
        ${(l => (l.length ? `<section class="panneau"><h2>Avis Google à demander <span class="badge">${l.length}</span></h2>${l.map(r => `<div class="mouvement"><div class="qui"><button type="button" class="btn-lien lien-client" data-ouvrir="${r.numero}"><strong>${esc(nomClient(r))}</strong></button><span>${esc(r.numero)} · rendu le ${C.dateCourte(dateRetour(r).slice(0, 10))}</span></div><div class="actions">${liensAvis(r, true)}</div></div>`).join('')}</section>` : ''))(rs.filter(avisAFaire))}
        <section class="panneau"><h2>Départs de demain <span class="badge">${departsDemain.length}</span></h2>${departsDemain.map(r => ligneMvt(r, () => 'demain')).join('') || '<p class="discret">Rien à préparer pour demain.</p>'}</section>
      </div></div>`;
  }

  /* ---------- Réservations ---------- */
  function reservations() {
    const t = filtre.texte.toLowerCase();
    const liste = donnees.reservations.filter(r =>
      (filtre.statut === 'toutes' || (filtre.statut === 'actives' ? C.STATUTS_BLOQUANTS.includes(r.statut) : r.statut === filtre.statut)) &&
      (!t || [r.numero, r.client.societe, r.client.nom, r.client.email, r.chantier, resume(r)].join(' ').toLowerCase().includes(t)))
      .sort((a, b) => (periode(a).debut < periode(b).debut ? -1 : 1));
    app.innerHTML = `<div class="conteneur"><h1>Réservations</h1>
      <div class="barre-outils">
        <label>Statut<select id="f-statut">
          <option value="actives">En cours et à venir</option>${Object.entries(C.STATUTS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}<option value="toutes">Toutes</option>
        </select></label>
        <label>Rechercher<input id="f-texte" type="search" placeholder="Client, numéro, matériel…" value="${esc(filtre.texte)}"></label>
      </div>
      <div class="panneau defile"><table class="tableau"><thead><tr><th>N°</th><th>Client</th><th>Matériel</th><th>Période</th><th>Statut</th><th class="d">HT</th></tr></thead><tbody>
      ${liste.map(r => { const p = periode(r); return `<tr class="cliquable" data-ouvrir="${r.numero}"><td>${esc(r.numero)} ${r.exemple ? '<span class="exemple">exemple</span>' : ''}</td><td>${esc(nomClient(r))}</td><td>${esc(resume(r))}</td>
        <td class="num">${C.dateCourte(p.debut)} → ${C.dateCourte(p.fin)}${enRetard(r) ? ' <span class="erreur">retard</span>' : ''}</td><td>${statut(r.statut)}</td><td class="d num">${euros(r.ht)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="discret">Aucune réservation.</td></tr>'}
      </tbody></table></div></div>`;
    const s = document.getElementById('f-statut'); s.value = filtre.statut;
    s.addEventListener('change', () => { filtre.statut = s.value; reservations(); });
    const tx = document.getElementById('f-texte');
    tx.addEventListener('input', () => { filtre.texte = tx.value; clearTimeout(tx.t); tx.t = setTimeout(() => { reservations(); const n = document.getElementById('f-texte'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
  }

  /* ---------- Planning d'occupation ---------- */
  function planning() {
    const lundi = s => C.ajouterJours(s, -((C.jourSemaine(s) + 6) % 7));
    if (!debutPlanning) debutPlanning = lundi(auj());
    const N = 28, jours = Array.from({ length: N }, (_, i) => C.ajouterJours(debutPlanning, i)), fin = jours[N - 1];
    const actives = donnees.reservations.filter(r => C.STATUTS_BLOQUANTS.includes(r.statut));
    app.innerHTML = `<div class="conteneur"><h1>Planning du parc</h1>
      <div class="barre-outils"><button class="btn btn-secondaire btn-petit" data-sem="-7">‹ Semaine précédente</button><button class="btn btn-secondaire btn-petit" data-sem="0">Cette semaine</button><button class="btn btn-secondaire btn-petit" data-sem="7">Semaine suivante ›</button>
        <span class="discret">Unités occupées / parc. Hachuré : immobilisation. Touchez une case pour voir les réservations du jour.</span></div>
      <div class="panneau defile"><table class="planning"><thead><tr><th class="mat">Matériel</th>${jours.map(s => { const d = C.enDate(s); const we = [0, 6].includes(d.getUTCDay()); return `<th class="${we ? 'we' : ''} ${s === auj() ? 'auj' : ''}">${C.JOURS[d.getUTCDay()].slice(0, 2)}<br>${d.getUTCDate()}</th>`; }).join('')}</tr></thead><tbody>
      ${C.MATERIELS.map(m => {
        const occ = C.occupation(m.id, debutPlanning, fin, actives, donnees.blocages);
        const blq = C.occupation(m.id, debutPlanning, fin, [], donnees.blocages);
        return `<tr><th class="mat" title="${esc(m.nom)}">${esc(m.nom)} <span class="discret">(${m.parc})</span></th>${jours.map(s => {
          const n = occ[s], cls = [n >= m.parc ? 'plein' : n / m.parc > .5 ? 'o2' : n > 0 ? 'o1' : '', blq[s] ? 'bloc' : '', s === auj() ? 'auj' : ''].join(' ');
          return `<td class="${cls}" data-cell="${m.id}|${s}" title="${esc(m.nom)} — ${C.dateCourte(s)} : ${n}/${m.parc}">${n || ''}</td>`;
        }).join('')}</tr>`;
      }).join('')}</tbody></table></div>
      <div id="jour-detail"></div></div>`;
    app.querySelectorAll('[data-sem]').forEach(b => b.addEventListener('click', () => { debutPlanning = +b.dataset.sem ? C.ajouterJours(debutPlanning, +b.dataset.sem) : lundi(auj()); planning(); }));
    app.querySelector('.planning').addEventListener('click', e => {
      const td = e.target.closest('[data-cell]'); if (!td) return;
      const [id, s] = td.dataset.cell.split('|'), m = C.materiel(id);
      const rs = actives.filter(r => r.lignes.some(l => l.materiel === id && l.debut <= s && l.fin >= s));
      const bs = donnees.blocages.filter(b => b.materiel === id && b.debut <= s && b.fin >= s);
      document.getElementById('jour-detail').innerHTML = `<div class="panneau" style="margin-top:14px"><h2>${esc(m.nom)} — ${C.dateCourte(s)}</h2>
        ${rs.map(r => `<div class="mouvement"><div class="qui"><button type="button" class="btn-lien lien-client" data-ouvrir="${r.numero}"><strong>${esc(nomClient(r))}</strong></button><span>${esc(r.numero)} · ${r.lignes.filter(l => l.materiel === id).map(l => `${l.qte} u. du ${C.dateCourte(l.debut)} au ${C.dateCourte(l.fin)}`).join(', ')}</span></div>${statut(r.statut)}</div>`).join('')}
        ${bs.map(b => `<div class="mouvement"><div class="qui"><strong>${esc(b.motif)}</strong><span>${b.qte} u. immobilisée${b.qte > 1 ? 's' : ''} du ${C.dateCourte(b.debut)} au ${C.dateCourte(b.fin)}</span></div></div>`).join('')}
        ${rs.length || bs.length ? '' : '<p class="discret">Tout le parc est libre ce jour-là.</p>'}</div>`;
    });
  }

  /* ---------- Parc et immobilisations ---------- */
  function parc() {
    const a = auj();
    const actives = donnees.reservations.filter(r => C.STATUTS_BLOQUANTS.includes(r.statut));
    app.innerHTML = `<div class="conteneur"><h1>Parc et immobilisations</h1>
      <div class="colonnes">
        <section class="panneau defile"><h2>Matériel</h2><table class="tableau"><thead><tr><th>Matériel</th><th class="d">Parc</th><th class="d">Libres aujourd'hui</th><th class="d">Jour / sem.</th></tr></thead><tbody>
          ${C.MATERIELS.map(m => { const l = C.disponibles(m.id, a, a, actives, donnees.blocages); return `<tr><td>${esc(m.nom)}<br><span class="discret">${esc(C.categorie(m.cat).nom)}</span></td><td class="d num">${m.parc}</td><td class="d num ${l ? '' : 'erreur'}">${l}</td><td class="d num">${euros(m.jour)} / ${euros(m.semaine)}</td></tr>`; }).join('')}
        </tbody></table><p class="discret">Tarifs, quantités, ajout ou retrait d'un matériel : onglet <a href="#/materiels">Matériels</a>.</p></section>
        <section class="panneau"><h2>Étalonnages</h2>
          ${C.MATERIELS.filter(m => m.etalonnage).map(m => { const e = C.etalonnage(m, a);
            const lignes = e.unites.length ? e.unites.map(u => `<span class="${u.etat === 'expiree' ? 'erreur' : u.etat === 'bientot' ? 'attention' : ''}">${esc(u.serie || 'N° de série ?')} · ${u.etat === 'inconnue' ? 'date non renseignée' : `${u.etat === 'expiree' ? 'expiré le' : 'valide jusqu\'au'} ${C.dateFr(u.validite)}${u.etat === 'bientot' ? ' (à renouveler)' : ''}`}</span>`).join('<br>') : '<span class="discret">N° de série et date de validité à renseigner</span>';
            return `<div class="mouvement"><div class="qui"><strong>${esc(m.nom)}</strong><span>${e.certificat ? 'Certificat remis au client' : 'Certificat à préciser'} · ${m.parc} u.</span></div><div class="d">${lignes}</div></div>`; }).join('')}
          <p class="discret">N° de série et fins de validité : tirés des certificats déposés dans l'onglet <a href="#/documents">Documents</a>. Alerte 30 jours avant l'échéance.</p>
        </section>
        <section class="panneau"><h2>Immobiliser du matériel</h2>
          <form class="grille-champs" id="f-bloc">
            <label class="large">Matériel<select name="materiel">${C.MATERIELS.map(m => `<option value="${m.id}">${esc(m.nom)}</option>`).join('')}</select></label>
            <label>Du<input type="date" name="debut" value="${a}" required></label>
            <label>Au<input type="date" name="fin" value="${C.ajouterJours(a, 2)}" required></label>
            <label>Quantité<input type="number" name="qte" min="1" value="1"></label>
            <label>Motif<input name="motif" placeholder="Entretien, réparation, VGP…"></label>
            <div class="large"><button class="btn btn-primaire" type="submit">Immobiliser</button></div>
          </form>
          <h2 style="margin-top:18px">Immobilisations</h2>
          ${donnees.blocages.length ? donnees.blocages.slice().sort((x, y) => (x.debut < y.debut ? -1 : 1)).map(b => `<div class="mouvement"><div class="qui"><strong>${esc(C.materiel(b.materiel) ? C.materiel(b.materiel).nom : b.materiel)}</strong><span>${b.qte} u. · ${esc(b.motif)} · ${C.dateCourte(b.debut)} → ${C.dateCourte(b.fin)}</span></div><button class="btn btn-petit btn-lien" data-suppr="${b.id}">Lever</button></div>`).join('') : '<p class="discret">Aucune immobilisation.</p>'}
        </section>
      </div></div>`;
    document.getElementById('f-bloc').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target.elements;
      try {
        const b = await api('admin/blocages', 'POST', { materiel: f.materiel.value, debut: f.debut.value, fin: f.fin.value, qte: f.qte.value, motif: f.motif.value });
        donnees.blocages.push(b); toast('Matériel immobilisé'); parc();
      } catch (err) { toast(err.message, true); }
    });
    app.querySelectorAll('[data-suppr]').forEach(b => b.addEventListener('click', async () => {
      try { await api(`admin/blocages/${b.dataset.suppr}`, 'DELETE'); donnees.blocages = donnees.blocages.filter(x => x.id !== b.dataset.suppr); toast('Immobilisation levée'); parc(); }
      catch (err) { toast(err.message, true); }
    }));
  }

  /* ---------- Fichiers déposés (photo, fiche, certificat…) ---------- */
  async function deposer(fichier, acces) {
    if (!fichier) return null;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(fichier.type)) throw new Error(`${fichier.name} : PDF, JPEG, PNG ou WebP attendu`);
    if (fichier.size > 20 * 1024 * 1024) throw new Error(`${fichier.name} : 20 Mo au plus`);
    const r = await fetch(`api/admin/fichiers?acces=${acces}`, { method: 'POST', headers: { 'Content-Type': fichier.type }, body: fichier });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { connexion(); throw new Error('Connexion requise'); }
    if (!r.ok) throw new Error(j.error || 'Dépôt du fichier impossible');
    return j.fichier;
  }
  const lienDoc = d => (C.TYPES_DOC[d.type] && !C.TYPES_DOC[d.type].prive ? d.fichier : `api/admin/documents/${d.id}/fichier`);
  const nomMateriel = id => (C.materiel(id) ? C.materiel(id).nom : id);
  // Document privé : ouvert avec la session admin (et dans la démonstration, servi par le serveur simulé)
  document.addEventListener('click', async e => {
    const a = e.target.closest('[data-doc-prive]'); if (!a) return;
    e.preventDefault();
    const fen = window.open('', '_blank');
    try {
      const r = await fetch(`api/admin/documents/${a.dataset.docPrive}/fichier`);
      if (!r.ok) throw new Error('Fichier introuvable');
      const url = URL.createObjectURL(await r.blob());
      if (fen) fen.location = url; else location.assign(url);
    } catch (err) { if (fen) fen.close(); toast(err.message, true); }
  });
  async function recharger(page) { await charger(); if (page) location.hash = page; route(); }

  /* ---------- Matériels : ajouter, modifier, retirer de la location ---------- */
  let rechercheMat = '';
  const entreeParc = id => (donnees.parc || []).find(x => x.id === id);
  function materielsPage() {
    const tous = [...C.MATERIELS, ...C.RETIRES], q = C.normaliserTexte ? C.normaliserTexte(rechercheMat) : rechercheMat.toLowerCase();
    const liste = tous.sort((x, y) => (y.ajout ? 1 : 0) - (x.ajout ? 1 : 0)).filter(m => !q || `${m.nom} ${m.marque || ''} ${m.ref || ''} ${m.id}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
    const badges = m => [m.ajout ? '<span class="pastille ajout">ajouté</span>' : '', m.modifie ? '<span class="pastille modifie">modifié</span>' : '', m.retire ? '<span class="pastille retire">retiré</span>' : ''].join(' ');
    app.innerHTML = `<div class="conteneur"><div class="titre-ligne"><h1>Matériels <span class="discret">(${C.MATERIELS.length} en location${C.RETIRES.length ? `, ${C.RETIRES.length} retiré${C.RETIRES.length > 1 ? 's' : ''}` : ''})</span></h1><button class="btn btn-primaire" id="ajout-mat">+ Ajouter un matériel</button></div>
      <p class="discret">Un matériel ajouté ou modifié est en ligne aussitôt : fiche, catalogue, réservation. Les certificats, VGP et notices se déposent dans l'onglet <a href="#/documents">Documents</a>.</p>
      <section class="panneau"><input type="search" id="cherche-mat" placeholder="Rechercher : nom, marque, référence…" value="${esc(rechercheMat)}" aria-label="Rechercher un matériel">
      <div class="tableau-defile"><table class="tableau"><thead><tr><th>Matériel</th><th>Catégorie</th><th class="d">Parc</th><th class="d">Jour HT</th><th class="d">Docs</th><th></th></tr></thead><tbody>
        ${liste.map(m => { const nd = (donnees.documents || []).filter(d => d.materiel === m.id && !d.archive).length;
          return `<tr class="${m.retire ? 'masque' : ''}"><td><strong>${esc(m.nom)}</strong> ${badges(m)}<br><span class="discret">${esc([m.marque, m.ref].filter(Boolean).join(' · '))}</span></td>
          <td>${esc(C.categorie(m.cat) ? C.categorie(m.cat).nom : m.cat)}</td><td class="d num">${m.parc}</td><td class="d num">${euros(m.jour)}</td>
          <td class="d num">${nd ? `<a href="#/documents" data-docs="${m.id}">${nd}</a>` : '—'}</td>
          <td class="d"><button class="btn btn-petit btn-secondaire" data-modif="${m.id}">Modifier</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="discret">Aucun matériel trouvé.</td></tr>'}
      </tbody></table></div></section></div>`;
    const ch = document.getElementById('cherche-mat');
    ch.addEventListener('input', () => { rechercheMat = ch.value; const pos = ch.selectionStart; materielsPage(); const n = document.getElementById('cherche-mat'); n.focus(); n.setSelectionRange(pos, pos); });
    document.getElementById('ajout-mat').addEventListener('click', () => formMateriel(null));
    app.querySelectorAll('[data-modif]').forEach(b => b.addEventListener('click', () => formMateriel(b.dataset.modif)));
    app.querySelectorAll('[data-docs]').forEach(a => a.addEventListener('click', () => { filtreDocs = a.dataset.docs; }));
  }
  function formMateriel(id) {
    const m = id ? C.materiel(id) : null, e = id && entreeParc(id);
    const brut = (e && e.champs) || (id && C.BRUTS.find(x => x.id === id)) || {};
    const v = k => (m ? m[k] : '') ?? '';
    const auto = k => (brut[k] ? brut[k] : '');
    const txt = a => (a || []).join('\n');
    const conso = (m ? m.conso : []).map(c => [c.nom, c.prix || '', c.unite, c.ref || ''].join(' ; ').replace(/( ; )+$/, '')).join('\n');
    const etal = m && m.etalonnage ? (m.etalonnage.certificat ? 'certificat' : 'sans-certificat') : '';
    const case_ = (k, t) => `<label class="case large"><input type="checkbox" name="${k}" ${m && m[k] ? 'checked' : ''}> ${t}</label>`;
    document.getElementById('volet-corps').innerHTML = `
      <div class="volet-tete"><h2 id="volet-titre">${m ? `Modifier : ${esc(m.nom)}` : 'Ajouter un matériel'}</h2><button class="fermer" data-fermer aria-label="Fermer">×</button></div>
      ${m && !m.ajout ? `<p class="discret">Fiche d'origine${m.modifie ? ' <strong>modifiée dans l\'administration</strong>' : ''}. Vos changements remplacent ceux du fichier catalogue ; « Rétablir l'origine » les annule.</p>` : ''}
      <form class="grille-champs" id="f-mat">
        <label class="large">Nom affiché<input name="nom" required maxlength="140" value="${esc(v('nom'))}" placeholder="Carotteuse diamant Hilti DD 150-U"></label>
        <label>Catégorie<select name="cat">${C.CATEGORIES.map(c => `<option value="${c.id}" ${v('cat') === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>
        <label>Nombre au parc<input type="number" name="parc" min="1" max="99" required value="${esc(v('parc') || 1)}"></label>
        <label>Marque<input name="marque" maxlength="80" value="${esc(v('marque'))}"></label>
        <label>Référence fabricant<input name="ref" maxlength="80" value="${esc(v('ref'))}"></label>
        <label>Prix jour HT (€)<input type="number" name="jour" min="1" step="0.5" required value="${esc(v('jour'))}"></label>
        <label>Valeur d'achat HT (€)<input type="number" name="valeur" min="1" required value="${esc(v('valeur'))}"></label>
        <label>Week-end HT <span class="discret">(vide = 1,5 × jour)</span><input type="number" name="weekend" min="0" step="0.5" value="${esc(auto('weekend'))}"></label>
        <label>Semaine HT <span class="discret">(vide = 4 × jour)</span><input type="number" name="semaine" min="0" step="0.5" value="${esc(auto('semaine'))}"></label>
        <label>Caution (€) <span class="discret">(vide = 30 % de la valeur)</span><input type="number" name="caution" min="0" value="${esc(auto('caution'))}"></label>
        <label>Poids (kg)<input type="number" name="poids" min="0" step="0.1" value="${esc(v('poids') || '')}"></label>
        <label class="large">Résumé <span class="discret">(cartes et haut de fiche)</span><textarea name="resume" rows="2" maxlength="400" required>${esc(v('resume'))}</textarea></label>
        <label class="large">Capacités <span class="discret">(une par ligne : diamètres, matières…)</span><textarea name="plage" rows="3">${esc(txt(m && m.plage))}</textarea></label>
        <label class="large">Caractéristiques <span class="discret">(une par ligne)</span><textarea name="caracs" rows="4">${esc(txt(m && m.caracs))}</textarea></label>
        <label class="large">Fourni avec <span class="discret">(une ligne par élément)</span><textarea name="inclus" rows="3">${esc(txt(m && m.inclus))}</textarea></label>
        <label class="large">Consommables vendus <span class="discret">(une ligne : nom ; prix HT ; unité ; réf. — prix vide = sur devis)</span><textarea name="conso" rows="3" placeholder="Couronne diamant Ø 52 ; 85 ; pièce">${esc(conso)}</textarea></label>
        <label class="large">Note pour le client <span class="discret">(précautions, conditions)</span><textarea name="note" rows="2">${esc(v('note'))}</textarea></label>
        <label class="large">Habilitation requise <span class="discret">(CACES, autorisation…)</span><input name="caces" value="${esc(v('caces'))}"></label>
        <label>Étalonnage<select name="etalonnage"><option value="">Pas un appareil de mesure</option><option value="certificat" ${etal === 'certificat' ? 'selected' : ''}>Appareil de mesure, certificat remis</option><option value="sans-certificat" ${etal === 'sans-certificat' ? 'selected' : ''}>Appareil de mesure, sans certificat</option></select></label>
        <div></div>
        ${case_('livraisonObligatoire', 'Livraison obligatoire (trop lourd pour un retrait à l\'agence)')}
        ${case_('porteEngin', 'Transport par porte-engin')}
        <label>Photo <span class="discret">(JPEG, PNG ou WebP)</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
        <div>${m && m.photo ? `<img src="${esc(m.photo)}" alt="" class="vignette-mat">` : '<span class="discret">Sans photo : pictogramme de la catégorie</span>'}</div>
        <label class="large">Fiche technique du fabricant <span class="discret">(PDF${m && m.fiche ? ` — actuelle : <a href="${esc(m.fiche)}" target="_blank" rel="noopener">voir</a>` : ''})</span><input type="file" name="fiche" accept="application/pdf"></label>
        ${m ? `<label class="case large"><input type="checkbox" name="retire" ${m.retire ? 'checked' : ''}> <strong>Retiré de la location</strong> (vendu, hors service : n'apparaît plus sur le site, les réservations passées restent)</label>` : ''}
        <div class="large actions-form"><button class="btn btn-primaire" type="submit">${m ? 'Enregistrer' : 'Mettre en ligne'}</button>
          ${m && m.modifie && !m.ajout ? '<button class="btn btn-secondaire" type="button" id="origine-mat">Rétablir l\'origine</button>' : ''}
          ${m && m.ajout ? '<button class="btn btn-lien erreur" type="button" id="suppr-mat">Supprimer</button>' : ''}</div>
      </form>`;
    document.getElementById('volet').hidden = false;
    const f = document.getElementById('f-mat'), consoInitial = f.elements.conso.value;
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const el = f.elements, bouton = f.querySelector('[type=submit]');
      const corps = {};
      for (const k of ['nom', 'cat', 'parc', 'marque', 'ref', 'jour', 'valeur', 'weekend', 'semaine', 'caution', 'poids', 'resume', 'plage', 'caracs', 'inclus', 'note', 'caces', 'etalonnage']) corps[k] = el[k].value;
      for (const k of ['livraisonObligatoire', 'porteEngin', 'retire']) corps[k] = !!(el[k] && el[k].checked);
      if (!m || el.conso.value !== consoInitial) corps.conso = el.conso.value;
      bouton.disabled = true;
      try {
        const photo = await deposer(el.photo.files[0], 'public'), fiche = await deposer(el.fiche.files[0], 'public');
        corps.photo = photo || (m && /^fichiers\//.test(m.photo || '') ? m.photo : '');
        corps.fiche = fiche || (m && /^fichiers\//.test(m.fiche || '') && !(donnees.perso && donnees.perso.docs && donnees.perso.docs[m.id] && donnees.perso.docs[m.id].fiche === m.fiche) ? m.fiche : '');
        const r = await api(m ? `admin/materiels/${m.id}` : 'admin/materiels', m ? 'PUT' : 'POST', corps);
        fermerVolet(); await recharger('#/materiels');
        toast(m ? 'Fiche enregistrée, en ligne' : `${r.materiel.nom} est en ligne`);
      } catch (err) { toast(err.message, true); bouton.disabled = false; }
    });
    const suppr = async (msg, ok) => { if (!confirm(msg)) return; try { await api(`admin/materiels/${m.id}`, 'DELETE'); fermerVolet(); await recharger('#/materiels'); toast(ok); } catch (err) { toast(err.message, true); } };
    const o = document.getElementById('origine-mat'); if (o) o.addEventListener('click', () => suppr('Revenir à la fiche d\'origine (fichier catalogue) ?', 'Fiche d\'origine rétablie'));
    const s = document.getElementById('suppr-mat'); if (s) s.addEventListener('click', () => suppr('Supprimer définitivement ce matériel ? (S\'il a déjà été loué : cochez plutôt « Retiré de la location ».)', 'Matériel supprimé'));
  }

  /* ---------- Documents : certificats d'étalonnage, VGP, contrôles, notices ---------- */
  let filtreDocs = '', voirArchives = false;
  const classeEcheance = e => (e.expire ? 'erreur' : e.restant <= 15 ? 'attention' : '');
  const texteEcheance = e => (e.expire ? `expiré depuis le ${C.dateFr(e.validite)}` : `expire le ${C.dateFr(e.validite)} (${e.restant} j)`);
  function blocEcheances(titre) {
    const ec = donnees.echeances || [];
    if (!ec.length) return '';
    return `<section class="panneau"><h2>${titre} <span class="badge badge-urgence">${ec.length}</span></h2>${ec.map(e => `<div class="mouvement"><div class="qui"><strong>${esc(nomMateriel(e.materiel))}</strong><span>${esc(C.TYPES_DOC[e.type].court)}${e.serie ? ` · n° ${esc(e.serie)}` : ''}${e.organisme ? ` · ${esc(e.organisme)}` : ''}</span></div>
      <div class="actions"><span class="${classeEcheance(e)}">${texteEcheance(e)}</span><a class="btn btn-petit btn-secondaire" href="#/documents" data-renouv="${e.id}">Déposer le nouveau</a></div></div>`).join('')}</section>`;
  }
  function lierRenouvellement() {
    app.querySelectorAll('[data-renouv]').forEach(a => a.addEventListener('click', () => { const d = donnees.documents.find(x => x.id === a.dataset.renouv); if (d) renouveler = d; }));
  }
  let renouveler = null;
  function documentsPage() {
    const docs = (donnees.documents || []).filter(d => (!filtreDocs || d.materiel === filtreDocs) && (voirArchives || !d.archive));
    const pre = renouveler; renouveler = null;
    const tous = [...C.MATERIELS, ...C.RETIRES].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    const choisi = pre ? pre.materiel : filtreDocs;
    const series = [...new Set((donnees.documents || []).filter(d => d.serie).map(d => `${d.materiel}|${d.serie}`))];
    app.innerHTML = `<div class="conteneur"><h1>Documents du parc</h1>
      <p class="discret">Déposez le nouveau certificat ou rapport : il remplace automatiquement le précédent (même matériel, même type, même n° de série), qui reste consultable dans les archives. Certificats, VGP et rapports restent privés : seul le client pro qui loue l'appareil voit le certificat dans son espace. Fiches techniques et notices sont publiées sur la fiche du matériel.</p>
      <div class="colonnes">
        <section class="panneau"><h2>${pre ? 'Renouveler un document' : 'Déposer un document'}</h2>
          <form class="grille-champs" id="f-doc">
            <label class="large">Matériel<select name="materiel" required><option value="">Choisir…</option>${tous.map(m => `<option value="${m.id}" ${choisi === m.id ? 'selected' : ''}>${esc(m.nom)}${m.retire ? ' (retiré)' : ''}</option>`).join('')}</select></label>
            <label>Type<select name="type">${Object.entries(C.TYPES_DOC).map(([k, t]) => `<option value="${k}" ${(pre ? pre.type : 'etalonnage') === k ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select></label>
            <label>N° de série de l'appareil<input name="serie" list="liste-series" maxlength="60" value="${esc(pre ? pre.serie : '')}" placeholder="Obligatoire si plusieurs au parc"></label>
            <datalist id="liste-series"></datalist>
            <label>Date du document<input type="date" name="date" required max="${auj()}" value="${auj()}"></label>
            <label data-validite>Fin de validité<input type="date" name="validite" value="${C.ajouterJours(auj(), 365)}"></label>
            <label>Organisme<input name="organisme" maxlength="100" value="${esc(pre ? pre.organisme : '')}" placeholder="Laboratoire, fabricant, bureau de contrôle"></label>
            <label>Titre <span class="discret">(facultatif)</span><input name="titre" maxlength="140"></label>
            <label class="large">Fichier <span class="discret">(PDF ou photo, 20 Mo au plus)</span><input type="file" name="fichier" required accept="application/pdf,image/jpeg,image/png,image/webp"></label>
            <div class="large"><button class="btn btn-primaire" type="submit">Enregistrer le document</button></div>
          </form></section>
        <div>${blocEcheances('À renouveler sous 30 jours')}
        <section class="panneau"><h2>Documents en vigueur</h2>
          <div class="filtres"><select id="filtre-docs" aria-label="Filtrer par matériel"><option value="">Tous les matériels</option>${tous.filter(m => (donnees.documents || []).some(d => d.materiel === m.id)).map(m => `<option value="${m.id}" ${filtreDocs === m.id ? 'selected' : ''}>${esc(m.nom)}</option>`).join('')}</select>
          <label class="case"><input type="checkbox" id="voir-archives" ${voirArchives ? 'checked' : ''}> Afficher les archives</label></div>
          ${docs.length ? docs.map(d => { const t = C.TYPES_DOC[d.type] || { court: d.type };
            const ec = d.validite && !d.archive ? (d.validite < auj() ? 'erreur' : C.ecart(auj(), d.validite) <= 30 ? 'attention' : '') : '';
            return `<div class="mouvement ${d.archive ? 'masque' : ''}"><div class="qui"><a href="${esc(lienDoc(d))}" target="_blank" rel="noopener" ${C.TYPES_DOC[d.type] && C.TYPES_DOC[d.type].prive ? `data-doc-prive="${esc(d.id)}"` : ''}><strong>${esc(t.court)}${d.serie ? ` n° ${esc(d.serie)}` : ''}</strong></a>
              <span>${esc(nomMateriel(d.materiel))}${d.titre ? ` · ${esc(d.titre)}` : ''}</span>
              <span>du ${C.dateFr(d.date)}${d.validite ? ` · <span class="${ec}">valide jusqu'au ${C.dateFr(d.validite)}</span>` : ''}${d.organisme ? ` · ${esc(d.organisme)}` : ''} · ${t.prive ? 'privé' : 'public'}${d.archive ? ' · <strong>archivé</strong>' : ''}</span></div>
              <div class="actions"><button class="btn btn-petit btn-lien" data-suppr-doc="${d.id}">Supprimer</button></div></div>`; }).join('') : '<p class="discret">Aucun document pour l\'instant.</p>'}
        </section></div>
      </div></div>`;
    const f = document.getElementById('f-doc'), el = f.elements;
    const maj = () => {
      const t = C.TYPES_DOC[el.type.value];
      f.querySelector('[data-validite]').hidden = !t.validite; el.validite.required = t.validite;
      document.getElementById('liste-series').innerHTML = series.filter(s => s.startsWith(`${el.materiel.value}|`)).map(s => `<option value="${esc(s.split('|')[1])}">`).join('');
      const m = C.materiel(el.materiel.value); el.serie.required = t.validite && el.type.value === 'etalonnage' && m && m.parc > 1;
    };
    el.type.addEventListener('change', maj); el.materiel.addEventListener('change', maj); maj();
    el.date.addEventListener('change', () => { if (el.date.value) el.validite.value = C.ajouterJours(el.date.value, 365); });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const bouton = f.querySelector('[type=submit]'); bouton.disabled = true;
      try {
        const t = C.TYPES_DOC[el.type.value], fichier = el.fichier.files[0];
        const ref = await deposer(fichier, t.prive ? 'prive' : 'public');
        await api('admin/documents', 'POST', { materiel: el.materiel.value, type: el.type.value, serie: el.serie.value, date: el.date.value, validite: t.validite ? el.validite.value : '', organisme: el.organisme.value, titre: el.titre.value, fichier: ref, nomFichier: fichier.name });
        filtreDocs = el.materiel.value;
        await recharger('#/documents');
        toast('Document enregistré : il remplace le précédent');
      } catch (err) { toast(err.message, true); bouton.disabled = false; }
    });
    document.getElementById('filtre-docs').addEventListener('change', e => { filtreDocs = e.target.value; documentsPage(); });
    document.getElementById('voir-archives').addEventListener('change', e => { voirArchives = e.target.checked; documentsPage(); });
    app.querySelectorAll('[data-suppr-doc]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Supprimer ce document et son fichier ? (Le précédent redevient celui en vigueur.)')) return;
      try { await api(`admin/documents/${b.dataset.supprDoc}`, 'DELETE'); await recharger(); toast('Document supprimé'); } catch (err) { toast(err.message, true); }
    }));
    lierRenouvellement();
  }

  /* ---------- Navigation ---------- */
  function route() {
    const page = location.hash.replace(/^#\/?/, '') || 'jour';
    document.querySelectorAll('[data-onglet]').forEach(a => a.classList.toggle('actif', a.dataset.onglet === page));
    ({ jour, reservations, planning, parc, urgences: urgencesPage, demandes: demandesPage, occasion: occasionAdmin, vitrine: vitrinePage, materiels: materielsPage, documents: documentsPage }[page] || jour)();
    lierRenouvellement();
    const n = donnees.urgences.filter(urgenceOuverte).length, o = document.getElementById('badge-urgences');
    if (o) { o.textContent = n; o.hidden = !n; }
    const nd = donnees.demandes.filter(d => d.statut === 'nouvelle').length, od = document.getElementById('badge-demandes');
    if (od) { od.textContent = nd; od.hidden = !nd; }
    const ne = (donnees.echeances || []).length, oe = document.getElementById('badge-docs');
    if (oe) { oe.textContent = ne; oe.hidden = !ne; }
  }
  window.addEventListener('hashchange', () => { fermerVolet(); route(); });
  async function demarrer() {
    await charger();
    document.getElementById('onglets').hidden = false;
    route();
  }
  demarrer().catch(() => {});
})();
