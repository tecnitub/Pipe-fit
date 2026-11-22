// Paysage CRM : photos jointes au devis, avec la zone devisée délimitée au doigt (zones, tracés, légende).
// Les formes sont gardées en coordonnées de l'image : la photo d'origine reste intacte et l'annotation modifiable.
(function () {
  'use strict';
  const A = window.App;
  const { esc, ico, $ } = A;
  const COULEURS = [['#ff3b30', 'Rouge'], ['#ffd60a', 'Jaune'], ['#34c759', 'Vert'], ['#ffffff', 'Blanc']];

  // Calque SVG des formes, posé sur la photo (même repère que l'image)
  function calque(ph, encours) {
    const ep = Math.max(ph.w, ph.h) / 160;
    const forme = f => {
      const pts = f.points.map(p => p.join(',')).join(' ');
      if (f.type === 'zone') return `<polygon points="${pts}" fill="${f.couleur}" fill-opacity=".28" stroke="${f.couleur}" stroke-width="${ep}" stroke-linejoin="round"/>`;
      return `<polyline points="${pts}" fill="none" stroke="${f.couleur}" stroke-width="${ep}" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    const numeros = (ph.formes || []).filter(f => f.type === 'zone').map((f, i) => {
      const [x, y] = f.points.reduce((s, p) => [s[0] + p[0] / f.points.length, s[1] + p[1] / f.points.length], [0, 0]);
      return `<circle cx="${x}" cy="${y}" r="${ep * 4}" fill="${f.couleur}" stroke="#000" stroke-opacity=".4" stroke-width="${ep / 3}"/><text x="${x}" y="${y}" dy=".35em" text-anchor="middle" font-size="${ep * 5}" font-weight="700" font-family="sans-serif" fill="${f.couleur === '#ffffff' || f.couleur === '#ffd60a' ? '#000' : '#fff'}">${i + 1}</text>`;
    }).join('');
    let cours = '';
    if (encours && encours.points.length) {
      cours = encours.type === 'zone'
        ? `<polyline points="${encours.points.map(p => p.join(',')).join(' ')}" fill="none" stroke="${encours.couleur}" stroke-width="${ep}" stroke-dasharray="${ep * 2} ${ep}"/>${encours.points.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${ep * (i === 0 ? 2.6 : 1.6)}" fill="${encours.couleur}" stroke="#000" stroke-width="${ep / 3}"/>`).join('')}`
        : forme(encours);
    }
    return `<svg class="calque" viewBox="0 0 ${ph.w} ${ph.h}" preserveAspectRatio="none" aria-hidden="true">${(ph.formes || []).map(forme).join('')}${numeros}${cours}</svg>`;
  }
  const vignette = ph => `<span class="photo-cadre"><img src="${ph.src}" alt="${esc(ph.legende || 'Photo de la zone')}">${calque(ph)}</span>`;

  // ---------- Bloc « Photos de la zone » dans l'éditeur de devis ----------
  function blocPhotos(d) {
    const ps = d.photos || [];
    return `<div class="bloc"><div class="bloc-head"><h2>Photos de la zone devisée</h2><span class="sub">${ps.length ? ps.length + ' photo(s) jointe(s) au devis' : ''}</span></div>
      <p class="aide">Prenez la haie, le massif ou le terrain en photo puis entourez au doigt la partie à traiter : les photos sont jointes au devis, en annexe.</p>
      ${ps.length ? `<div class="photos">${ps.map((ph, i) => `<button type="button" class="photo" data-act="photo-editer" data-i="${i}">${vignette(ph)}<span class="photo-leg">${esc(ph.legende || 'Toucher pour délimiter la zone')}</span></button>`).join('')}</div>` : ''}
      <div class="actions-ligne"><label class="btn primary" for="photo-camera">${ico('photo')}Prendre une photo</label><input type="file" id="photo-camera" accept="image/*" capture="environment" hidden>
        <label class="btn" for="photo-galerie">${ico('image')}Depuis la galerie</label><input type="file" id="photo-galerie" accept="image/*" multiple hidden></div></div>`;
  }

  // Réduction de la photo (1600 px, JPEG) pour garder l'appareil léger
  function reduire(fichier) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(fichier), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        ok({ id: A.uid('ph'), src: cv.toDataURL('image/jpeg', 0.72), w: cv.width, h: cv.height, formes: [], legende: '', prise: A.auj() });
      };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('image illisible')); };
      img.src = url;
    });
  }
  document.addEventListener('change', async e => {
    if (!['photo-camera', 'photo-galerie'].includes(e.target.id) || !e.target.files.length) return;
    const d = A.docEdite; if (!d) return;
    d.photos = d.photos || [];
    const avant = d.photos.length;
    for (const f of e.target.files) { try { d.photos.push(await reduire(f)); } catch (x) { A.toast('Une image n\'a pas pu être lue.', 'err'); } }
    e.target.value = '';
    if (d.photos.length === avant) return;
    A.modifie(); A.garderDefilement = true; A.rendre();
    editer(d, avant);
  });

  // ---------- Éditeur : délimiter la zone ----------
  let E = null; // { doc, i, ph (copie), outil, couleur, encours }
  function editer(doc, i) {
    E = { doc, i, ph: JSON.parse(JSON.stringify(doc.photos[i])), outil: 'zone', couleur: '#ff3b30', encours: null };
    A.fenetre('Délimiter la zone devisée', `<div class="outils-photo">
        <div class="chips" role="radiogroup" aria-label="Outil"><button type="button" class="chip" data-act="ph-outil" data-v="zone">Zone (points)</button><button type="button" class="chip" data-act="ph-outil" data-v="trait">Tracé libre</button></div>
        <div class="couleurs" role="radiogroup" aria-label="Couleur">${COULEURS.map(([c, n]) => `<button type="button" class="pastille" style="background:${c}" data-act="ph-couleur" data-v="${c}" aria-label="${n}"></button>`).join('')}</div></div>
      <p class="aide" id="ph-aide"></p>
      <div class="photo-edit" id="ph-zone"><img src="${E.ph.src}" alt="Photo à annoter"><div id="ph-calque"></div></div>
      <div class="actions-ligne"><button type="button" class="btn primary" data-act="ph-fermer-zone" id="ph-fermer">Fermer la zone</button><button type="button" class="btn" data-act="ph-annuler">Annuler le dernier</button><button type="button" class="btn ghost" data-act="ph-effacer">Tout effacer</button></div>
      <div class="field"><label for="ph-leg">Légende (reprise sur le devis)</label><input id="ph-leg" name="legende" value="${esc(E.ph.legende)}" placeholder="Ex. : 1 — haie de thuyas côté rue, 40 ml, hauteur 2,5 m"></div>`,
    { large: true, libelle: 'Enregistrer', pied: `<button type="button" class="lien-danger" data-act="ph-supprimer">Supprimer la photo</button>`, valider: v => {
      if (E.encours && E.encours.type === 'zone' && E.encours.points.length >= 3) E.ph.formes.push(E.encours);
      E.ph.legende = v.legende; E.doc.photos[E.i] = E.ph; A.modifie(); A.garderDefilement = true; A.rendre(); E = null; A.toast('Photo enregistrée');
    } });
    majEditeur();
    const zone = $('#ph-zone');
    const pos = ev => { const r = zone.getBoundingClientRect(); return [Math.round((ev.clientX - r.left) / r.width * E.ph.w), Math.round((ev.clientY - r.top) / r.height * E.ph.h)]; };
    let trace = false;
    zone.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      const p = pos(ev);
      if (E.outil === 'trait') { trace = true; zone.setPointerCapture(ev.pointerId); E.encours = { type: 'trait', couleur: E.couleur, points: [p] }; }
      else {
        if (!E.encours) E.encours = { type: 'zone', couleur: E.couleur, points: [] };
        const p0 = E.encours.points[0], seuil = Math.max(E.ph.w, E.ph.h) / 25;
        if (p0 && E.encours.points.length >= 3 && Math.hypot(p[0] - p0[0], p[1] - p0[1]) < seuil) { fermerZone(); return; }
        E.encours.points.push(p);
      }
      majEditeur();
    });
    zone.addEventListener('pointermove', ev => { if (!trace) return; E.encours.points.push(pos(ev)); majEditeur(); });
    const fin = () => { if (!trace) return; trace = false; if (E.encours.points.length > 1) E.ph.formes.push(E.encours); E.encours = null; majEditeur(); };
    zone.addEventListener('pointerup', fin); zone.addEventListener('pointercancel', fin);
  }
  function fermerZone() {
    if (!E.encours || E.encours.points.length < 3) { A.toast('Placez au moins 3 points autour de la zone.', 'err'); return; }
    E.ph.formes.push(E.encours); E.encours = null; majEditeur();
  }
  function majEditeur() {
    if (!E) return;
    $('#ph-calque').innerHTML = calque(E.ph, E.encours);
    document.querySelectorAll('[data-act=ph-outil]').forEach(b => { b.classList.toggle('on', b.dataset.v === E.outil); b.setAttribute('aria-checked', b.dataset.v === E.outil); });
    document.querySelectorAll('[data-act=ph-couleur]').forEach(b => b.classList.toggle('on', b.dataset.v === E.couleur));
    const n = E.encours?.type === 'zone' ? E.encours.points.length : 0;
    $('#ph-fermer').hidden = E.outil !== 'zone';
    $('#ph-aide').textContent = E.outil === 'zone'
      ? (n ? `${n} point(s). Continuez autour de la zone, puis touchez le premier point ou « Fermer la zone ».` : 'Touchez la photo point par point autour de la zone à traiter.')
      : 'Dessinez au doigt sur la photo (contour, flèche, limite de propriété…).';
  }
  A.actions['photo-editer'] = el => editer(A.docEdite, +el.dataset.i);
  A.actions['ph-outil'] = el => { if (E.encours?.type === 'zone' && E.encours.points.length >= 3) E.ph.formes.push(E.encours); E.encours = null; E.outil = el.dataset.v; majEditeur(); };
  A.actions['ph-couleur'] = el => { E.couleur = el.dataset.v; if (E.encours) E.encours.couleur = E.couleur; majEditeur(); };
  A.actions['ph-fermer-zone'] = () => fermerZone();
  A.actions['ph-annuler'] = () => { if (E.encours && E.encours.points.length) { E.encours.points.pop(); if (!E.encours.points.length) E.encours = null; } else E.ph.formes.pop(); majEditeur(); };
  A.actions['ph-effacer'] = () => { E.ph.formes = []; E.encours = null; majEditeur(); };
  A.actions['ph-supprimer'] = () => { E.doc.photos.splice(E.i, 1); E = null; A.modifie(); A.fermer(); A.garderDefilement = true; A.rendre(); A.toast('Photo retirée du devis'); };

  // ---------- Annexe du devis (A4) ----------
  function annexe(d) {
    const ps = d.photos || []; if (!ps.length) return '';
    return `<article class="paper annexe"><header class="d-head"><div class="d-ent"><strong class="d-nom">${esc(A.S.settings.nom || '')}</strong></div>
      <div class="d-titre"><h2 class="petit-titre">Photos de la zone devisée</h2><div class="d-num">Annexe au devis ${esc(d.numero)}</div></div></header>
      <div class="d-photos">${ps.map((ph, i) => `<figure>${vignette(ph)}<figcaption><strong>Photo ${i + 1}.</strong> ${esc(ph.legende || '')}</figcaption></figure>`).join('')}</div>
      <p class="d-note">Les zones entourées et numérotées délimitent les travaux prévus au devis.</p></article>`;
  }

  A.photos = { blocPhotos, annexe, calque };
})();
