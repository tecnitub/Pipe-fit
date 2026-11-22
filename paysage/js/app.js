// Paysage CRM : socle de l'application (stockage sur l'appareil, navigation, fenêtres, utilitaires d'écran).
(function () {
  'use strict';
  const C = window.Calc;

  // ---------- Stockage : IndexedDB, repli localStorage ----------
  const DB_NAME = 'paysage-crm', CLE = 'etat', LS = 'paysage-crm-etat';
  function idb() {
    return new Promise((ok, ko) => {
      try {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
      } catch (e) { ko(e); }
    });
  }
  async function charger() {
    try {
      const db = await idb();
      const v = await new Promise((ok, ko) => { const q = db.transaction('kv').objectStore('kv').get(CLE); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
      if (v) return v;
    } catch (e) { /* repli */ }
    try { const s = localStorage.getItem(LS); if (s) return JSON.parse(s); } catch (e) { /* rien */ }
    return null;
  }
  let minuterie = null;
  function enregistrer() {
    clearTimeout(minuterie);
    minuterie = setTimeout(async () => {
      const copie = JSON.parse(JSON.stringify(App.S));
      try {
        const db = await idb();
        await new Promise((ok, ko) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(copie, CLE); t.oncomplete = ok; t.onerror = () => ko(t.error); });
        return;
      } catch (e) { /* repli */ }
      try { localStorage.setItem(LS, JSON.stringify(copie)); } catch (e) { toast('Enregistrement impossible sur cet appareil (stockage plein ou bloqué).', 'err'); }
    }, 250);
  }

  // ---------- Utilitaires ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const auj = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const telLien = t => 'tel:' + String(t || '').replace(/[^\d+]/g, '');
  const smsLien = (t, corps) => 'sms:' + String(t || '').replace(/[^\d+]/g, '') + (corps ? '?&body=' + encodeURIComponent(corps) : '');
  const nomContact = c => !c ? 'Client inconnu' : c.type === 'professionnel' && c.societe ? c.societe : [c.civilite, c.prenom, c.nom].filter(Boolean).join(' ') || c.societe || 'Sans nom';
  const contact = id => App.S.contacts.find(c => c.id === id);
  const adresseContact = c => c ? [c.adresse, [c.cp, c.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';

  function toast(msg, type = '') {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + type;
    clearTimeout(t._m); t._m = setTimeout(() => { t.className = 'toast'; }, 3200);
  }

  // ---------- Fenêtre (feuille du bas sur téléphone) ----------
  let surValider = null;
  function fenetre(titre, contenu, { valider, libelle = 'Enregistrer', large = false, pied = '' } = {}) {
    const m = $('#modal');
    m.innerHTML = `<div class="sheet${large ? ' large' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-titre">
      <form id="modal-form" novalidate>
        <header class="sheet-head"><h2 id="modal-titre">${esc(titre)}</h2><button type="button" class="icon-btn" data-act="fermer" aria-label="Fermer">${ico('x')}</button></header>
        <div class="sheet-body">${contenu}</div>
        ${valider || pied ? `<footer class="sheet-foot">${pied}<span class="grow"></span><button type="button" class="btn ghost" data-act="fermer">Annuler</button>${valider ? `<button type="submit" class="btn primary">${esc(libelle)}</button>` : ''}</footer>` : ''}
      </form></div>`;
    m.hidden = false; document.body.classList.add('modal-open');
    surValider = valider || null;
    const f = $('input:not([type=hidden]),select,textarea', m); if (f && matchMedia('(pointer:fine)').matches) f.focus();
    return m;
  }
  function fermer() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.body.classList.remove('modal-open'); surValider = null; }
  function valeurs(form) {
    const o = {};
    $$('[name]', form).forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else if (el.type === 'number' || el.dataset.num !== undefined) o[el.name] = C.num(el.value);
      else o[el.name] = el.value.trim();
    });
    return o;
  }
  // Confirmation dans la page (les dialogues du navigateur ne s'affichent pas partout)
  function demander(message, { oui = 'Confirmer', danger = false } = {}) {
    return new Promise(ok => {
      fenetre('Confirmation', `<p class="lead">${esc(message)}</p>`, { valider: () => { ok(true); return true; }, libelle: oui });
      const b = $('#modal .btn.primary'); if (danger) b.classList.add('danger');
      $$('#modal [data-act=fermer]').forEach(x => x.addEventListener('click', () => ok(false), { once: true }));
    });
  }

  // ---------- Champs de formulaire ----------
  function champ(label, name, val, { type = 'text', opts, cls = '', attrs = '', aide = '', liste } = {}) {
    const id = 'f-' + name;
    let input;
    if (type === 'select') input = `<select id="${id}" name="${name}" ${attrs}>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(val ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
    else if (type === 'textarea') input = `<textarea id="${id}" name="${name}" rows="3" ${attrs}>${esc(val)}</textarea>`;
    else if (type === 'checkbox') return `<label class="check ${cls}"><input type="checkbox" id="${id}" name="${name}"${val ? ' checked' : ''} ${attrs}><span>${label}</span></label>${aide ? `<p class="aide">${aide}</p>` : ''}`;
    else input = `<input id="${id}" name="${name}" type="${type}" value="${esc(val)}" ${type === 'number' ? 'step="any" inputmode="decimal"' : ''} ${liste ? `list="${liste}"` : ''} ${attrs}>`;
    return `<div class="field ${cls}"><label for="${id}">${label}</label>${input}${aide ? `<p class="aide">${aide}</p>` : ''}</div>`;
  }

  // ---------- Pictogrammes ----------
  const ICONES = {
    accueil: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    contacts: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/>',
    devis: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h4"/>',
    factures: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    encaisser: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/><path d="M10 9.5c0-1 .9-1.7 2-1.7s2 .6 2 1.5c0 2-4 1.2-4 3.3 0 .9.9 1.6 2 1.6s2-.6 2-1.6M12 6.8v1M12 14.5v1"/>',
    prix: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    materiel: '<path d="M3 17h13l4-4V9h-5l-2 3H3z"/><circle cx="7" cy="18.5" r="2"/><circle cx="16" cy="18.5" r="2"/><path d="M15 9V5h3"/>',
    cesu: '<path d="M12 21c-5-2.5-8-6.5-8-11V5l8-2 8 2v5c0 4.5-3 8.5-8 11z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    reglages: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    tel: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    sms: '<path d="M4 5h16v11H9l-5 4z"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m3.5 6 8.5 7 8.5-7"/>',
    carte: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    plume: '<path d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M14 7l3 3"/>',
    oeil: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    copie: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V4H4v12h4"/>',
    haut: '<path d="m6 15 6-6 6 6"/>', bas: '<path d="m6 9 6 6 6-6"/>', corbeille: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    plus_menu: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M17 20h4v-3"/>',
    partage: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
    imprimer: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="1.5"/><path d="M7 14h10v7H7z"/>',
    photo: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
    outil: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M4 4l4 4M6 9l3-3"/>',
    feuille: '<path d="M5 19C5 10 10 5 20 4c0 10-5 15-14 15"/><path d="M5 19c3-4 6-7 10-9"/>',
  };
  const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n] || ''}</svg>`;

  // ---------- QR code en SVG ----------
  function qrSVG(texte, taille = 200) {
    try {
      window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
      const q = window.qrcode(0, 'M'); q.addData(texte); q.make();
      const n = q.getModuleCount(), m = 4; let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
      return `<svg class="qr" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" width="${taille}" height="${taille}" role="img" aria-label="QR code" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    } catch (e) { return '<p class="aide">QR code impossible à générer (texte trop long).</p>'; }
  }

  // ---------- Copie, partage, fichiers ----------
  async function copier(texte) {
    try { await navigator.clipboard.writeText(texte); toast('Copié dans le presse-papiers'); }
    catch (e) { fenetre('Copier', `<textarea id="copie-txt" rows="8" readonly>${esc(texte)}</textarea><p class="aide">Sélectionnez le texte puis copiez-le.</p>`); const t = $('#copie-txt'); t.focus(); t.select(); }
  }
  async function partager(titre, texte) {
    if (navigator.share) { try { await navigator.share({ title: titre, text: texte }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copier(texte);
  }
  function telecharger(nom, contenu, type = 'text/plain') {
    // Dans l'aperçu en ligne (cadre), les téléchargements sont bloqués : on propose la copie à la place
    if (window.top !== window) { copier(contenu); return; }
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenu], { type })); a.download = nom;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { copier(contenu); }
  }

  // ---------- Signature au doigt ----------
  function signature(titre, nomSignataire, quandSigne) {
    fenetre(titre, `<p class="aide">Faites signer le client avec le doigt ou la souris dans le cadre.</p>
      <canvas id="sig" class="sig" width="600" height="260" aria-label="Zone de signature"></canvas>
      ${champ('Nom du signataire', 'signataire', nomSignataire)}`,
    { libelle: 'Valider la signature', pied: '<button type="button" class="btn ghost" id="sig-effacer">Effacer</button>', valider: v => {
      const cv = $('#sig'); if (!cv._trace) { toast('Le cadre de signature est vide.', 'err'); return false; }
      quandSigne(cv.toDataURL('image/png'), v.signataire); return true;
    } });
    const cv = $('#sig'), ctx = cv.getContext('2d');
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14301f';
    let dessin = false;
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', e => { dessin = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); });
    cv.addEventListener('pointermove', e => { if (!dessin) return; ctx.lineTo(...pos(e)); ctx.stroke(); cv._trace = true; });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => { dessin = false; }));
    $('#sig-effacer').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); cv._trace = false; };
  }

  // ---------- Navigation par l'ancre (#contacts, #devis-xxxx…) ----------
  const NAV = [
    ['accueil', 'Accueil', 'accueil'], ['contacts', 'Contacts', 'contacts'], ['devis', 'Devis', 'devis'], ['factures', 'Factures', 'factures'],
    ['encaisser', 'Encaisser', 'encaisser'], ['locations', 'Location', 'materiel'], ['prix', 'Bibliothèque', 'prix'], ['cesu', 'Attestations CESU', 'cesu'], ['reglages', 'Réglages', 'reglages'],
  ];
  const ONGLETS = ['accueil', 'contacts', 'devis', 'encaisser', 'factures', 'prix'];

  function aller(h) { if (location.hash === '#' + h) App.rendre(); else location.hash = h; }
  function rendre() {
    const h = (location.hash || '#accueil').slice(1) || 'accueil';
    const [vue, ...reste] = h.split('-');
    const id = reste.join('-');
    const fn = App.vues[vue] || App.vues.accueil;
    const racine = { contact: 'contacts', facture: 'factures', location: 'locations', materiel: 'locations', paiement: 'encaisser' }[vue] || vue;
    $$('[data-nav]').forEach(a => a.classList.toggle('actif', a.dataset.nav === racine));
    const main = $('#main');
    try { main.innerHTML = fn(id) || ''; }
    catch (e) { console.error(e); main.innerHTML = `<section class="page"><h1>Oups</h1><p>Cet écran n'a pas pu s'afficher : ${esc(e.message)}</p><a class="btn" href="#accueil">Retour à l'accueil</a></section>`; }
    const t = $('h1', main); document.title = (t ? t.textContent + ' · ' : '') + 'Paysage CRM';
    if (App.apres) { const a = App.apres; App.apres = null; a(); }
    if (!App.garderDefilement) window.scrollTo(0, 0);
    App.garderDefilement = false;
  }

  function menuNavigation() {
    $('#nav-liens').innerHTML = NAV.map(([h, l, i]) => `<a href="#${h}" data-nav="${h}">${ico(i)}<span>${l}</span></a>`).join('');
    $('#tabbar').innerHTML = ONGLETS.map(h => { const [, l, i] = NAV.find(n => n[0] === h); return `<a href="#${h}" data-nav="${h}" class="${h === 'encaisser' ? 'tab-encaisser' : ''}">${ico(i)}<span>${h === 'prix' ? 'Biblio' : l}</span></a>`; }).join('')
      + `<button type="button" data-act="menu-plus" aria-label="Plus">${ico('plus_menu')}<span>Plus</span></button>`;
  }

  // ---------- Événements délégués ----------
  function brancher() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'fermer') { e.preventDefault(); fermer(); return; }
      if (act === 'menu-plus') { menuPlus(); return; }
      const fn = App.actions[act];
      if (fn) { e.preventDefault(); fn(el, e); }
    });
    document.addEventListener('submit', async e => {
      if (e.target.id !== 'modal-form') return;
      e.preventDefault();
      if (!surValider) { fermer(); return; }
      const r = await surValider(valeurs(e.target), e.target);
      if (r !== false) fermer();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) fermer(); });
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') fermer(); });
    window.addEventListener('hashchange', () => App.rendre());
  }
  function menuPlus() {
    fenetre('Menu', `<nav class="menu-plus">${NAV.map(([h, l, i]) => `<a href="#${h}" data-act="fermer-aller" data-h="${h}">${ico(i)}<span>${l}</span></a>`).join('')}</nav>`);
  }

  const App = {
    S: null, vues: {}, actions: {}, apres: null, garderDefilement: false,
    esc, uid, auj, $, $$, ico, toast, fenetre, fermer, demander, champ, valeurs, qrSVG, copier, partager, telecharger, signature,
    aller, rendre, enregistrer, telLien, smsLien, nomContact, contact, adresseContact,
    modifie() { enregistrer(); },
  };
  App.actions['fermer-aller'] = el => { fermer(); aller(el.dataset.h); };
  window.App = App;

  // ---------- Démarrage ----------
  App.demarrer = async function () {
    menuNavigation(); brancher();
    let s = await charger();
    if (!s) { s = window.Demo.donnees(); App.premierLancement = true; }
    // Compléter les réglages ajoutés par les versions suivantes
    s.settings = Object.assign(window.Demo.reglagesDefaut(), s.settings || {});
    ['contacts', 'prix', 'materiel', 'mainOeuvre', 'devis', 'factures', 'paiements', 'locations'].forEach(k => { s[k] = s[k] || []; });
    s.compteurs = s.compteurs || {};
    if (!s.mainOeuvre.length && !s.mainOeuvreInit) s.mainOeuvre = window.Demo.mainOeuvre();
    s.mainOeuvreInit = true;
    App.S = s; enregistrer();
    App.rendre();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.PAYSAGE_FICHIER_UNIQUE) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  };
})();
