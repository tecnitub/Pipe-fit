// Tecniloc (location de matériel TECNITUB) : site public (accueil, catalogue, fiche avec calendrier des disponibilités, réservation, suivi).
// Navigation par l'adresse (#/...). Les prix affichés sont calculés avec catalogue.js ; le serveur les recalcule à l'envoi.
(function () {
  'use strict';
  const C = window.Catalogue, P = window.Pictos;
  const app = document.getElementById('app');
  const CLE_PANIER = 'tecnitub-location-panier', CLE_CLIENT = 'tecnitub-location-client', CLE_DERNIERE = 'tecnitub-location-derniere';

  /* ---------- Outils ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euros = C.euros;
  const demain = () => C.ajouterJours(C.aujourdhui(), 1);
  const plage = (debut, fin) => `du ${C.dateCourte(debut)} au ${C.dateCourte(fin)}`;
  const nbJours = (debut, fin) => { const j = C.ecart(debut, fin) + 1; return `${j} jour${j > 1 ? 's' : ''}`; };
  const stocker = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* navigation privée */ } };
  const relire = (k, defaut) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : defaut; } catch (e) { return defaut; } };
  let toastMinuteur;
  function toast(msg, err) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = `toast visible${err ? ' erreur' : ''}`;
    clearTimeout(toastMinuteur); toastMinuteur = setTimeout(() => { t.className = 'toast'; }, 3800);
  }
  async function api(chemin, corps) {
    const r = await fetch(`api/${chemin}`, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Service indisponible, réessayez ou appelez l\'agence');
    return j;
  }
  // Disponibilités jour par jour, gardées une minute
  const cacheDispo = new Map();
  async function dispo(id, debut, fin) {
    const k = `${id}|${debut}|${fin}`, c = cacheDispo.get(k);
    if (c && Date.now() - c.t < 60000) return c.v;
    const v = (await api(`disponibilites?materiel=${encodeURIComponent(id)}&debut=${debut}&fin=${fin}`)).jours;
    cacheDispo.set(k, { t: Date.now(), v });
    return v;
  }
  const libresSur = jours => Math.min(...Object.values(jours));
  function pastille(libres, parc) {
    if (libres <= 0) return '<span class="pastille complet">Indisponible</span>';
    if (libres < parc) return `<span class="pastille partiel">${libres === 1 ? 'Dernière unité' : `${libres} disponibles`}</span>`;
    return '<span class="pastille libre">Disponible</span>';
  }

  /* ---------- Panier ---------- */
  let panier = relire(CLE_PANIER, []).filter(l => C.materiel(l.materiel));
  function majPanier() {
    stocker(CLE_PANIER, panier);
    const b = document.getElementById('badge-panier');
    const n = panier.reduce((s, l) => s + l.qte, 0);
    b.textContent = n; b.classList.toggle('vide', !n);
  }
  function ajouter(l) {
    const meme = panier.find(x => x.materiel === l.materiel && x.debut === l.debut && x.fin === l.fin);
    if (meme) meme.qte = Math.min(C.materiel(l.materiel).parc, meme.qte + l.qte); else panier.push(l);
    majPanier();
  }

  /* ---------- Navigation ---------- */
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [chemin, qs] = h.split('?');
    const params = new URLSearchParams(qs || '');
    const [page, arg] = chemin.split('/');
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('actif', a.dataset.nav === page || (page === 'materiel' && a.dataset.nav === 'catalogue')));
    document.getElementById('nav').classList.remove('ouvert');
    const vues = { '': accueil, catalogue, materiel: fiche, 'fiche-produit': ficheProduit, panier: reserver, confirmation, suivi, comment, conditions };
    (vues[page] || accueil)(arg ? decodeURIComponent(arg) : '', params);
    window.scrollTo(0, 0);
    app.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-action="menu"]');
    if (m) { const n = document.getElementById('nav'); n.classList.toggle('ouvert'); m.setAttribute('aria-expanded', n.classList.contains('ouvert')); }
  });

  // Dates choisies dans la recherche : reprises sur les fiches
  let datesChoisies = relire('tecnitub-location-dates', null);
  if (datesChoisies && datesChoisies.debut < demain()) datesChoisies = null;
  function retenirDates(debut, fin) { datesChoisies = debut && fin ? { debut, fin } : null; stocker('tecnitub-location-dates', datesChoisies); }

  function champsDates(prefixe, debut, fin) {
    return `<div class="dates">
      <label>Retrait<input type="date" id="${prefixe}-debut" min="${demain()}" value="${esc(debut || '')}"></label>
      <label>Retour<input type="date" id="${prefixe}-fin" min="${demain()}" value="${esc(fin || '')}"></label></div>`;
  }
  function lireDates(prefixe) {
    const debut = document.getElementById(`${prefixe}-debut`).value, fin = document.getElementById(`${prefixe}-fin`).value;
    if (!debut && !fin) return {};
    try { C.controlerPeriode(debut, fin); } catch (e) { toast(e.message, true); return null; }
    return { debut, fin };
  }

  /* ---------- Visuels : photo du fabricant si disponible, sinon pictogramme ---------- */
  const imgPhoto = m => `<img src="${esc(m.photo)}" alt="${esc(m.nom)}">`;
  const visuel = m => m.photo ? `<span class="picto a-photo">${imgPhoto(m)}</span>` : `<span class="picto">${P.html(m.picto || m.id, m.nom)}</span>`;
  const galerie = m => m.galerie && m.galerie.length ? `<section class="galerie-bloc"><h2>Photos du fabricant</h2>
      <div class="galerie">${m.galerie.map(g => `<figure><a href="${esc(g.src)}" target="_blank" rel="noopener"><img src="${esc(g.src)}" alt="${esc(g.legende)}"></a><figcaption>${esc(g.legende)}</figcaption></figure>`).join('')}</div>
      <p class="credit-photo">Photos : ${esc(m.marque)}, extraites de la documentation du fabricant.</p></section>` : '';
  const creditPhoto = m => m.photo ? `<p class="credit-photo">Photo : ${esc(m.marque)}${m.photoNote ? ` (${esc(m.photoNote)})` : ''}, extraite de la fiche technique du fabricant.</p>` : '';

  /* ---------- Accueil ---------- */
  function carteMateriel(m, d) {
    const prix = d ? C.prixUnitaire(m, d.debut, d.fin) : null;
    return `<a class="carte" href="#/materiel/${m.id}">
      ${visuel(m)}
      <span class="carte-corps">
        <h3>${esc(m.nom)}</h3>
        <p>${esc(m.resume)}</p>
        <span class="carte-prix">${prix
          ? `<span><strong class="num">${euros(prix.montant)}</strong> HT <span class="discret">· ${nbJours(d.debut, d.fin)}</span></span><span data-dispo="${m.id}"><span class="pastille">…</span></span>`
          : `<span>dès <strong class="num">${euros(m.jour)}</strong> HT / jour</span><span class="discret">${euros(m.semaine)} la semaine</span>`}</span>
      </span></a>`;
  }
  function accueil() {
    document.title = 'Tecniloc — Matériel pour la tuyauterie et le génie climatique';
    const vedettes = ['sertisseuse', 'cento', 'frigo', 'chaufferie-150'].map(C.materiel);
    app.innerHTML = `
      <section class="hero"><div class="hero-int">
        <div>
          <h1>Louez le bon matériel, pour la bonne durée.</h1>
          <p>Sertissage, coupe, soudage, essais, mesure, levage et chaufferies mobiles : le parc de l'atelier TECNITUB, entretenu et contrôlé après chaque location. Voyez les disponibilités en direct et réservez en quelques minutes.</p>
          <ul class="hero-points"><li>Tarifs jour, week-end et semaine</li><li>Retrait à Davézieux ou livraison sur chantier</li><li>Confirmation par l'agence sous 2 h ouvrées</li></ul>
        </div>
        <form class="recherche" id="recherche">
          <h2>De quoi avez-vous besoin ?</h2>
          <label>Matériel<select id="r-cat"><option value="">Tout le matériel</option>${C.CATEGORIES.map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join('')}</select></label>
          ${champsDates('r', datesChoisies && datesChoisies.debut, datesChoisies && datesChoisies.fin)}
          <button class="btn btn-primaire btn-large" type="submit">Voir les disponibilités</button>
          <span class="discret">Dates facultatives : vous pourrez les choisir sur chaque fiche.</span>
        </form>
      </div></section>
      <section class="section"><h2>Notre parc</h2><div class="cats">${C.CATEGORIES.map(c => {
        const n = C.MATERIELS.filter(m => m.cat === c.id).length;
        return `<a class="cat" href="#/catalogue?cat=${c.id}"><span class="picto">${P.categorie(c.id)}</span><span><strong>${esc(c.nom)}</strong><span>${esc(c.desc)} ${n} modèle${n > 1 ? 's' : ''}.</span></span></a>`;
      }).join('')}</div></section>
      <section class="section"><h2>Les plus demandés</h2><div class="cartes">${vedettes.map(m => carteMateriel(m)).join('')}</div></section>
      <section class="section"><h2>Comment ça marche</h2><div class="etapes">
        <div class="etape"><h3>Choisissez</h3><p>Le matériel et vos dates : le calendrier montre ce qui est libre, jour par jour.</p></div>
        <div class="etape"><h3>Réservez</h3><p>Retrait à l'agence ou livraison sur chantier, avec ou sans garantie casse-vol. Aucun paiement en ligne.</p></div>
        <div class="etape"><h3>Récupérez</h3><p>Matériel vérifié, chargé et expliqué. Caution par empreinte bancaire ou chèque, non encaissée.</p></div>
        <div class="etape"><h3>Rendez</h3><p>Contrôle au retour avec vous, facture le jour même. Besoin de plus de temps ? Appelez, on prolonge.</p></div>
      </div></section>`;
    document.getElementById('recherche').addEventListener('submit', e => {
      e.preventDefault();
      const d = lireDates('r'); if (d === null) return;
      if ((d.debut || d.fin) && !(d.debut && d.fin)) return toast('Indiquez les deux dates, ou aucune', true);
      retenirDates(d.debut, d.fin);
      const qs = new URLSearchParams(); const cat = document.getElementById('r-cat').value;
      if (cat) qs.set('cat', cat);
      location.hash = `#/catalogue${qs.toString() ? `?${qs}` : ''}`;
    });
  }

  /* ---------- Catalogue ---------- */
  function catalogue(_, params) {
    const cat = C.categorie(params.get('cat') || '') ? params.get('cat') : '';
    const d = datesChoisies;
    const liste = C.MATERIELS.filter(m => !cat || m.cat === cat);
    document.title = `${cat ? C.categorie(cat).nom : 'Tout le matériel'} — Tecniloc`;
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="#/">Accueil</a> › Matériel</div>
      <h1>${esc(cat ? C.categorie(cat).nom : 'Tout le matériel en location')}</h1>
      <div class="catalogue">
        <aside class="filtres">
          <nav class="filtres-cats" aria-label="Catégories">
            <a href="#/catalogue" class="${cat ? '' : 'actif'}">Tout <small>${C.MATERIELS.length}</small></a>
            ${C.CATEGORIES.map(c => `<a href="#/catalogue?cat=${c.id}" class="${c.id === cat ? 'actif' : ''}">${esc(c.nom)} <small>${C.MATERIELS.filter(m => m.cat === c.id).length}</small></a>`).join('')}
          </nav>
          <form class="bloc-dates" id="f-dates">
            <h3>Vos dates</h3>
            ${champsDates('c', d && d.debut, d && d.fin)}
            <button class="btn btn-secondaire btn-petit" type="submit">${d ? 'Changer les dates' : 'Voir les prix et disponibilités'}</button>
            ${d ? '<button class="btn-lien" type="button" id="sans-dates">Effacer les dates</button>' : ''}
          </form>
        </aside>
        <div>
          ${d ? `<p class="discret">Prix et disponibilités ${plage(d.debut, d.fin)} (${nbJours(d.debut, d.fin)}${C.estWeekend(d.debut, d.fin) ? ', forfait week-end' : ''}).</p>` : ''}
          <div class="cartes">${liste.map(m => carteMateriel(m, d)).join('')}</div>
        </div>
      </div></div>`;
    document.getElementById('f-dates').addEventListener('submit', e => {
      e.preventDefault();
      const x = lireDates('c'); if (x === null) return;
      if (!x.debut) return toast('Indiquez les dates de retrait et de retour', true);
      retenirDates(x.debut, x.fin); route();
    });
    const eff = document.getElementById('sans-dates');
    if (eff) eff.addEventListener('click', () => { retenirDates(); route(); });
    if (d) liste.forEach(m => dispo(m.id, d.debut, d.fin).then(j => {
      const el = app.querySelector(`[data-dispo="${m.id}"]`);
      if (el) el.innerHTML = pastille(libresSur(j), m.parc);
    }).catch(() => {}));
  }

  /* ---------- Fiche matériel avec calendrier ---------- */
  function fiche(id) {
    const m = C.materiel(id);
    if (!m) { app.innerHTML = '<div class="conteneur vide-etat"><h1>Matériel introuvable</h1><a class="btn btn-secondaire" href="#/catalogue">Voir tout le matériel</a></div>'; return; }
    document.title = `${m.nom} — Tecniloc`;
    const cat = C.categorie(m.cat);
    const etat = { debut: datesChoisies ? datesChoisies.debut : '', fin: datesChoisies ? datesChoisies.fin : '', qte: 1, mois: null, jours: {} };
    const base = (etat.debut || demain()).slice(0, 7) + '-01';
    etat.mois = base;

    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="#/">Accueil</a> › <a href="#/catalogue?cat=${cat.id}">${esc(cat.nom)}</a> › ${esc(m.nom)}</div>
      <div class="fiche">
        <div>
          <div class="fiche-visuel">${visuel(m)}${creditPhoto(m)}</div>
          <h1>${esc(m.nom)}</h1>
          <p>${esc(m.resume)}</p>
          <p class="liens-fiche"><a class="btn btn-secondaire btn-petit" href="#/fiche-produit/${m.id}">📄 Fiche produit à imprimer</a>${m.fiche ? ` <a class="btn btn-lien" href="${esc(m.fiche)}" target="_blank" rel="noopener">Fiche technique du fabricant (PDF)</a>` : ''}</p>
          <div class="tarifs">
            <div class="tarif"><small>Jour</small><strong class="num">${euros(m.jour)}</strong><small>HT</small></div>
            <div class="tarif"><small>Week-end</small><strong class="num">${euros(m.weekend)}</strong><small>ven. soir → lun. matin</small></div>
            <div class="tarif"><small>Semaine</small><strong class="num">${euros(m.semaine)}</strong><small>7 jours</small></div>
          </div>
          <a class="btn btn-primaire btn-large vers-resa" href="#resa" data-vers-resa>Voir les disponibilités et réserver</a>
          <p class="discret">Dès 4 semaines : −${C.REMISE_LONGUE.taux * 100} %. Caution : ${euros(m.caution)} par unité (non encaissée). ${m.parc} unité${m.parc > 1 ? 's' : ''} dans notre parc.</p>
          ${m.caces ? `<div class="alerte">${esc(m.caces)}</div>` : ''}
          ${m.note ? `<div class="alerte info">${esc(m.note)}</div>` : ''}
          ${m.formation ? `<div class="alerte info">${esc(m.formation)}</div>` : ''}
          ${detailsTechniques(m)}
          ${galerie(m)}
          ${m.porteEngin ? `<p class="discret">Livraison par camion porte-engin : supplément de ${euros(C.PORTE_ENGIN)} HT.</p>` : ''}
        </div>
        <aside class="resa" id="resa" aria-label="Réserver">
          <h2>Choisir les dates</h2>
          <div class="cal-entete"><button type="button" data-cal="-1" aria-label="Mois précédent">‹</button><span class="cal-mois" id="cal-mois"></span><button type="button" data-cal="1" aria-label="Mois suivant">›</button></div>
          <div class="cal" id="cal" aria-live="polite"></div>
          <div class="legende"><span class="l-libre">Libre</span><span class="l-partiel">Peu d'unités</span><span class="l-complet">Complet</span></div>
          ${champsDates('f', etat.debut, etat.fin)}
          <div><label id="l-qte">Quantité</label><div class="qte" role="group" aria-labelledby="l-qte"><button type="button" data-qte="-1" aria-label="Moins">−</button><output id="qte">1</output><button type="button" data-qte="1" aria-label="Plus">+</button><span class="discret" id="qte-max"></span></div></div>
          <div class="calcul" id="calcul"></div>
          <button class="btn btn-primaire btn-large" id="ajouter" type="button">Ajouter à ma réservation</button>
        </aside>
      </div></div>`;

    const $ = s => document.getElementById(s);
    async function chargerMois() {
      const debut = etat.mois, fin = C.ajouterJours(C.ajouterJours(debut, 32).slice(0, 7) + '-01', -1);
      try { Object.assign(etat.jours, await dispo(m.id, debut, fin)); } catch (e) { toast(e.message, true); }
      dessinerCal();
    }
    function dessinerCal() {
      const d0 = C.enDate(etat.mois), an = d0.getUTCFullYear(), mo = d0.getUTCMonth();
      $('cal-mois').textContent = `${d0.toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })} ${an}`;
      app.querySelector('[data-cal="-1"]').disabled = etat.mois <= demain().slice(0, 7) + '-01';
      const decal = (C.jourSemaine(etat.mois) + 6) % 7;
      const nb = new Date(Date.UTC(an, mo + 1, 0)).getUTCDate();
      const choixDebut = !etat.debut || etat.fin;
      let h = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(j => `<span class="js">${j}</span>`).join('') + '<span></span>'.repeat(decal);
      for (let i = 1; i <= nb; i++) {
        const s = `${etat.mois.slice(0, 8)}${String(i).padStart(2, '0')}`;
        const libres = etat.jours[s];
        let cls = 'libre';
        if (s < demain()) cls = 'passe';
        else if (choixDebut && C.jourSemaine(s) === 0) cls = 'ferme';
        else if (libres != null && libres < etat.qte) cls = 'complet';
        else if (libres != null && libres < m.parc) cls = 'partiel';
        if (etat.debut && (s === etat.debut || s === etat.fin)) cls += ' borne';
        else if (etat.debut && etat.fin && s > etat.debut && s < etat.fin) cls += ' dans';
        const titre = cls.startsWith('passe') ? '' : cls.startsWith('ferme') ? 'Agence fermée le dimanche (retrait impossible)' : libres != null ? `${libres} unité${libres > 1 ? 's' : ''} libre${libres > 1 ? 's' : ''}` : '';
        h += `<button type="button" class="${cls}" data-jour="${s}" ${/passe|complet|ferme/.test(cls) ? 'aria-disabled="true"' : ''} title="${titre}" aria-label="${C.dateCourte(s)}${titre ? ` : ${titre}` : ''}">${i}</button>`;
      }
      $('cal').innerHTML = h;
    }
    function libresPeriode() {
      if (!etat.debut || !etat.fin) return null;
      const vals = [];
      for (let s = etat.debut; s <= etat.fin; s = C.ajouterJours(s, 1)) { if (etat.jours[s] == null) return null; vals.push(etat.jours[s]); }
      return Math.min(...vals);
    }
    function calcul() {
      $('qte').textContent = etat.qte;
      $('f-debut').value = etat.debut; $('f-fin').value = etat.fin;
      const btn = $('ajouter'); btn.disabled = true;
      if (!etat.debut) { $('calcul').innerHTML = '<span>Touchez le jour de retrait dans le calendrier.</span>'; return; }
      if (!etat.fin) { $('calcul').innerHTML = `<span>Retrait le <strong>${C.dateCourte(etat.debut)}</strong>. Touchez maintenant le jour de retour.</span>`; return; }
      try { C.controlerPeriode(etat.debut, etat.fin); } catch (e) { $('calcul').innerHTML = `<span class="erreur">${esc(e.message)}</span>`; return; }
      const p = C.prixUnitaire(m, etat.debut, etat.fin), libres = libresPeriode();
      $('qte-max').textContent = libres != null ? `${libres} libre${libres > 1 ? 's' : ''} sur la période` : '';
      const ok = libres == null || libres >= etat.qte;
      $('calcul').innerHTML = `
        <div class="ligne"><span>${plage(etat.debut, etat.fin)}</span><span>${nbJours(etat.debut, etat.fin)}</span></div>
        <div class="ligne"><span>${esc(p.formule)}${etat.qte > 1 ? ` × ${etat.qte}` : ''}</span><span class="num">${euros(p.montant * etat.qte)}</span></div>
        <div class="ligne discret"><span>Caution (non encaissée)</span><span class="num">${euros(m.caution * etat.qte)}</span></div>
        <div class="ligne total"><span>Location HT</span><span class="num">${euros(p.montant * etat.qte)}</span></div>
        ${ok ? '' : `<span class="erreur">${libres ? `Seulement ${libres} unité${libres > 1 ? 's' : ''} libre${libres > 1 ? 's' : ''} sur toute la période.` : 'Plus d\'unité libre sur toute la période : changez les dates.'}</span>`}`;
      btn.disabled = !ok;
    }
    async function periodeChangee() {
      // Période sur plusieurs mois : disponibilités chargées jusqu'au retour
      if (etat.debut && etat.fin && etat.fin > etat.debut) {
        try { Object.assign(etat.jours, await dispo(m.id, etat.debut, etat.fin)); } catch (e) { /* affiché par le calendrier */ }
      }
      dessinerCal(); calcul();
    }
    $('cal').addEventListener('click', e => {
      const b = e.target.closest('[data-jour]'); if (!b || b.getAttribute('aria-disabled')) return;
      const s = b.dataset.jour;
      if (!etat.debut || etat.fin || s < etat.debut) { etat.debut = s; etat.fin = ''; }
      else etat.fin = s;
      retenirDates(etat.debut, etat.fin);
      periodeChangee();
    });
    app.querySelectorAll('[data-cal]').forEach(b => b.addEventListener('click', () => {
      etat.mois = C.ajouterJours(etat.mois, +b.dataset.cal > 0 ? 32 : -1).slice(0, 7) + '-01';
      chargerMois();
    }));
    app.querySelectorAll('[data-qte]').forEach(b => b.addEventListener('click', () => {
      etat.qte = Math.max(1, Math.min(m.parc, etat.qte + +b.dataset.qte)); dessinerCal(); calcul();
    }));
    ['f-debut', 'f-fin'].forEach(idc => $(idc).addEventListener('change', () => {
      etat.debut = $('f-debut').value; etat.fin = $('f-fin').value;
      if (etat.fin && etat.debut && etat.fin < etat.debut) etat.fin = '';
      if (etat.debut) etat.mois = etat.debut.slice(0, 7) + '-01';
      retenirDates(etat.debut, etat.fin);
      chargerMois().then(periodeChangee);
    }));
    $('ajouter').addEventListener('click', () => {
      ajouter({ materiel: m.id, qte: etat.qte, debut: etat.debut, fin: etat.fin });
      toast(`${m.nom} ajouté à votre réservation`);
      $('ajouter').outerHTML = `<div class="grille-champs"><a class="btn btn-primaire" href="#/panier">Finaliser la réservation</a><a class="btn btn-secondaire" href="#/catalogue">Ajouter du matériel</a></div>`;
    });
    app.querySelector('[data-vers-resa]').addEventListener('click', e => { e.preventDefault(); $('resa').scrollIntoView({ behavior: 'smooth' }); });
    chargerMois().then(periodeChangee);
  }


  /* ---------- Fiche technique : plage, caractéristiques, contenu, consommables ---------- */
  const poidsTexte = p => (p >= 1000 ? `${(p / 1000).toLocaleString('fr-FR')} t` : `${p.toLocaleString('fr-FR')} kg`);
  function tableConso(m) {
    if (!m.conso.length) return '<p class="discret">Aucun consommable : le matériel est rendu tel qu\'il a été remis.</p>';
    const fab = m.conso.some(c => c.fab), indic = m.conso.some(c => !c.fab);
    return `<div class="defile-x"><table class="tableau conso"><thead><tr><th>Désignation</th><th class="d">Prix HT</th></tr></thead><tbody>
      ${m.conso.map(c => `<tr><td>${esc(c.nom)}${c.ref ? `<br><span class="discret">Réf. ${esc(c.ref)}</span>` : ''}</td><td class="d prix">${c.prix ? `${euros(c.prix)} / ${esc(c.unite)}` : esc(c.unite)}${c.fab ? ' <sup>¹</sup>' : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="discret">${fab ? '¹ Prix public HT conseillé par le fabricant. ' : ''}${indic ? 'Autres prix : indicatifs, confirmés à la réservation. ' : ''}Consommables vendus à l'usage, accessoires optionnels loués à la journée.${m.usure ? ` ${esc(m.usure)}` : ''}</p>`;
  }
  function detailsTechniques(m) {
    const parent = m.accessoireDe && C.materiel(m.accessoireDe);
    const lies = C.MATERIELS.filter(x => x.accessoireDe === m.id);
    return `
      ${m.modeleAConfirmer ? `<div class="alerte info">Caractéristiques types de la catégorie (${esc(m.marque)}) : la marque et le modèle exacts vous sont indiqués à la réservation.</div>` : ''}
      ${parent ? `<p class="discret">S'utilise avec : <a href="#/materiel/${parent.id}">${esc(parent.nom)}</a>.</p>` : ''}
      <h2>Plage d'utilisation</h2>
      <ul class="liste-caracs">${m.plage.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <h2>Caractéristiques</h2>
      <ul class="liste-caracs">${m.caracs.filter(c => !c.startsWith('Caractéristiques types')).map(c => `<li>${esc(c)}</li>`).join('')}<li>Poids : ${poidsTexte(m.poids)}</li>${m.ref ? `<li>Référence fabricant : ${esc(m.ref)}</li>` : ''}</ul>
      <h2>Fourni avec</h2>
      <ul class="liste-caracs">${m.inclus.length ? m.inclus.map(c => `<li>${esc(c)}</li>`).join('') : '<li>Matériel seul</li>'}</ul>
      ${lies.length ? `<h2>Accessoires à louer avec</h2><ul class="liste-caracs">${lies.map(x => `<li><a href="#/materiel/${x.id}">${esc(x.nom)}</a> — ${euros(x.jour)} HT / jour</li>`).join('')}</ul>` : ''}
      <h2>Consommables et options</h2>
      ${tableConso(m)}`;
  }
  function ficheProduit(id) {
    const m = C.materiel(id);
    if (!m) { location.hash = '#/catalogue'; return; }
    document.title = `Fiche produit — ${m.nom} — Tecniloc`;
    app.innerHTML = `<div class="conteneur fiche-produit">
      <div class="barre-fiche no-print"><a class="btn btn-lien" href="#/materiel/${m.id}">‹ Retour au matériel</a><button class="btn btn-primaire btn-petit" type="button" id="imprimer">Imprimer / enregistrer en PDF</button></div>
      <article class="feuille">
        <header class="feuille-tete"><img src="logo/logo-tecniloc.svg" alt="Tecniloc" class="feuille-logo"><div class="discret">Fiche produit location<br>Édition du ${new Date().toLocaleDateString('fr-FR')}</div></header>
        <div class="feuille-titre">
          <div>${visuel(m)}${creditPhoto(m)}</div>
          <div><div class="discret">${esc(C.categorie(m.cat).nom)} · ${esc(m.marque)}${m.ref ? ` · réf. ${esc(m.ref)}` : ''}</div><h1>${esc(m.nom)}</h1><p>${esc(m.resume)}</p></div>
        </div>
        <h2>Tarifs de location HT</h2>
        <table class="tableau tarifs-fiche"><tbody>
          <tr><td>Jour</td><td class="d num">${euros(m.jour)}</td></tr>
          <tr><td>Week-end (ven. soir → lun. matin)</td><td class="d num">${euros(m.weekend)}</td></tr>
          <tr><td>Semaine (7 jours)</td><td class="d num">${euros(m.semaine)}</td></tr>
          <tr><td>Dès 4 semaines</td><td class="d num">−${C.REMISE_LONGUE.taux * 100} %</td></tr>
          <tr><td>Caution (non encaissée)</td><td class="d num">${euros(m.caution)}</td></tr>
          <tr><td>Garantie casse-vol (facultative)</td><td class="d">${C.ASSURANCE * 100} % du montant de la location</td></tr>
        </tbody></table>
        ${m.caces ? `<div class="alerte">${esc(m.caces)}</div>` : ''}${m.note ? `<div class="alerte info">${esc(m.note)}</div>` : ''}${m.formation ? `<div class="alerte info">${esc(m.formation)}</div>` : ''}
        ${detailsTechniques(m)}
        ${galerie(m)}
        <footer class="feuille-pied">${m.fiche ? `Fiche technique du fabricant : <a href="${esc(m.fiche)}" target="_blank" rel="noopener">${esc(m.fiche.replace(/^https?:\/\//, '').slice(0, 70))}…</a><br>` : ''}
          Tecniloc · un service de TECNITUB SARL · 251 rue du Ruisseau d'Aumas, 07430 Davézieux · 04 75 32 42 31 · Prix hors taxes, susceptibles d'évoluer.</footer>
      </article>
      <p class="no-print"><a class="btn btn-primaire" href="#/materiel/${m.id}">Réserver ce matériel</a></p>
    </div>`;
    document.getElementById('imprimer').addEventListener('click', () => window.print());
  }

  /* ---------- Réservation ---------- */
  function reserver() {
    document.title = 'Ma réservation — Tecniloc';
    if (!panier.length) {
      app.innerHTML = `<div class="conteneur vide-etat"><h1>Votre réservation est vide</h1><p>Choisissez du matériel et vos dates sur sa fiche.</p><a class="btn btn-primaire" href="#/catalogue">Voir le matériel</a></div>`;
      return;
    }
    const cl = relire(CLE_CLIENT, {});
    const v = k => esc(cl[k] || '');
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="#/">Accueil</a> › Réservation</div>
      <h1>Ma réservation</h1>
      <form class="reserver" id="f-resa" novalidate>
        <div>
          <div class="lignes" id="lignes"></div>
          <a class="btn-lien" href="#/catalogue">+ Ajouter du matériel</a>

          <div class="encart"><h2>Retrait ou livraison</h2>
            <div class="choix">${C.LIVRAISONS.map((z, i) => `<label><span class="gauche"><input type="radio" name="zone" value="${z.id}" ${(cl.zone || 'agence') === z.id ? 'checked' : ''}>${esc(z.nom)}</span><span class="num">${z.prix ? `${euros(z.prix)} HT` : 'Gratuit'}</span></label>`).join('')}</div>
            <div class="grille-champs" id="adresse-chantier">
              <label class="large">Adresse du chantier<input name="adresse" autocomplete="street-address" value="${v('chAdresse')}"></label>
              <label>Code postal<input name="cp" inputmode="numeric" maxlength="5" value="${v('chCp')}"></label>
              <label>Ville<input name="ville" value="${v('chVille')}"></label>
              <label>Contact sur place<input name="contact" value="${v('chContact')}"></label>
              <label>Créneau souhaité<input name="creneau" placeholder="ex. avant 8 h" value="${v('chCreneau')}"></label>
            </div>
            <p class="discret" id="info-agence">Retrait à l'agence à partir de 7 h 30 le jour du retrait, retour avant 17 h 30 le jour du retour (lundi avant 9 h pour un week-end).</p>
          </div>

          <div class="encart"><h2>Assurance du matériel</h2>
            <label class="case"><input type="checkbox" name="assurance" ${cl.assurance === false ? '' : 'checked'}><span><strong>Garantie casse-vol</strong> (${C.ASSURANCE * 100} % du montant de la location) : franchise de 10 % de la valeur à neuf au lieu de la valeur totale.</span></label>
            <label class="case" id="case-attestation"><input type="checkbox" name="attestation"><span>J'apporterai au retrait une attestation de mon assurance couvrant le matériel loué.</span></label>
          </div>

          <div class="encart"><h2>Vos coordonnées</h2>
            <div class="grille-champs">
              <label>Entreprise <span class="discret">(facultatif)</span><input name="societe" autocomplete="organization" value="${v('societe')}"></label>
              <label>SIRET <span class="discret">(facultatif)</span><input name="siret" inputmode="numeric" value="${v('siret')}"></label>
              <label>Nom et prénom<input name="nom" autocomplete="name" required value="${v('nom')}"></label>
              <label>Téléphone<input name="tel" type="tel" autocomplete="tel" required value="${v('tel')}"></label>
              <label class="large">E-mail<input name="email" type="email" autocomplete="email" required value="${v('email')}"></label>
              <label>Chantier <span class="discret">(facultatif)</span><input name="chantier" value=""></label>
              <label>N° de bon de commande <span class="discret">(facultatif)</span><input name="reference" value=""></label>
              <label class="large">Message <span class="discret">(facultatif)</span><textarea name="message" placeholder="Accès au chantier, accessoires supplémentaires…"></textarea></label>
            </div>
          </div>
        </div>
        <aside class="recap" id="recap"></aside>
      </form></div>`;

    const f = document.getElementById('f-resa');
    const val = n => (f.elements[n].type === 'checkbox' ? f.elements[n].checked : f.elements[n].value);
    const zone = () => f.querySelector('input[name="zone"]:checked').value;
    const indispos = new Set();

    function dessinerLignes() {
      document.getElementById('lignes').innerHTML = panier.map((l, i) => {
        const m = C.materiel(l.materiel);
        let p, err = '';
        try { C.controlerPeriode(l.debut, l.fin); p = C.prixUnitaire(m, l.debut, l.fin); } catch (e) { err = e.message; }
        const k = `${l.materiel}|${l.debut}|${l.fin}`;
        return `<div class="ligne-resa ${err || indispos.has(k) ? 'indispo' : ''}">
          <a class="picto${m.photo ? ' a-photo' : ''}" href="#/materiel/${m.id}">${m.photo ? imgPhoto(m) : P.html(m.picto || m.id, m.nom)}</a>
          <div><h3>${esc(m.nom)}</h3>
            <div class="discret">${plage(l.debut, l.fin)} · ${nbJours(l.debut, l.fin)}${p ? ` · ${esc(p.formule)}` : ''}</div>
            ${err ? `<div class="erreur">${esc(err)} : <a href="#/materiel/${m.id}">changer les dates</a></div>` : ''}
            ${indispos.has(k) ? `<div class="erreur">Plus assez d'unités libres : <a href="#/materiel/${m.id}">changer les dates</a></div>` : ''}
            <div class="qte"><button type="button" data-i="${i}" data-d="-1" aria-label="Moins">−</button><output>${l.qte}</output><button type="button" data-i="${i}" data-d="1" aria-label="Plus">+</button>
              <button type="button" class="btn-lien" data-retirer="${i}">Retirer</button></div>
          </div>
          <div class="montant num">${p ? euros(p.montant * l.qte) : '—'}</div>
        </div>`;
      }).join('');
    }
    function recap() {
      const z = zone();
      document.getElementById('adresse-chantier').hidden = z === 'agence';
      document.getElementById('info-agence').hidden = z !== 'agence';
      document.getElementById('case-attestation').hidden = val('assurance');
      let t, err = '';
      try { t = C.totaliser(panier, { livraison: z, assurance: val('assurance') }); } catch (e) { err = e.message; }
      document.getElementById('recap').innerHTML = t ? `
        <h2>Récapitulatif</h2>
        <div class="calcul">
          <div class="ligne"><span>Location (${panier.reduce((s, l) => s + l.qte, 0)} matériel${panier.length > 1 ? 's' : ''})</span><span class="num">${euros(t.location)}</span></div>
          <div class="ligne"><span>${z === 'agence' ? 'Retrait à l\'agence' : 'Livraison et reprise'}</span><span class="num">${t.livraison.prix ? euros(t.livraison.prix) : 'Gratuit'}</span></div>
          ${t.porteEngin ? `<div class="ligne"><span>Porte-engin</span><span class="num">${euros(t.porteEngin)}</span></div>` : ''}
          ${t.assurance ? `<div class="ligne"><span>Garantie casse-vol</span><span class="num">${euros(t.montantAssurance)}</span></div>` : ''}
          <div class="ligne total"><span>Total HT</span><span class="num">${euros(t.ht)}</span></div>
          <div class="ligne"><span>TVA 20 %</span><span class="num">${euros(t.tva)}</span></div>
          <div class="ligne"><strong>Total TTC</strong><strong class="num">${euros(t.ttc)}</strong></div>
          <div class="ligne discret"><span>Caution (non encaissée)</span><span class="num">${euros(t.caution)}</span></div>
        </div>
        <label class="case"><input type="checkbox" name="cgl" form="f-resa"><span>J'accepte les <a href="#/conditions" target="_blank">conditions générales de location</a>.</span></label>
        <button class="btn btn-primaire btn-large" type="submit" form="f-resa" id="envoyer">Envoyer la demande</button>
        <span class="discret">Aucun paiement en ligne : l'agence vous confirme la réservation par téléphone ou e-mail, et la facture est établie au retour.</span>`
        : `<h2>Récapitulatif</h2><p class="erreur">${esc(err)}</p>`;
    }
    async function verifier() {
      // Disponibilité de chaque ligne (les lignes du même matériel sont recontrôlées ensemble par le serveur)
      await Promise.all(panier.map(async l => {
        try { C.controlerPeriode(l.debut, l.fin); } catch (e) { return; }
        const k = `${l.materiel}|${l.debut}|${l.fin}`;
        try { const j = await dispo(l.materiel, l.debut, l.fin); if (libresSur(j) < l.qte) indispos.add(k); else indispos.delete(k); } catch (e) { /* vérifié à l'envoi */ }
      }));
      dessinerLignes();
    }
    function memoriser() {
      stocker(CLE_CLIENT, { societe: val('societe'), siret: val('siret'), nom: val('nom'), tel: val('tel'), email: val('email'), zone: zone(), assurance: val('assurance'),
        chAdresse: val('adresse'), chCp: val('cp'), chVille: val('ville'), chContact: val('contact'), chCreneau: val('creneau') });
    }
    f.addEventListener('click', e => {
      const b = e.target.closest('[data-i]'), r = e.target.closest('[data-retirer]');
      if (b) { const l = panier[+b.dataset.i]; l.qte = Math.max(1, Math.min(C.materiel(l.materiel).parc, l.qte + +b.dataset.d)); }
      else if (r) panier.splice(+r.dataset.retirer, 1);
      else return;
      majPanier();
      if (!panier.length) return reserver();
      dessinerLignes(); recap(); verifier();
    });
    f.addEventListener('change', e => { if (['zone', 'assurance'].includes(e.target.name)) recap(); memoriser(); });
    f.addEventListener('input', memoriser);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('envoyer');
      btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        const r = await api('reservations', {
          lignes: panier, assurance: val('assurance'), attestation: val('attestation'), cgl: val('cgl'),
          livraison: { zone: zone(), adresse: val('adresse'), cp: val('cp'), ville: val('ville'), contact: val('contact'), creneau: val('creneau') },
          client: { societe: val('societe'), siret: val('siret'), nom: val('nom'), tel: val('tel'), email: val('email') },
          chantier: val('chantier'), reference: val('reference'), message: val('message'),
        });
        stocker(CLE_DERNIERE, { ...r, email: val('email') });
        panier = []; majPanier(); cacheDispo.clear();
        location.hash = `#/confirmation/${r.numero}`;
      } catch (err) {
        toast(err.message, true);
        btn.disabled = false; btn.textContent = 'Envoyer la demande';
        cacheDispo.clear(); verifier();
      }
    });
    dessinerLignes(); recap(); verifier();
  }

  /* ---------- Confirmation et suivi ---------- */
  function detailReservation(r) {
    return `<table class="tableau"><thead><tr><th>Matériel</th><th>Période</th><th class="d">Montant HT</th></tr></thead><tbody>
      ${r.lignes.map(l => `<tr><td>${l.qte > 1 ? `${l.qte} × ` : ''}${esc(l.nom)}</td><td>${plage(l.debut, l.fin)}<br><span class="discret">${nbJours(l.debut, l.fin)}</span></td><td class="d num">${euros(l.montant)}</td></tr>`).join('')}
      <tr><td colspan="2">${esc(r.livraison.nom)}${r.livraison.ville ? ` — ${esc(r.livraison.ville)}` : ''}</td><td></td></tr>
      <tr><td colspan="2"><strong>Total TTC</strong> <span class="discret">(${euros(r.ht)} HT)</span></td><td class="d num"><strong>${euros(r.ttc)}</strong></td></tr>
      <tr><td colspan="2" class="discret">Caution non encaissée</td><td class="d num discret">${euros(r.caution)}</td></tr>
      </tbody></table>`;
  }
  function confirmation(numero) {
    const r = relire(CLE_DERNIERE, null);
    document.title = 'Demande envoyée — Tecniloc';
    if (!r || r.numero !== numero) { location.hash = '#/suivi'; return; }
    app.innerHTML = `<div class="conteneur"><div class="carte-confirm">
      <div class="coche" aria-hidden="true">✓</div>
      <h1>Demande de réservation envoyée</h1>
      <p>Numéro <strong>${esc(r.numero)}</strong>. Le matériel est bloqué pour vous ; l'agence vous confirme la réservation sous 2 h ouvrées à <strong>${esc(r.email)}</strong>.</p>
      ${detailReservation(r)}
      <p class="discret">Le jour du retrait : pièce d'identité, caution par empreinte bancaire ou chèque${r.lignes.some(l => C.materiel(l.materiel) && C.materiel(l.materiel).caces) ? ', et les autorisations demandées sur la fiche du matériel' : ''}.</p>
      <p><a class="btn btn-secondaire" href="#/suivi?numero=${encodeURIComponent(r.numero)}">Suivre ma réservation</a> <a class="btn btn-lien" href="#/catalogue">Louer autre chose</a></p>
    </div></div>`;
  }
  function suivi(_, params) {
    document.title = 'Suivre ma réservation — Tecniloc';
    const der = relire(CLE_DERNIERE, {}) || {};
    const num = params.get('numero') || der.numero || '';
    app.innerHTML = `<div class="conteneur" style="max-width:820px">
      <h1>Suivre ou annuler une réservation</h1>
      <form class="grille-champs" id="f-suivi">
        <label>Numéro de réservation<input name="numero" placeholder="LOC-2026-0001" value="${esc(num)}" required></label>
        <label>E-mail utilisé<input name="email" type="email" value="${esc(num === der.numero ? der.email || '' : '')}" required></label>
        <div class="large"><button class="btn btn-primaire" type="submit">Afficher</button></div>
      </form>
      <div id="resultat"></div></div>`;
    const f = document.getElementById('f-suivi');
    const afficher = r => {
      document.getElementById('resultat').innerHTML = `<div class="encart">
        <h2>${esc(r.numero)} <span class="statut ${r.statut}">${esc(r.libelle)}</span></h2>
        ${detailReservation(r)}
        <ol class="etapes-suivi">${r.historique.map(h => `<li><span><strong>${esc(C.STATUTS[h.statut])}</strong> <span class="discret">${new Date(h.date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</span>${h.detail ? `<br><span class="discret">${esc(h.detail)}</span>` : ''}</span></li>`).join('')}</ol>
        ${r.annulable ? '<button class="btn btn-secondaire" type="button" id="annuler">Annuler la réservation</button>' : '<p class="discret">Pour modifier ou prolonger, appelez l\'agence au 04 75 32 42 31.</p>'}
      </div>`;
      const a = document.getElementById('annuler');
      if (a) a.addEventListener('click', async () => {
        if (!confirm('Annuler cette réservation ? Le matériel sera libéré.')) return;
        try { afficher(await api('annuler', { numero: f.elements.numero.value, email: f.elements.email.value })); cacheDispo.clear(); toast('Réservation annulée'); } catch (e) { toast(e.message, true); }
      });
    };
    f.addEventListener('submit', async e => {
      e.preventDefault();
      try { afficher(await api('suivi', { numero: f.elements.numero.value, email: f.elements.email.value })); } catch (err) { document.getElementById('resultat').innerHTML = `<p class="erreur">${esc(err.message)}</p>`; }
    });
    if (num && f.elements.email.value) f.requestSubmit();
  }

  /* ---------- Pages d'information ---------- */
  function comment() {
    document.title = 'Comment louer — Tecniloc';
    app.innerHTML = `<div class="conteneur texte-long">
      <h1>Comment louer</h1>
      <h2>Tarifs</h2>
      <p><strong>Jour</strong> : retrait le matin à partir de 7 h 30, retour le soir avant 17 h 30. Une location sur plusieurs jours compte chaque jour calendaire, du jour de retrait au jour de retour inclus.</p>
      <p><strong>Week-end</strong> : retrait le vendredi après 16 h (ou le samedi matin), retour le lundi avant 9 h. Le forfait s'applique automatiquement quand vos dates vont du vendredi ou samedi au dimanche ou lundi.</p>
      <p><strong>Semaine</strong> : 7 jours consécutifs. Au-delà, chaque semaine complète est au tarif semaine et les jours restants au tarif jour, sans jamais dépasser le prix d'une semaine. Dès 4 semaines, −${C.REMISE_LONGUE.taux * 100} % sur l'ensemble.</p>
      <h2>Livraison sur chantier</h2>
      <p>${C.LIVRAISONS.filter(z => z.prix).map(z => `${esc(z.nom)} : ${euros(z.prix)} HT`).join(' ; ')}, aller et retour compris. Supplément porte-engin pour les engins lourds (portique, gerbeur, chaufferies…) : ${euros(C.PORTE_ENGIN)} HT.</p>
      <h2>Caution et assurance</h2>
      <p>Une caution est demandée au retrait (empreinte bancaire ou chèque) ; elle n'est pas encaissée et vous est rendue au retour du matériel en bon état. Avec la <strong>garantie casse-vol</strong> (${C.ASSURANCE * 100} % du montant de la location), votre franchise en cas de casse ou de vol est limitée à 10 % de la valeur à neuf. Sans elle, apportez l'attestation de votre assurance.</p>
      <h2>Au retrait</h2>
      <p>Pièce d'identité, et pour certains matériels une autorisation de conduite (CACES R485 pour le gerbeur) ou l'attestation de capacité fluides frigorigènes. Le matériel est contrôlé devant vous et sa prise en main vous est expliquée.</p>
      <h2>Prolonger, annuler</h2>
      <p>Prolongation sur simple appel, selon les disponibilités. Annulation gratuite en ligne jusqu'à la veille du retrait (rubrique « Ma réservation »).</p>
      <p><a class="btn btn-primaire" href="#/catalogue">Voir le matériel</a></p></div>`;
  }
  function conditions() {
    document.title = 'Conditions générales de location — Tecniloc';
    app.innerHTML = `<div class="conteneur texte-long">
      <h1>Conditions générales de location</h1>
      <p class="discret">Modèle à faire valider par votre conseil avant mise en ligne.</p>
      <h2>1. Réservation</h2><p>La demande en ligne bloque le matériel. Elle devient ferme après confirmation par l'agence. Les prix sont ceux du site au jour de la demande, hors taxes.</p>
      <h2>2. Durée</h2><p>La location court du jour de retrait au jour de retour inclus. Tout retard non convenu est facturé au tarif jour.</p>
      <h2>3. Caution</h2><p>La caution est due au retrait. Elle n'est pas encaissée sauf en cas de dommage, de perte ou de non-restitution.</p>
      <h2>4. Utilisation</h2><p>Le locataire utilise le matériel conformément à sa notice, par du personnel formé et, le cas échéant, titulaire des autorisations requises. Il ne le sous-loue pas.</p>
      <h2>5. Responsabilité</h2><p>Le locataire a la garde du matériel du retrait au retour. Sans garantie casse-vol, il justifie d'une assurance couvrant le matériel loué. Avec la garantie, sa franchise est de 10 % de la valeur à neuf.</p>
      <h2>6. Retour</h2><p>Le matériel est rendu propre, avec ses accessoires et, pour les engins thermiques, le plein fait. À défaut, nettoyage et carburant sont facturés.</p>
      <h2>7. Annulation</h2><p>Gratuite jusqu'à la veille du retrait. Le jour même, la première journée est due.</p>
      <h2>8. Paiement</h2><p>Facture au retour, payable comptant ou à 30 jours pour les comptes professionnels ouverts.</p></div>`;
  }

  majPanier();
  route();
})();
