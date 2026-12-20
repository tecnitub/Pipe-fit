// Tecniloc (location de matériel TECNITUB) : site public (accueil, catalogue, fiche avec calendrier des disponibilités, réservation, suivi).
// Navigation par de vraies adresses (/location/sertisseuse, /kits/…) avec l'historique du navigateur ; la démonstration
// sans serveur garde des adresses #/… (même chemin après le #). Les prix affichés sont calculés avec catalogue.js ; le serveur les recalcule à l'envoi.
(function () {
  'use strict';
  const C = window.Catalogue, P = window.Pictos, B = window.Besoins, S = window.Services, K = window.Chantiers;
  // Urgence chauffage : numéro affiché et engagement de rappel (à ajuster selon l'organisation de l'astreinte)
  const URGENCE = { tel: '04 75 32 42 31', telLien: '+33475324231', rappel: 'Aux heures d\'ouverture, nous vous rappelons dans l\'heure' };
  const app = document.getElementById('app');
  const CLE_PANIER = 'tecnitub-location-panier', CLE_CLIENT = 'tecnitub-location-client', CLE_DERNIERE = 'tecnitub-location-derniere', CLE_CONSO = 'tecnitub-location-conso';

  /* ---------- Outils ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euros = C.euros;
  const demain = () => C.ajouterJours(C.aujourdhui(), 1);
  // Premier retrait possible : demain, ou lundi si demain est un dimanche (agence fermée)
  const premierRetrait = () => (C.jourSemaine(demain()) === 0 ? C.ajouterJours(demain(), 1) : demain());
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
    const r = await fetch(`api/${chemin}`, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin' } : { credentials: 'same-origin' });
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
  // Consommables estimés par l'assistant chantier, joints à la réservation (facturés au réel au retour)
  let consoPanier = relire(CLE_CONSO, []);
  const consoValides = () => (consoPanier = consoPanier.filter(x => panier.some(l => l.materiel === x.materiel)));
  function ajouterConso(liste) {
    liste.forEach(x => { const d = consoPanier.find(y => y.materiel === x.materiel && y.nom === x.nom); if (d) d.qte = Math.min(1000, d.qte + x.qte); else consoPanier.push({ materiel: x.materiel, nom: x.nom, qte: x.qte }); });
    stocker(CLE_CONSO, consoPanier);
  }
  function ajouter(l) {
    const meme = panier.find(x => x.materiel === l.materiel && x.debut === l.debut && x.fin === l.fin);
    if (meme) meme.qte = Math.min(C.materiel(l.materiel).parc, meme.qte + l.qte); else panier.push(l);
    majPanier();
  }

  /* ---------- Avis et références, compte pro connecté ---------- */
  let vitrine = null, pro = null;
  const ctxPages = () => ({ annonces: annoncesChargees, vitrine });
  async function chargerCommun() {
    const [v, p] = await Promise.all([api('vitrine').catch(() => null), api('pro/donnees').catch(() => null)]);
    vitrine = v; pro = p;
    const lien = document.getElementById('lien-pro');
    if (lien && pro) lien.textContent = pro.compte.societe || 'Espace pro';
    const a = new URL(cheminActuel(), 'http://site').pathname.split('/').filter(Boolean)[0] || '';
    if (['', 'location', 'prestations', 'references', 'reservation', 'espace-pro'].includes(a)) route();
  }

  /* ---------- Navigation ---------- */
  // Mode « dièse » pour la démonstration (une seule page sans serveur) : /location/x devient #/location/x
  const MODE_DIESE = !!window.DemoLocation;
  const cheminActuel = () => (MODE_DIESE ? location.hash.replace(/^#/, '') || '/' : location.pathname + location.search);
  function aller(url, remplacer) {
    if (MODE_DIESE) { if (remplacer) location.replace(`#${url}`); else location.hash = url; return; }
    history[remplacer ? 'replaceState' : 'pushState'](null, '', url);
    route();
  }
  // Anciennes adresses #/… (favoris, liens déjà envoyés) : converties vers les nouvelles
  function convertirAncienne(h) {
    const [chemin, qs] = h.replace(/^#\/?/, '').split('?'), [page, arg] = chemin.split('/'), q = new URLSearchParams(qs || '');
    const cat = q.get('cat'); q.delete('cat');
    const suite = q.toString() ? `?${q}` : '';
    const table = { '': '/', catalogue: cat ? `/categorie/${cat}` : '/location', materiel: `/location/${arg}`, 'fiche-produit': `/location/${arg}/fiche-produit`,
      panier: '/reservation', kit: `/kits/${arg}`, urgence: '/urgence-chauffage', comment: '/comment-louer' };
    return (table[page] != null ? table[page] : `/${chemin}`) + suite;
  }
  const NAV = { location: 'location', categorie: 'location', besoin: 'besoin', kits: 'chantier', 'urgence-chauffage': 'urgence-chauffage', reservation: 'reservation', suivi: 'suivi', 'comment-louer': 'comment-louer',
    services: 'services', prestations: 'services', 'compte-pro': 'services', 'location-longue-duree': 'services', occasion: 'services', 'chauffage-saisonnier': 'services',
    chantier: 'chantier', references: 'services', 'espace-pro': 'espace-pro' };
  function route() {
    const u = new URL(cheminActuel(), 'http://site');
    const seg = u.pathname.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    const params = u.searchParams, [a, b, c] = seg;
    document.querySelectorAll('[data-nav]').forEach(l => l.classList.toggle('actif', l.dataset.nav === NAV[a]));
    document.getElementById('nav').classList.remove('ouvert');
    if (!a) accueil();
    else if (a === 'location' && !b) catalogue('', params);
    else if (a === 'location' && c === 'fiche-produit') ficheProduit(b);
    else if (a === 'location') fiche(b);
    else if (a === 'categorie') catalogue(b, params);
    else if (a === 'besoin') besoinPage(b || '', params);
    else if (a === 'kits' && b) kitPage(b);
    else if (a === 'kits') kits();
    else if (a === 'urgence-chauffage') urgencePage();
    else if (a === 'zones') pageFixe(u.pathname);
    else if (a === 'reservation') reserver();
    else if (a === 'confirmation') confirmation(b || '');
    else if (a === 'suivi') suivi('', params);
    else if (a === 'comment-louer') comment();
    else if (a === 'conditions') conditions();
    else if (a === 'occasion' && !b) occasionPage();
    else if (a === 'chantier') chantierPage(b || '', params);
    else if (a === 'espace-pro' && !b) espacePro();
    else if (['services', 'prestations', 'compte-pro', 'location-longue-duree', 'chauffage-saisonnier'].includes(a)) { pageFixe(u.pathname); monterDemande(); }
    else pageFixe(u.pathname);
    // Même titre que la page envoyée par le serveur (lu par les moteurs de recherche)
    const ref = window.Pages.page(u.pathname, '', ctxPages());
    if (ref) document.title = ref.titre;
    window.scrollTo(0, 0);
    app.focus({ preventScroll: true });
  }
  // Pages sans interaction : même contenu que celui envoyé par le serveur (pages.js)
  function pageFixe(chemin) {
    const p = window.Pages.page(chemin, '', ctxPages()) || window.Pages.introuvable();
    document.title = p.titre;
    app.innerHTML = p.contenu;
  }
  if (MODE_DIESE) {
    const ancienne = () => { if (/^#\/(catalogue|materiel|fiche-produit|panier|kit|urgence|comment)\b/.test(location.hash)) { location.replace(`#${convertirAncienne(location.hash)}`); return true; } return false; };
    ancienne();
    window.addEventListener('hashchange', () => { if (!ancienne()) route(); });
    // Liens /… réécrits en #/… (la démonstration n'a qu'une page)
    const reecrire = racine => racine.querySelectorAll('a[href^="/"]').forEach(l => l.setAttribute('href', `#${l.getAttribute('href')}`));
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches('a[href^="/"]') ? reecrire(n.parentNode) : reecrire(n))))).observe(document.body, { childList: true, subtree: true });
    reecrire(document);
  } else {
    window.addEventListener('popstate', route);
    // Liens internes : navigation sans recharger la page
    document.addEventListener('click', e => {
      const l = e.target.closest('a[href^="/"]');
      if (!l || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || l.target || l.hasAttribute('download')) return;
      const href = l.getAttribute('href');
      if (/^\/(admin|api\/)|\.[a-z0-9]+(\?|$)/i.test(href)) return;
      e.preventDefault();
      if (href !== cheminActuel()) aller(href); else route();
    });
    const ancienne = () => { if (/^#\//.test(location.hash)) { history.replaceState(null, '', convertirAncienne(location.hash)); return true; } return false; };
    ancienne();
    window.addEventListener('hashchange', () => { if (ancienne()) route(); });
  }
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
  const creditPhoto = m => m.photo ? `<p class="credit-photo">${m.photoAgence ? 'Photo : matériel du parc Tecniloc.' : `Photo : ${esc(m.marque)}${m.photoNote ? ` (${esc(m.photoNote)})` : ''}, extraite de la fiche technique du fabricant.`}</p>` : '';

  /* ---------- Accueil ---------- */
  function carteMateriel(m, d) {
    const prix = d ? C.prixUnitaire(m, d.debut, d.fin) : null;
    return `<a class="carte" href="/location/${m.id}">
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
          <h2>Que devez-vous faire ?</h2>
          <label>Travail<select id="r-besoin">${B.BESOINS.map(b => `<option value="${b.id}">${esc(b.titre)}</option>`).join('')}</select></label>
          <div class="dates" id="r-criteres"></div>
          <button class="btn btn-primaire btn-large" type="submit">Trouver le bon matériel</button>
          <span class="discret">Ou <a href="/chantier"><strong>décrivez votre chantier</strong></a> : matériel, durée et consommables à prévoir. Parcourez aussi <a href="/location">tout le matériel</a> et nos <a href="/kits">kits</a>.</span>
        </form>
      </div></section>
      <section class="section"><a class="bandeau-urgence" href="/urgence-chauffage"><span class="bandeau-urgence-icone" aria-hidden="true">!</span><span><strong>Chauffage en panne ?</strong> Chaufferie mobile de secours de 50 à 1 000 kW, livrée et mise en service par nos techniciens.</span><span class="btn btn-urgence btn-petit">Demande d'urgence</span></a></section>
      <section class="section"><div class="titre-section"><h2>Kits prêts pour le chantier</h2><a href="/kits">Tous les kits (${B.KITS.length}) ›</a></div><div class="cartes">${['sertissage-metal', 'inox-dn200', 'vanne-sans-vidange', 'epreuve-pv'].map(B.kit).map(carteKit).join('')}</div></section>
      <section class="section"><h2>Notre parc</h2><div class="cats">${C.CATEGORIES.map(c => {
        const n = C.MATERIELS.filter(m => m.cat === c.id).length;
        return `<a class="cat" href="/categorie/${c.id}"><span class="picto">${P.categorie(c.id)}</span><span><strong>${esc(c.nom)}</strong><span>${esc(c.desc)} ${n} modèle${n > 1 ? 's' : ''}.</span></span></a>`;
      }).join('')}</div></section>
      <section class="section"><h2>Les plus demandés</h2><div class="cartes">${vedettes.map(m => carteMateriel(m)).join('')}</div></section>
      <section class="section"><a class="bandeau-pro" href="/besoin/rapport"><span class="bandeau-pro-icone" aria-hidden="true">✓</span><span><strong>Professionnels du contrôle et du diagnostic</strong> : appareils de mesure étalonnés pour vos rapports (débits d'eau et d'air, équilibrage, température, humidité, gaz, inspection vidéo). Certificat d'étalonnage, numéro de série et date de validité indiqués sur le bon de location ; location à la semaine, ${C.texteRemises()}.</span><span class="btn btn-secondaire btn-petit">Choisir un appareil</span></a></section>
      <section class="section"><div class="titre-section"><h2>J'ai un chantier</h2><a href="/chantier">Tous les chantiers ›</a></div><div class="services">${K.CHANTIERS.slice(0, 4).map(tuileChantier).join('')}</div></section>
      ${window.Pages.blocVitrine(vitrine, { max: 3 })}
      <section class="section"><div class="titre-section"><h2>Nos services</h2><a href="/services">Tous les services ›</a></div><div class="services">${window.Pages.listeServices().map(x => `<a class="service-tuile" href="${x.url}"><span class="picto">${P.html(x.picto, x.nom)}</span><strong>${esc(x.nom)}</strong><span>${esc(x.desc)}</span></a>`).join('')}</div></section>
      <section class="section"><h2>Comment ça marche</h2><div class="etapes">
        <div class="etape"><h3>Choisissez</h3><p>Le matériel et vos dates : le calendrier montre ce qui est libre, jour par jour.</p></div>
        <div class="etape"><h3>Réservez</h3><p>Retrait à l'agence ou livraison sur chantier, avec ou sans garantie casse-vol. Aucun paiement en ligne.</p></div>
        <div class="etape"><h3>Récupérez</h3><p>Matériel vérifié, chargé et expliqué. Caution par empreinte bancaire ou chèque, non encaissée.</p></div>
        <div class="etape"><h3>Rendez</h3><p>Contrôle au retour avec vous, facture le jour même. Besoin de plus de temps ? Appelez, on prolonge.</p></div>
      </div></section>`;
    const rb = document.getElementById('r-besoin'), zone = document.getElementById('r-criteres');
    const majCriteres = () => { const b = B.besoin(rb.value); zone.innerHTML = champsCriteres(b, {}, 'r'); zone.hidden = !b.criteres.length; };
    rb.addEventListener('change', majCriteres); majCriteres();
    document.getElementById('recherche').addEventListener('submit', e => {
      e.preventDefault();
      const b = B.besoin(rb.value), v = saisieCriteres(b, 'r');
      if (v) aller(`/besoin/${b.id}${B.requete(v) ? `?${B.requete(v)}` : ''}`);
    });
  }

  /* ---------- Catalogue ---------- */
  function catalogue(idCat, params) {
    const cat = C.categorie(idCat || params.get('cat') || '') ? idCat || params.get('cat') : '';
    const d = datesChoisies;
    const dia = B.nombre(params.get('d')), mat = B.MATIERES.some(x => x.id === params.get('mat')) ? params.get('mat') : '';
    const tube = dia || mat ? B.materielsPour(dia, mat) : null;
    const liste = C.MATERIELS.filter(m => (!cat || m.cat === cat) && (!tube || tube.has(m.id)));
    const lien = (c, avecTube = true) => { const q = new URLSearchParams(); if (avecTube && dia) q.set('d', dia); if (avecTube && mat) q.set('mat', mat); return `${c ? `/categorie/${c}` : '/location'}${q.toString() ? `?${q}` : ''}`; };
    document.title = `${cat ? C.categorie(cat).nom : 'Tout le matériel'} — Tecniloc`;
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › Matériel</div>
      <h1>${esc(cat ? C.categorie(cat).nom : 'Tout le matériel en location')}</h1>
      <div class="catalogue">
        <aside class="filtres">
          <nav class="filtres-cats" aria-label="Catégories">
            <a href="${lien('')}" class="${cat ? '' : 'actif'}">Tout <small>${C.MATERIELS.filter(m => !tube || tube.has(m.id)).length}</small></a>
            ${C.CATEGORIES.map(c => `<a href="${lien(c.id)}" class="${c.id === cat ? 'actif' : ''}">${esc(c.nom)} <small>${C.MATERIELS.filter(m => m.cat === c.id && (!tube || tube.has(m.id))).length}</small></a>`).join('')}
          </nav>
          <form class="bloc-dates" id="f-tube">
            <h3>Votre tube</h3>
            <label>Ø extérieur (mm)<input id="c-d" inputmode="decimal" list="diametres" placeholder="ex. 54" value="${dia ? esc(dTexte(dia)) : ''}"></label>
            <label>Matière${selectMatiere('c-mat', mat)}</label>
            ${listeDiametres()}
            <button class="btn btn-secondaire btn-petit" type="submit">Filtrer</button>
            ${tube ? '<button class="btn-lien" type="button" id="sans-tube">Retirer ce filtre</button>' : ''}
          </form>
          <form class="bloc-dates" id="f-dates">
            <h3>Vos dates</h3>
            ${champsDates('c', d && d.debut, d && d.fin)}
            <button class="btn btn-secondaire btn-petit" type="submit">${d ? 'Changer les dates' : 'Voir les prix et disponibilités'}</button>
            ${d ? '<button class="btn-lien" type="button" id="sans-dates">Effacer les dates</button>' : ''}
          </form>
        </aside>
        <div>
          ${tube ? `<p class="resultat-besoin"><strong>${liste.length} matériel${liste.length > 1 ? 's' : ''}</strong> pour ${esc(critere(dia, mat))}${cat ? ` dans « ${esc(C.categorie(cat).nom)} »` : ''}. Pour un conseil selon le travail à faire : <a href="/besoin">trouver le bon matériel</a>.</p>` : ''}
          ${tube && !liste.length ? `<div class="alerte">Rien dans notre parc pour ce tube. Appelez l'agence au <a href="tel:+33475324231">04 75 32 42 31</a>.</div>` : ''}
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
    document.getElementById('f-tube').addEventListener('submit', e => {
      e.preventDefault();
      const saisie = document.getElementById('c-d').value, dv = B.nombre(saisie), mv = document.getElementById('c-mat').value;
      if (saisie.trim() && !dv) return toast('Indiquez le diamètre en millimètres, par exemple 54', true);
      const q = new URLSearchParams(); if (dv) q.set('d', dv); if (mv) q.set('mat', mv);
      aller(`${cat ? `/categorie/${cat}` : '/location'}${q.toString() ? `?${q}` : ''}`);
    });
    const st = document.getElementById('sans-tube');
    if (st) st.addEventListener('click', () => { aller(lien(cat, false)); });
    if (d) liste.forEach(m => dispo(m.id, d.debut, d.fin).then(j => {
      const el = app.querySelector(`[data-dispo="${m.id}"]`);
      if (el) el.innerHTML = pastille(libresSur(j), m.parc);
    }).catch(() => {}));
  }

  /* ---------- Trouver par travail à faire (diamètre, matière) ---------- */
  const dTexte = d => String(d).replace('.', ',');
  const listeDiametres = () => `<datalist id="diametres">${B.DIAMETRES.map(x => `<option value="${dTexte(x.d)}">${esc(x.nom)}</option>`).join('')}</datalist>`;
  const selectMatiere = (id, valeur) => `<select id="${id}"><option value="">Toutes matières</option>${B.MATIERES.map(x => `<option value="${x.id}" ${x.id === valeur ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select>`;
  const nomMatiere = id => (B.MATIERES.find(x => x.id === id) || {}).nom || '';
  const critere = (d, mat) => [d ? `Ø ${dTexte(d)} mm` : '', mat ? nomMatiere(mat).toLowerCase() : ''].filter(Boolean).join(' en ');

  // Champs de recherche propres au travail (diamètre et matière, pression d'essai, procédé de soudage et épaisseur, charge…)
  function champsCriteres(b, v, prefixe) {
    return B.champs(b).map(f => `<label>${esc(f.label)}${f.type === 'nombre'
      ? `<input id="${prefixe}-${f.cle}" inputmode="decimal" ${f.liste ? `list="${f.liste}"` : ''} placeholder="${esc(f.placeholder)}" value="${v[f.cle] != null ? esc(dTexte(v[f.cle])) : ''}">`
      : `<select id="${prefixe}-${f.cle}"><option value="">${esc(f.vide)}</option>${f.options.map(o => `<option value="${o.id}" ${o.id === v[f.cle] ? 'selected' : ''}>${esc(o.nom)}</option>`).join('')}</select>`}</label>`).join('')
      + (b.criteres.includes('d') ? listeDiametres() : '');
  }
  // Valeurs saisies, ou null (avec un message) si un nombre est illisible
  function saisieCriteres(b, prefixe) {
    const brut = {};
    for (const f of B.champs(b)) {
      const el = document.getElementById(`${prefixe}-${f.cle}`);
      if (!el) continue;
      brut[f.cle] = el.value;
      if (f.type === 'nombre' && el.value.trim() && !B.nombre(el.value)) { toast(`${f.label} : indiquez un nombre, ${f.placeholder}`, true); el.focus(); return null; }
    }
    return B.lire(b, brut);
  }

  function tuilesBesoins() {
    return `<div class="besoins">${B.BESOINS.map(b => `<a class="besoin-tuile" href="/besoin/${b.id}"><span class="picto">${P.html(b.picto, b.titre)}</span><span><strong>${esc(b.titre)}</strong><span>${esc(b.desc)}</span></span></a>`).join('')}</div>`;
  }
  function carteKit(k) {
    const p = B.prixKit(k);
    return `<a class="carte carte-kit" href="/kits/${k.id}">
      <span class="kit-visuels">${k.lignes.map(l => visuel(C.materiel(l.materiel))).join('')}</span>
      <span class="carte-corps"><span class="etiquette">Kit chantier · ${k.lignes.length} matériel${k.lignes.length > 1 ? 's' : ''}</span><h3>${esc(k.nom)}</h3><p>${esc(k.desc)}</p>
        <span class="carte-prix"><span><strong class="num">${euros(p.jour)}</strong> HT / jour</span><span class="discret">${euros(p.semaine)} la semaine</span></span></span></a>`;
  }

  function besoinPage(id, params) {
    const b = B.besoin(id);
    if (!b) {
      document.title = 'Trouver le bon matériel — Tecniloc';
      app.innerHTML = `<div class="conteneur"><div class="fil"><a href="/">Accueil</a> › Trouver le bon matériel</div>
        <h1>Que devez-vous faire ?</h1><p class="discret">Choisissez le travail : selon le cas, diamètre et matière du tube, pression d'essai, procédé de soudage et épaisseur, poids de la charge… nous vous indiquons le matériel adapté.</p>${tuilesBesoins()}</div>`;
      return;
    }
    const v = B.lire(b, params), res = B.trouver(b.id, v), filtre = res.saisi, critTexte = B.resume(b, v);
    const kits = B.KITS.filter(k => k.besoin === b.id);
    document.title = `${b.titre} — Tecniloc`;
    const solution = s => {
      const m = s.materiel;
      return `<div class="solution">
        <a class="solution-visuel" href="/location/${m.id}">${visuel(m)}</a>
        <div><h3><a href="/location/${m.id}">${esc(m.nom)}</a></h3>
          ${s.limites ? `<div class="discret">${esc(s.limites)}</div>` : ''}
          ${s.detail ? `<div>${esc(s.detail)}</div>` : ''}
          ${s.avec ? `<div class="avec">À louer avec : <a href="/location/${s.avec.id}">${esc(s.avec.nom)}</a> (${euros(s.avec.jour)} HT / jour)</div>` : ''}
          ${s.manque ? `<div class="erreur">${esc(s.manque)}</div>` : ''}</div>
        <div class="solution-prix"><span>dès <strong class="num">${euros(m.jour + (s.avec ? s.avec.jour : 0))}</strong> HT / jour</span><a class="btn btn-primaire btn-petit" href="/location/${m.id}">Voir et réserver</a></div>
      </div>`;
    };
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › <a href="/besoin">Trouver le bon matériel</a> › ${esc(b.titre)}</div>
      <h1>${esc(b.titre)}</h1>
      <p>${esc(b.desc)}</p>
      ${b.urgence ? `<div class="alerte"><strong>Chaudière en panne ?</strong> <a href="/urgence-chauffage">Faites une demande d'urgence</a> : nous vous rappelons en priorité et organisons livraison, raccordement et mise en service.</div>` : ''}
      ${b.criteres.length ? `<form class="filtre-besoin" id="f-besoin">
        ${champsCriteres(b, v, 'b')}
        <button class="btn btn-primaire" type="submit">Trouver</button>
        ${filtre ? '<button class="btn-lien" type="button" id="b-effacer">Tout afficher</button>' : ''}</form>` : ''}
      ${b.conseil ? `<p class="discret">${esc(b.conseil)}</p>` : ''}
      ${filtre ? `<p class="resultat-besoin">${res.ok.length ? `<strong>${res.ok.length} solution${res.ok.length > 1 ? 's' : ''}</strong> pour ${esc(critTexte)}` : `Aucun matériel de notre parc pour ${esc(critTexte)}`}</p>` : ''}
      ${res.sinon ? `<div class="alerte">${esc(res.sinon)} <a href="tel:+33475324231">04 75 32 42 31</a></div>` : ''}
      ${res.ok.length ? `<div class="solutions">${res.ok.map(solution).join('')}</div>`
        : res.sinon ? '' : `<div class="alerte">Appelez l'agence au <a href="tel:+33475324231">04 75 32 42 31</a> : nous cherchons avec vous une solution adaptée.</div>`}
      ${filtre && res.horsPlage.length ? `<details class="hors-plage"><summary>Matériel écarté (${res.horsPlage.length})</summary><ul>${res.horsPlage.map(h => `<li><a href="/location/${h.materiel.id}">${esc(h.materiel.nom)}</a>${h.limites ? ` : ${esc(h.limites)}` : ''}</li>`).join('')}</ul></details>` : ''}
      ${kits.length ? `<h2>Kits pour ce travail</h2><div class="cartes">${kits.map(carteKit).join('')}</div>` : ''}
      <h2>Autre travail ?</h2>${tuilesBesoins()}
    </div>`;
    const f = document.getElementById('f-besoin');
    if (f) {
      f.addEventListener('submit', e => {
        e.preventDefault();
        const val = saisieCriteres(b, 'b');
        if (val) aller(`/besoin/${b.id}${B.requete(val) ? `?${B.requete(val)}` : ''}`);
      });
      const eff = document.getElementById('b-effacer');
      if (eff) eff.addEventListener('click', () => { aller(`/besoin/${b.id}`); });
    }
  }

  /* ---------- Kits par chantier ---------- */
  function kits() {
    document.title = 'Kits chantier — Tecniloc';
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › Kits chantier</div>
      <h1>Kits prêts pour le chantier</h1>
      <p>Le matériel qui va ensemble, réservé en une fois aux mêmes dates : vous ne repartez pas sans la pince ou l'accessoire qui manque. Prix = somme des matériels du kit.</p>
      <div class="cartes">${B.KITS.map(carteKit).join('')}</div></div>`;
  }
  function kitPage(id) {
    const k = B.kit(id);
    if (!k) { aller('/kits'); return; }
    document.title = `${k.nom} — Kit chantier — Tecniloc`;
    const ms = k.lignes.map(l => C.materiel(l.materiel)), p = B.prixKit(k);
    const d = datesChoisies;
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › <a href="/kits">Kits chantier</a> › ${esc(k.nom)}</div>
      <div class="fiche">
        <div>
          <span class="etiquette">Kit chantier · ${ms.length} matériel${ms.length > 1 ? 's' : ''}</span>
          <h1>${esc(k.nom)}</h1>
          <p>${esc(k.desc)}</p>
          <div class="tarifs">
            <div class="tarif"><small>Jour</small><strong class="num">${euros(p.jour)}</strong><small>HT</small></div>
            <div class="tarif"><small>Week-end</small><strong class="num">${euros(ms.reduce((s, m) => s + m.weekend, 0))}</strong><small>ven. soir → lun. matin</small></div>
            <div class="tarif"><small>Semaine</small><strong class="num">${euros(p.semaine)}</strong><small>7 jours</small></div>
          </div>
          <p class="discret">Caution totale : ${euros(p.caution)} (non encaissée). Longue durée : ${C.texteRemises()}.</p>
          <h2>Contenu du kit</h2>
          <div class="solutions">${ms.map(m => `<div class="solution">
            <a class="solution-visuel" href="/location/${m.id}">${visuel(m)}</a>
            <div><h3><a href="/location/${m.id}">${esc(m.nom)}</a></h3><div class="discret">${esc(m.resume)}</div><a class="btn-lien" href="/location/${m.id}/fiche-produit">Fiche produit</a></div>
            <div class="solution-prix"><span><strong class="num">${euros(m.jour)}</strong> HT / jour</span><span class="discret">${euros(m.semaine)} la semaine</span></div></div>`).join('')}</div>
        </div>
        <aside class="resa" id="resa" aria-label="Réserver le kit">
          <h2>Réserver le kit</h2>
          ${champsDates('k', d && d.debut, d && d.fin)}
          <div class="calcul" id="k-calcul"><span>Choisissez les dates de retrait et de retour.</span></div>
          <button class="btn btn-primaire btn-large" id="k-ajouter" type="button" disabled>Ajouter le kit à ma réservation</button>
          <span class="discret">Vous pourrez retirer un élément ou changer les quantités dans votre réservation.</span>
        </aside>
      </div></div>`;
    const $ = s => document.getElementById(s);
    let periode = null;
    async function calculer() {
      $('k-ajouter').disabled = true; periode = null;
      const x = $('k-debut').value && $('k-fin').value ? lireDates('k') : null;
      if (!x || !x.debut || !x.fin) { $('k-calcul').innerHTML = '<span>Choisissez les dates de retrait et de retour.</span>'; return; }
      retenirDates(x.debut, x.fin);
      const prix = ms.map(m => C.prixUnitaire(m, x.debut, x.fin));
      $('k-calcul').innerHTML = `<div class="ligne"><span>${plage(x.debut, x.fin)}</span><span>${nbJours(x.debut, x.fin)}</span></div>
        ${ms.map((m, i) => `<div class="ligne"><span>${esc(m.nom)} <span data-kdispo="${m.id}"></span></span><span class="num">${euros(prix[i].montant)}</span></div>`).join('')}
        <div class="ligne total"><span>Location HT</span><span class="num">${euros(prix.reduce((s, q) => s + q.montant, 0))}</span></div>`;
      const libres = await Promise.all(ms.map(m => dispo(m.id, x.debut, x.fin).then(libresSur).catch(() => null)));
      ms.forEach((m, i) => { const el = app.querySelector(`[data-kdispo="${m.id}"]`); if (el && libres[i] != null) el.innerHTML = pastille(libres[i], m.parc); });
      const manquants = ms.filter((m, i) => libres[i] === 0);
      if (manquants.length) $('k-calcul').insertAdjacentHTML('beforeend', `<span class="erreur">Indisponible sur ces dates : ${manquants.map(m => esc(m.nom)).join(', ')}. Changez les dates ou appelez l'agence.</span>`);
      periode = x; $('k-ajouter').disabled = !!manquants.length;
    }
    ['k-debut', 'k-fin'].forEach(i => $(i).addEventListener('change', calculer));
    $('k-ajouter').addEventListener('click', () => {
      if (!periode) return;
      ms.forEach(m => ajouter({ materiel: m.id, qte: 1, debut: periode.debut, fin: periode.fin }));
      toast(`Kit ajouté à votre réservation (${ms.length} matériel${ms.length > 1 ? 's' : ''})`);
      $('k-ajouter').outerHTML = `<div class="grille-champs"><a class="btn btn-primaire" href="/reservation">Finaliser la réservation</a><a class="btn btn-secondaire" href="/kits">Voir les autres kits</a></div>`;
    });
    if (d) calculer();
  }

  /* ---------- Urgence chauffage : chaufferie mobile de secours ---------- */
  function urgencePage() {
    document.title = 'Urgence chauffage : chaufferie mobile de secours — Tecniloc';
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › Urgence chauffage</div>
      <section class="urgence-tete">
        <div><h1>Chauffage en panne ?</h1>
          <p>Chaufferie mobile de secours de 50 à 1 000 kW, livrée, raccordée sur votre réseau et mise en service par nos techniciens. Pour les logements collectifs, écoles, EHPAD, bureaux et sites industriels.</p>
          <p><strong>${esc(URGENCE.rappel)}</strong></p></div>
        <a class="btn btn-urgence btn-large" href="tel:${URGENCE.telLien}">Appeler l'agence : ${esc(URGENCE.tel)}</a>
      </section>
      <form class="reserver" id="f-urgence" novalidate>
        <div>
          <div class="encart"><h2>Le site</h2><div class="grille-champs">
            <label class="large">Type de bâtiment<select name="typeSite">${B.TYPES_SITE.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
            <label class="large">Adresse<input name="adresse" autocomplete="street-address"></label>
            <label>Code postal<input name="cp" inputmode="numeric" maxlength="5" required></label>
            <label>Ville<input name="ville" required></label>
          </div></div>
          <div class="encart"><h2>Le besoin</h2><div class="grille-champs">
            <label>Puissance de la chaudière en panne (kW) <span class="discret">(si connue)</span><input name="kw" inputmode="decimal" placeholder="ex. 120"></label>
            <label>Sinon, surface chauffée (m²)<input name="surface" inputmode="decimal" placeholder="ex. 2 500"></label>
            <label>Énergie actuelle<select name="energie"><option value="">Je ne sais pas</option><option>Gaz</option><option>Fioul</option><option>Électricité</option><option>Réseau de chaleur</option><option>Bois</option><option>Autre</option></select></label>
            <label class="case large"><input type="checkbox" name="ecs"><span>L'eau chaude sanitaire est aussi produite par cette chaudière</span></label>
            <label class="large">Situation <span class="discret">(facultatif)</span><textarea name="message" placeholder="Depuis quand, nombre de logements ou d'occupants, accès pour un camion, emplacement possible de la chaufferie…"></textarea></label>
          </div></div>
          <div class="encart"><h2>Qui rappeler ?</h2><div class="grille-champs">
            <label>Nom et prénom<input name="nom" autocomplete="name" required></label>
            <label>Téléphone<input name="tel" type="tel" autocomplete="tel" required></label>
            <label>Entreprise, syndic, établissement <span class="discret">(facultatif)</span><input name="societe" autocomplete="organization"></label>
            <label>E-mail <span class="discret">(facultatif)</span><input name="email" type="email" autocomplete="email"></label>
          </div></div>
        </div>
        <aside class="recap" id="u-recap"></aside>
      </form></div>`;
    const f = document.getElementById('f-urgence');
    const val = n => (f.elements[n].type === 'checkbox' ? f.elements[n].checked : f.elements[n].value);
    let suivant = 0;
    async function conseil() {
      const p = B.puissanceBesoin(val('kw'), val('surface')), c = p && B.chaufferiePour(p.kw), tour = ++suivant;
      document.getElementById('u-recap').innerHTML = `<h2>Chaufferie conseillée</h2>
        ${c ? `<div class="conseil">${visuel(c.materiel)}<div><strong>${esc(c.materiel.nom)}</strong>
            <div class="discret">${p.source === 'surface' ? `Estimation : environ ${p.kw} kW pour ${esc(val('surface'))} m² (${B.W_PAR_M2} W/m², à confirmer)` : `Pour une chaudière de ${p.kw} kW`}</div>
            ${c.plusieurs ? '<div class="alerte">Au-delà de 1 000 kW : plusieurs chaufferies en parallèle, sur étude.</div>' : ''}
            <div class="ligne"><span>Jour</span><span class="num">${euros(c.materiel.jour)} HT</span></div>
            <div class="ligne"><span>Semaine</span><span class="num">${euros(c.materiel.semaine)} HT</span></div>
            <div id="u-dispo" class="discret">Disponibilité…</div></div></div>
          <p class="discret">Livraison par porte-engin, raccordement et mise en service par nos techniciens, combustible et consommables en plus. Prix confirmés au rappel.</p>`
        : '<p class="discret">Indiquez la puissance de la chaudière ou la surface chauffée : nous vous proposons la chaufferie adaptée.</p>'}
        <button class="btn btn-urgence btn-large" type="submit" form="f-urgence" id="u-envoyer">Envoyer la demande d'urgence</button>
        <span class="discret">Aucun engagement : nous vous rappelons pour organiser l'intervention.</span>`;
      if (c) {
        const a = demain();
        try {
          const j = await dispo(c.materiel.id, a, C.ajouterJours(a, 6));
          if (tour !== suivant) return;
          const libre = Object.keys(j).sort().find(s => j[s] > 0);
          document.getElementById('u-dispo').innerHTML = libre ? `<span class="pastille libre">Disponible dès ${libre === a ? 'demain' : `le ${C.dateCourte(libre)}`}</span>` : '<span class="pastille partiel">Déjà louée cette semaine : nous cherchons une solution</span>';
        } catch (e) { const el = document.getElementById('u-dispo'); if (el) el.textContent = ''; }
      }
    }
    f.addEventListener('input', e => { if (['kw', 'surface'].includes(e.target.name)) { clearTimeout(f.t); f.t = setTimeout(conseil, 250); } });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('u-envoyer');
      btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        const r = await api('urgences', { typeSite: val('typeSite'), adresse: val('adresse'), cp: val('cp'), ville: val('ville'), kw: val('kw'), surface: val('surface'),
          energie: val('energie'), ecs: val('ecs'), message: val('message'), nom: val('nom'), tel: val('tel'), societe: val('societe'), email: val('email') });
        const c = r.besoin && r.besoin.conseil && C.materiel(r.besoin.conseil);
        app.innerHTML = `<div class="conteneur"><div class="carte-confirm">
          <div class="coche" aria-hidden="true">✓</div>
          <h1>Demande d'urgence transmise</h1>
          <p>Numéro <strong>${esc(r.numero)}</strong>. ${esc(URGENCE.rappel)} au <strong>${esc(val('tel'))}</strong>.</p>
          ${c ? `<p>Chaufferie envisagée : <strong>${esc(c.nom)}</strong>.</p>` : ''}
          <p>Pour aller plus vite, appelez-nous en donnant ce numéro.</p>
          <p><a class="btn btn-urgence" href="tel:${URGENCE.telLien}">Appeler : ${esc(URGENCE.tel)}</a> <a class="btn btn-lien" href="/">Retour à l'accueil</a></p>
        </div></div>`;
        window.scrollTo(0, 0);
      } catch (err) {
        toast(err.message, true);
        btn.disabled = false; btn.textContent = 'Envoyer la demande d\'urgence';
      }
    });
    conseil();
  }

  /* ---------- Services : formulaires de demande (prestation, compte pro, occasion, saisonnier, longue durée) ---------- */
  let annoncesChargees = [];
  async function occasionPage() {
    const rendre = () => { const p = window.Pages.page('/occasion', '', { annonces: annoncesChargees }); document.title = p.titre; app.innerHTML = p.contenu; monterDemande(); };
    rendre();
    try { annoncesChargees = (await api('annonces')).annonces; if (cheminActuel().split('?')[0] === '/occasion') rendre(); } catch (e) { /* page sans annonces */ }
  }
  const option = (v, l, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`;
  function champsPropres(type, arg) {
    if (type === 'prestation') return `<label class="large">Prestation<select name="d-prestation">${S.PRESTATIONS.map(p => option(p.id, `${p.nom} (dès ${euros(p.prix)} HT ${p.unite})`, arg)).join('')}</select></label>
      <label>Date souhaitée <span class="discret">(facultatif)</span><input type="date" name="d-date" min="${demain()}"></label>
      <label>Quantité <span class="discret">(facultatif)</span><input name="d-quantite" placeholder="Bouches, vannes, logements, mètres…"></label>
      <label class="large">Adresse du site <span class="discret">(facultatif)</span><input name="d-adresse" autocomplete="street-address"></label>`;
    if (type === 'compte-pro') return `<label>Activité<select name="d-activite">${S.COMPTE_PRO.activites.map(a => option(a, a)).join('')}</select></label>
      <label>Locations prévues<select name="d-volume">${S.COMPTE_PRO.volumes.map(a => option(a, a)).join('')}</select></label>
      <label class="large">Adresse de facturation <span class="discret">(si différente)</span><input name="d-adresseFacturation"></label>
      <label class="case large"><input type="checkbox" name="d-mensuelle" checked><span>Je souhaite une facture mensuelle unique, payable à 30 jours</span></label>`;
    if (type === 'occasion') {
      const l = annoncesChargees.filter(a => a.statut === 'vente');
      return `<label class="large">Matériel<select name="d-annonce">${l.map(a => option(a.id, `${a.titre} — ${euros(a.prix)} HT`, arg)).join('')}${option('', 'Autre matériel : prévenez-moi quand il est en vente', l.length ? null : '')}</select></label>
        <label class="large" data-si-alerte>Matériel recherché<input name="d-recherche" placeholder="ex. sertisseuse REMS, poste TIG, palan 1 t…"></label>
        <label data-si-annonce>Votre offre HT <span class="discret">(facultatif)</span><input name="d-offre" inputmode="decimal"></label>
        <label class="case" data-si-annonce><input type="checkbox" name="d-livraison"><span>Livraison souhaitée</span></label>`;
    }
    if (type === 'saisonnier') return `<label>Type de bâtiment<select name="d-typeSite">${S.SAISONNIER.typesSite.map(t => option(t, t)).join('')}</select></label>
      <label>Nombre de sites<input name="d-sites" type="number" min="1" max="50" value="1"></label>
      <label>Puissance de la plus grosse chaufferie (kW) <span class="discret">(si connue)</span><input name="d-kw" inputmode="decimal"></label>
      <label>Énergie<select name="d-energie"><option value="">Je ne sais pas</option><option>Gaz</option><option>Fioul</option><option>Réseau de chaleur</option><option>Électricité</option><option>Bois</option></select></label>
      <label class="case large"><input type="checkbox" name="d-astreinte" checked><span>Astreinte de vos techniciens pendant la saison de chauffe</span></label>`;
    if (type === 'longue-duree') return `<label class="large">Matériel souhaité<textarea name="d-materiels" placeholder="ex. 2 sertisseuses REMS, 1 chaufferie 150 kW, 1 palan 1 t…"></textarea></label>
      <label>Début<input type="date" name="d-debut" min="${demain()}"></label>
      <label>Durée (mois)<input name="d-mois" type="number" min="1" max="60" value="6"></label>
      <label class="case large"><input type="checkbox" name="d-livraison"><span>Livraison et reprise sur chantier</span></label>`;
    return '';
  }
  const TITRES_DEMANDE = { prestation: 'Demander un devis', 'compte-pro': 'Demande d\'ouverture de compte', occasion: 'Je suis intéressé', saisonnier: 'Demander une proposition', 'longue-duree': 'Demander un devis longue durée' };
  function monterDemande() {
    const z = document.getElementById('zone-demande');
    if (!z) return;
    const type = z.dataset.type, arg = z.dataset.arg, cl = relire(CLE_CLIENT, {}), v = k => esc(cl[k] || '');
    const pro = type === 'compte-pro';
    z.innerHTML = `<form class="encart form-demande" id="f-demande" novalidate>
      <div class="grille-champs">${champsPropres(type, arg)}
        <label>${pro ? 'Raison sociale' : 'Entreprise, syndic, établissement <span class="discret">(facultatif)</span>'}<input name="societe" autocomplete="organization" value="${v('societe')}"${pro ? ' required' : ''}></label>
        ${pro ? `<label>SIRET<input name="siret" inputmode="numeric" value="${v('siret')}" required></label>` : ''}
        <label>Nom et prénom<input name="nom" autocomplete="name" required value="${v('nom')}"></label>
        <label>Téléphone<input name="tel" type="tel" autocomplete="tel" required value="${v('tel')}"></label>
        <label>E-mail${pro ? '' : ' <span class="discret">(facultatif)</span>'}<input name="email" type="email" autocomplete="email" value="${v('email')}"${pro ? ' required' : ''}></label>
        <label>Code postal${['prestation', 'saisonnier'].includes(type) ? '' : ' <span class="discret">(facultatif)</span>'}<input name="cp" inputmode="numeric" maxlength="5"></label>
        <label>Ville<input name="ville"></label>
        <label class="large">Message <span class="discret">(facultatif)</span><textarea name="message"></textarea></label>
      </div>
      <button class="btn btn-primaire" type="submit" id="d-envoyer">${esc(TITRES_DEMANDE[type] || 'Envoyer')}</button>
      <span class="discret">Sans engagement : nous vous rappelons sous 48 h ouvrées.</span>
    </form>`;
    const f = document.getElementById('f-demande'), el = n => f.elements[n], val = n => (el(n) ? (el(n).type === 'checkbox' ? el(n).checked : el(n).value) : '');
    const majOccasion = () => {
      if (type !== 'occasion') return;
      const alerte = !val('d-annonce');
      f.querySelectorAll('[data-si-alerte]').forEach(x => { x.hidden = !alerte; });
      f.querySelectorAll('[data-si-annonce]').forEach(x => { x.hidden = alerte; });
    };
    f.addEventListener('change', majOccasion); majOccasion();
    // Boutons « Je suis intéressé » des annonces
    app.querySelectorAll('[data-annonce]').forEach(b => b.addEventListener('click', () => {
      if (el('d-annonce')) { el('d-annonce').value = b.dataset.annonce; majOccasion(); }
      z.scrollIntoView({ behavior: 'smooth', block: 'start' }); el('nom').focus({ preventScroll: true });
    }));
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('d-envoyer');
      const details = {};
      [...f.elements].filter(x => x.name && x.name.startsWith('d-')).forEach(x => { details[x.name.slice(2)] = x.type === 'checkbox' ? x.checked : x.value; });
      btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        const r = await api('demandes', { type, details, nom: val('nom'), tel: val('tel'), email: val('email'), societe: val('societe'), siret: val('siret'), cp: val('cp'), ville: val('ville'), message: val('message') });
        stocker(CLE_CLIENT, { ...cl, nom: val('nom'), tel: val('tel'), email: val('email') || cl.email, societe: val('societe') || cl.societe, ...(val('siret') ? { siret: val('siret') } : {}) });
        z.innerHTML = `<div class="carte-confirm"><div class="coche" aria-hidden="true">✓</div><h2>Demande envoyée</h2>
          <p>Numéro <strong>${esc(r.numero)}</strong> (${esc(S.TYPES[r.type])}). Nous vous rappelons sous 48 h ouvrées au <strong>${esc(val('tel'))}</strong>.</p>
          <p class="discret">Pour aller plus vite, appelez l'agence au <a href="tel:${URGENCE.telLien}">${esc(URGENCE.tel)}</a> en donnant ce numéro.</p></div>`;
      } catch (err) {
        toast(err.message, true);
        btn.disabled = false; btn.textContent = TITRES_DEMANDE[type] || 'Envoyer';
      }
    });
  }

  /* ---------- Assistant « J'ai un chantier » ---------- */
  const tuileChantier = c => `<a class="service-tuile" href="/chantier/${c.id}"><span class="picto">${P.html(c.picto, c.titre)}</span><strong>${esc(c.titre)}</strong><span>${esc(c.desc)}</span></a>`;
  function champQuestion(q, v) {
    const id = `q-${q.cle}`;
    if (q.type === 'case') return `<label class="case large"><input type="checkbox" id="${id}" name="${q.cle}" ${v ? 'checked' : ''}><span>${esc(q.label)}</span></label>`;
    if (q.type === 'choix') return `<label>${esc(q.label)}<select id="${id}" name="${q.cle}">${q.options.map(o => option(o.id, o.nom, v)).join('')}</select></label>`;
    return `<label>${esc(q.label)}<input id="${id}" name="${q.cle}" inputmode="decimal" value="${esc(dTexte(v))}"${q.liste ? ' list="diametres"' : ''}>${q.aide ? `<span class="discret">${esc(q.aide)}</span>` : ''}</label>`;
  }
  function chantierPage(id, params) {
    const c = K.chantier(id);
    if (!c) {
      pageFixe('/chantier');
      app.querySelectorAll('[data-picto]').forEach(t => t.insertAdjacentHTML('afterbegin', `<span class="picto">${P.html(t.dataset.picto, '')}</span>`));
      return;
    }
    document.title = `${c.titre} — J'ai un chantier — Tecniloc`;
    const v0 = K.valeurs(c, params);
    const presta = c.prestation && S.prestation(c.prestation);
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › <a href="/chantier">J'ai un chantier</a> › ${esc(c.titre)}</div>
      <h1>${esc(c.titre)}</h1><p class="chapeau">${esc(c.desc)}</p>
      <div class="assistant">
        <form class="encart" id="f-chantier" novalidate><h2>Votre chantier</h2>
          <div class="grille-champs">${c.questions.map(q => champQuestion(q, v0[q.cle])).join('')}</div>${listeDiametres()}
          <h2>Vos dates</h2>${champsDates('c', '', '')}
          <p class="discret" id="c-duree"></p>
        </form>
        <div id="c-resultat" aria-live="polite"></div>
      </div>
      ${presta ? `<div class="alerte info">Pas le temps ou pas l'habitude ? <strong>${esc(presta.nom)}</strong> par nos techniciens, dès ${euros(presta.prix)} HT ${esc(presta.unite)}, rapport remis. <a href="/prestations/${presta.id}">Demander un devis</a></div>` : ''}
      <p class="discret">Estimations indicatives, calculées avec des cadences et des consommations moyennes : l'agence les ajuste avec vous à la confirmation. Les consommables sont facturés au réel au retour.</p>
      <h2>Autres chantiers</h2><div class="services">${K.CHANTIERS.filter(x => x.id !== c.id).map(tuileChantier).join('')}</div></div>`;
    const f = document.getElementById('f-chantier'), $ = s2 => document.getElementById(s2);
    let finManuelle = false, estimation = null, periode = null;
    const lire = () => { const o = {}; c.questions.forEach(q => { const el = f.elements[q.cle]; o[q.cle] = q.type === 'case' ? el.checked : el.value; }); return o; };
    $('c-debut').value = datesChoisies ? datesChoisies.debut : premierRetrait();
    let signature = '';
    async function calculer(forcer) {
      // Même saisie que le dernier calcul (ex. « change » au départ du champ déjà calculé) : rien à refaire,
      // pour ne pas remplacer le bouton « Tout ajouter » au moment où il est cliqué
      const sig = JSON.stringify([lire(), $('c-debut').value, finManuelle ? $('c-fin').value : '']);
      if (sig === signature && !forcer) return;
      signature = sig;
      const debut = $('c-debut').value;
      const brut = K.estimer(c.id, lire());
      if (!finManuelle && debut) {
        let fin = C.ajouterJours(debut, brut.joursConseilles - 1);
        $('c-fin').value = fin;
      }
      $('c-duree').innerHTML = `Durée conseillée : <strong>${brut.joursConseilles} jour${brut.joursConseilles > 1 ? 's' : ''}</strong>${brut.cadence ? ` (≈ ${brut.cadence} ${esc(brut.unite)})` : ''}.${finManuelle ? ' <button type="button" class="btn-lien" id="c-conseil">Reprendre la durée conseillée</button>' : ''}`;
      const btn = $('c-conseil'); if (btn) btn.addEventListener('click', () => { finManuelle = false; calculer(true); });
      let x = null, err = '';
      try { C.controlerPeriode($('c-debut').value, $('c-fin').value); x = { debut: $('c-debut').value, fin: $('c-fin').value }; } catch (e) { err = e.message; }
      const jours = x ? C.ecart(x.debut, x.fin) + 1 : brut.joursConseilles;
      const e = estimation = K.estimer(c.id, lire(), jours);
      periode = x;
      const prix = x ? e.lignes.map(l => C.prixUnitaire(C.materiel(l.materiel), x.debut, x.fin).montant * l.qte) : [];
      const location = prix.reduce((a2, b2) => a2 + b2, 0);
      $('c-resultat').innerHTML = `<div class="encart"><h2>Matériel proposé</h2>
        ${e.lignes.length ? `<div class="solutions">${e.lignes.map((l, i) => { const m = C.materiel(l.materiel); return `<div class="solution">
          <a class="solution-visuel" href="/location/${m.id}">${visuel(m)}</a>
          <div><h3>${l.qte > 1 ? `${l.qte} × ` : ''}<a href="/location/${m.id}">${esc(m.nom)}</a></h3><div class="discret">${esc(l.pourquoi)}</div><span data-cdispo="${m.id}"></span></div>
          <div class="solution-prix">${x ? `<span><strong class="num">${euros(prix[i])}</strong> HT</span><span class="discret">${nbJours(x.debut, x.fin)}</span>` : `<span>dès <strong class="num">${euros(m.jour)}</strong> HT / jour</span>`}</div></div>`; }).join('')}</div>` : '<p class="discret">Aucun matériel de notre parc ne convient : appelez l\'agence.</p>'}
        ${e.conseils.map(t => `<div class="alerte info">${esc(t)}</div>`).join('')}
        ${e.consommables.length ? `<h2>Consommables à prévoir</h2>
          <table class="tableau tableau-conso"><thead><tr><th></th><th>Consommable</th><th class="d">Qté</th><th class="d">Montant HT</th></tr></thead><tbody>
          ${e.consommables.map((k, i) => `<tr><td><input type="checkbox" data-conso="${i}" checked aria-label="Prévoir ${esc(k.nom)}"></td><td>${esc(k.nom)}<br><span class="discret">${esc(k.regle)}</span></td>
            <td class="d num">${k.qte} ${esc(k.unite)}</td><td class="d num">${k.prix ? euros(k.montant) : 'sur demande'}</td></tr>`).join('')}</tbody></table>` : ''}
        <div class="calcul">
          ${x ? `<div class="ligne"><span>Location HT, ${plage(x.debut, x.fin)}</span><span class="num">${euros(location)}</span></div>` : `<span class="erreur">${esc(err || 'Choisissez les dates')}</span>`}
          ${e.consommables.length ? `<div class="ligne"><span>Consommables estimés HT <span class="discret">(au réel)</span></span><span class="num" id="c-total-conso">${euros(e.totalConso)}</span></div>` : ''}
          ${x ? `<div class="ligne total"><span>Budget estimé HT</span><span class="num" id="c-budget">${euros(location + e.totalConso)}</span></div>` : ''}
          ${pro && x ? `<div class="ligne discret"><span>Remise compte pro (${Math.round(pro.compte.remise * 100)} %) appliquée à la réservation</span><span class="num">−${euros(location * pro.compte.remise)}</span></div>` : ''}
        </div>
        <button class="btn btn-primaire btn-large" id="c-ajouter" type="button" ${x && e.lignes.length ? '' : 'disabled'}>Tout ajouter à ma réservation</button>
        <span class="discret">Vous pourrez retirer un élément ou changer les quantités dans votre réservation.</span></div>`;
      const choisis = () => e.consommables.filter((k, i) => { const cb = app.querySelector(`[data-conso="${i}"]`); return cb && cb.checked; });
      app.querySelectorAll('[data-conso]').forEach(cb => cb.addEventListener('change', () => {
        const t = choisis().reduce((a2, k) => a2 + k.montant, 0);
        $('c-total-conso').textContent = euros(t); if ($('c-budget')) $('c-budget').textContent = euros(location + t);
      }));
      $('c-ajouter').addEventListener('click', () => {
        if (!periode) return;
        retenirDates(periode.debut, periode.fin);
        e.lignes.forEach(l => ajouter({ materiel: l.materiel, qte: l.qte, debut: periode.debut, fin: periode.fin }));
        ajouterConso(choisis());
        toast(`Ajouté à votre réservation : ${e.lignes.length} matériel${e.lignes.length > 1 ? 's' : ''}${choisis().length ? ' et les consommables' : ''}`);
        $('c-ajouter').outerHTML = `<div class="grille-champs"><a class="btn btn-primaire" href="/reservation">Finaliser la réservation</a><a class="btn btn-secondaire" href="/chantier">Autre chantier</a></div>`;
      });
      if (x) {
        const libres = await Promise.all(e.lignes.map(l => dispo(l.materiel, x.debut, x.fin).then(libresSur).catch(() => null)));
        if (estimation !== e) return;
        e.lignes.forEach((l, i) => { const el = app.querySelector(`[data-cdispo="${l.materiel}"]`); if (el && libres[i] != null) el.innerHTML = libres[i] < l.qte ? `<span class="pastille complet">${libres[i] ? `${libres[i]} disponible${libres[i] > 1 ? 's' : ''} seulement` : 'Indisponible'}</span>` : pastille(libres[i], C.materiel(l.materiel).parc); });
      }
    }
    f.addEventListener('change', ev => { if (ev.target.id === 'c-fin') finManuelle = true; calculer(); });
    f.addEventListener('input', ev => { if (ev.target.inputMode === 'decimal') { clearTimeout(f.minuteur); f.minuteur = setTimeout(calculer, 350); } });
    f.addEventListener('submit', ev => ev.preventDefault());
    calculer();
  }

  /* ---------- Espace client pro ---------- */
  const moisTexte = m => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  async function espacePro() {
    document.title = 'Espace client pro — Tecniloc';
    if (!pro) {
      try { pro = await api('pro/donnees'); } catch (e) { pro = null; }
    }
    if (!pro) {
      const cl = relire(CLE_CLIENT, {});
      app.innerHTML = `<div class="conteneur" style="max-width:640px">
        <div class="fil"><a href="/">Accueil</a> › Espace client pro</div>
        <h1>Espace client pro</h1>
        <p>Vos réservations, vos remises, vos demandes et la synthèse mensuelle pour votre comptabilité. Connectez-vous avec l'adresse e-mail de votre compte et le code d'accès remis par l'agence.</p>
        <form class="encart grille-champs" id="f-pro" novalidate>
          <label class="large">E-mail du compte<input name="email" type="email" autocomplete="email" required value="${esc(cl.email || '')}"></label>
          <label class="large">Code d'accès<input name="code" autocomplete="one-time-code" placeholder="XXXX-XXXX" required></label>
          <div class="large"><button class="btn btn-primaire" type="submit">Se connecter</button></div>
        </form>
        <p class="discret">Pas encore de compte ? <a href="/compte-pro">Ouvrir un compte professionnel</a>. Code perdu ? Appelez l'agence au <a href="tel:${URGENCE.telLien}">${esc(URGENCE.tel)}</a> : nous vous en donnons un nouveau.</p></div>`;
      const f = document.getElementById('f-pro');
      f.addEventListener('submit', async e => {
        e.preventDefault();
        try {
          await api('pro/login', { email: f.elements.email.value, code: f.elements.code.value });
          pro = await api('pro/donnees');
          const lien = document.getElementById('lien-pro'); if (lien) lien.textContent = pro.compte.societe || 'Espace pro';
          espacePro();
        } catch (err) { toast(err.message, true); }
      });
      return;
    }
    const d = pro, cpt = d.compte, auj = C.aujourdhui();
    const enCours = d.reservations.filter(r => ['demande', 'confirmee', 'sortie'].includes(r.statut));
    const finies = d.reservations.filter(r => !['demande', 'confirmee', 'sortie'].includes(r.statut));
    const mesures = d.reservations.filter(r => r.statut !== 'annulee').flatMap(r => r.lignes.filter(l => l.etalonnage).map(l => ({ ...l, numero: r.numero, demandeCert: r.certificats })));
    const ligneResa = r => `<tr><td><strong>${esc(r.numero)}</strong><br><span class="statut ${r.statut}">${esc(r.libelle)}</span></td>
      <td>${r.lignes.map(l => `${l.qte > 1 ? `${l.qte} × ` : ''}${esc(l.nom)}`).join('<br>')}${r.consommables ? `<br><span class="discret">+ consommables estimés ${euros(r.consommablesEstimes)} HT</span>` : ''}</td>
      <td>${plage(r.lignes.reduce((a2, l) => (l.debut < a2 ? l.debut : a2), r.lignes[0].debut), r.lignes.reduce((a2, l) => (l.fin > a2 ? l.fin : a2), r.lignes[0].fin))}</td>
      <td>${esc(r.chantier || '')}${r.reference ? `<br><span class="discret">BC ${esc(r.reference)}</span>` : ''}</td>
      <td class="d num">${euros(r.ht)}${r.remisePro ? `<br><span class="discret">dont −${euros(r.remisePro.montant)}</span>` : ''}</td>
      <td class="d"><button type="button" class="btn btn-secondaire btn-petit" data-relouer="${esc(r.numero)}">Relouer</button>${r.annulable ? ` <a class="btn-lien" href="/suivi?numero=${encodeURIComponent(r.numero)}">Annuler</a>` : ''}</td></tr>`;
    const tableResa = l => (l.length ? `<div class="tableau-defile"><table class="tableau tableau-pro"><thead><tr><th>Réservation</th><th>Matériel</th><th>Période</th><th>Chantier</th><th class="d">HT</th><th></th></tr></thead><tbody>${l.map(ligneResa).join('')}</tbody></table></div>` : '<p class="discret">Aucune réservation.</p>');
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › Espace client pro</div>
      <div class="titre-section"><h1>${esc(cpt.societe || 'Espace client pro')}</h1><button class="btn btn-lien" type="button" id="pro-sortir">Se déconnecter</button></div>
      <div class="pro-resume">
        <div class="tarif"><small>Remise compte pro</small><strong class="num">${Math.round(cpt.remise * 100)} %</strong><small>sur toutes les locations</small></div>
        <div class="tarif"><small>Facturation</small><strong>${cpt.mensuelle ? 'Mensuelle' : 'Au retour'}</strong><small>${cpt.mensuelle ? 'paiement à 30 jours' : 'à chaque location'}</small></div>
        <div class="tarif"><small>En cours ou à venir</small><strong class="num">${enCours.length}</strong><small>réservation${enCours.length > 1 ? 's' : ''}</small></div>
      </div>
      <p class="discret">Compte ${esc(cpt.numero)} · ${esc(cpt.email)} · La remise s'applique automatiquement aux réservations faites en restant connecté. <a href="/chantier">Préparer un chantier</a> · <a href="/location">Réserver du matériel</a></p>
      <h2>En cours et à venir</h2>${tableResa(enCours)}
      <h2>Historique</h2>${tableResa(finies)}
      ${d.synthese.length ? `<div class="titre-section"><h2>Synthèse mensuelle</h2><button class="btn btn-secondaire btn-petit" type="button" id="pro-csv">Exporter (CSV)</button></div>
        <table class="tableau"><thead><tr><th>Mois de retrait</th><th class="d">Réservations</th><th class="d">Remise HT</th><th class="d">Total HT</th></tr></thead><tbody>
        ${d.synthese.map(x => `<tr><td>${esc(moisTexte(x.mois))}</td><td class="d num">${x.reservations}</td><td class="d num">${x.remise ? `−${euros(x.remise)}` : '—'}</td><td class="d num">${euros(x.ht)}</td></tr>`).join('')}</tbody></table>
        <p class="discret">Montants des réservations hors annulations ; la facture fait foi (prolongations, consommables, carburant).</p>` : ''}
      ${mesures.length ? `<h2>Appareils de mesure loués</h2><div class="tableau-defile"><table class="tableau"><thead><tr><th>Appareil</th><th>Réservation</th><th>N° de série</th><th>Certificat d'étalonnage</th></tr></thead><tbody>
        ${mesures.map(l => `<tr><td><a href="/location/${esc(l.materiel)}">${esc(l.nom)}</a><br><span class="discret">${plage(l.debut, l.fin)}</span></td><td>${esc(l.numero)}</td><td>${l.series.length ? esc(l.series.join(', ')) : '<span class="discret">indiqué au retrait</span>'}</td>
          <td>${l.certificats.length ? l.certificats.map(c => `<button type="button" class="btn btn-secondaire btn-petit" data-cert="${esc(c.id)}">Télécharger${c.serie && !l.series.length ? ` (n° ${esc(c.serie)})` : ''}</button> <span class="discret">valide jusqu'au ${esc(c.validite ? c.validite.split('-').reverse().join('/') : '—')}</span>`).join('<br>') : l.demandeCert ? 'Copie jointe au bon de location' : 'Sur demande à l\'agence'}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${d.demandes.length ? `<h2>Mes demandes</h2><table class="tableau"><thead><tr><th>Demande</th><th>Objet</th><th>Statut</th></tr></thead><tbody>
        ${d.demandes.map(x => `<tr><td>${esc(x.numero)}<br><span class="discret">${new Date(x.created_at).toLocaleDateString('fr-FR')}</span></td><td>${esc(x.libelle)}${x.objet ? `<br><span class="discret">${esc(x.objet)}</span>` : ''}</td><td>${esc(x.statutLibelle)}</td></tr>`).join('')}</tbody></table>` : ''}
      <p class="discret">Une question, une prolongation ? Appelez votre agence au <a href="tel:${URGENCE.telLien}">${esc(URGENCE.tel)}</a>.</p></div>`;
    // Certificat d'étalonnage : téléchargé avec la session pro (lien privé, jamais public)
    app.querySelectorAll('[data-cert]').forEach(b => b.addEventListener('click', async () => {
      try {
        const r = await fetch(`api/pro/documents/${b.dataset.cert}`, { credentials: 'same-origin' });
        if (!r.ok) throw new Error();
        const url = URL.createObjectURL(await r.blob());
        const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = `certificat-etalonnage-${b.dataset.cert.slice(0, 8)}.${/pdf/.test(r.headers.get('content-type') || '') ? 'pdf' : 'jpg'}`;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (e) { alert('Certificat indisponible : contactez l\'agence.'); }
    }));
    document.getElementById('pro-sortir').addEventListener('click', async () => {
      try { await api('pro/logout', {}); } catch (e) { /* session déjà fermée */ }
      pro = null; const lien = document.getElementById('lien-pro'); if (lien) lien.textContent = 'Espace pro';
      espacePro();
    });
    app.querySelectorAll('[data-relouer]').forEach(b => b.addEventListener('click', () => {
      // Mêmes matériels et quantités, même durée, dès le premier retrait possible (dates modifiables dans la réservation)
      const r = d.reservations.find(x => x.numero === b.dataset.relouer);
      let n = 0;
      r.lignes.forEach(l => {
        const m = C.materiel(l.materiel); if (!m) return;
        const debut = premierRetrait(), fin = C.ajouterJours(debut, C.ecart(l.debut, l.fin));
        ajouter({ materiel: m.id, qte: Math.min(l.qte, m.parc), debut, fin }); n++;
      });
      toast(`${n} matériel${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} au ${C.dateCourte(premierRetrait())} : changez les dates si besoin`);
      aller('/reservation');
    }));
    const csv = document.getElementById('pro-csv');
    if (csv) csv.addEventListener('click', () => {
      const q = t => `"${String(t == null ? '' : t).replace(/"/g, '""')}"`;
      const lignes = [['Réservation', 'Statut', 'Créée le', 'Matériel', 'Retrait', 'Retour', 'Chantier', 'Bon de commande', 'Remise HT', 'Total HT', 'Total TTC'].map(q).join(';'),
        ...d.reservations.map(r => [r.numero, r.libelle, r.created_at.slice(0, 10), r.lignes.map(l => `${l.qte} x ${l.nom}`).join(' / '),
          r.lignes.reduce((a2, l) => (l.debut < a2 ? l.debut : a2), r.lignes[0].debut), r.lignes.reduce((a2, l) => (l.fin > a2 ? l.fin : a2), r.lignes[0].fin),
          r.chantier, r.reference, r.remisePro ? String(r.remisePro.montant).replace('.', ',') : '0', String(r.ht).replace('.', ','), String(r.ttc).replace('.', ',')].map(q).join(';'))];
      const url = URL.createObjectURL(new Blob(['\ufeff' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      const a2 = document.createElement('a'); a2.href = url; a2.download = `tecniloc-reservations-${auj}.csv`; document.body.appendChild(a2); a2.click(); a2.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  /* ---------- Fiche matériel avec calendrier ---------- */
  function fiche(id) {
    const m = C.materiel(id);
    if (!m) { app.innerHTML = '<div class="conteneur vide-etat"><h1>Matériel introuvable</h1><a class="btn btn-secondaire" href="/location">Voir tout le matériel</a></div>'; return; }
    if (m.retire) { app.innerHTML = `<div class="conteneur vide-etat"><h1>${esc(m.nom)}</h1><p>Ce matériel n'est plus proposé à la location.</p><a class="btn btn-secondaire" href="/categorie/${esc(m.cat)}">Voir les matériels de la même catégorie</a></div>`; return; }
    document.title = `${m.nom} — Tecniloc`;
    const cat = C.categorie(m.cat);
    const etat = { debut: datesChoisies ? datesChoisies.debut : '', fin: datesChoisies ? datesChoisies.fin : '', qte: 1, mois: null, jours: {} };
    const base = (etat.debut || demain()).slice(0, 7) + '-01';
    etat.mois = base;

    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › <a href="/categorie/${cat.id}">${esc(cat.nom)}</a> › ${esc(m.nom)}</div>
      <div class="fiche">
        <div>
          <div class="fiche-visuel">${visuel(m)}${creditPhoto(m)}</div>
          <h1>${esc(m.nom)}</h1>
          <p>${esc(m.resume)}</p>
          <p class="liens-fiche"><a class="btn btn-secondaire btn-petit" href="/location/${m.id}/fiche-produit">📄 Fiche produit à imprimer</a>${m.fiche ? ` <a class="btn btn-lien" href="${esc(m.fiche)}" target="_blank" rel="noopener">Fiche technique du fabricant (PDF)</a>` : ''}${m.notice ? ` <a class="btn btn-lien" href="${esc(m.notice)}" target="_blank" rel="noopener">Notice d'utilisation (PDF)</a>` : ''}</p>
          <div class="tarifs">
            <div class="tarif"><small>Jour</small><strong class="num">${euros(m.jour)}</strong><small>HT</small></div>
            <div class="tarif"><small>Week-end</small><strong class="num">${euros(m.weekend)}</strong><small>ven. soir → lun. matin</small></div>
            <div class="tarif"><small>Semaine</small><strong class="num">${euros(m.semaine)}</strong><small>7 jours</small></div>
          </div>
          <a class="btn btn-primaire btn-large vers-resa" href="#resa" data-vers-resa>Voir les disponibilités et réserver</a>
          <p class="discret">Longue durée : ${C.texteRemises()} (<a href="/location-longue-duree">détails</a>). Caution : ${euros(m.caution)} par unité (non encaissée). ${m.parc} unité${m.parc > 1 ? 's' : ''} dans notre parc.</p>
          ${m.caces ? `<div class="alerte">${esc(m.caces)}</div>` : ''}
          ${m.note ? `<div class="alerte info">${esc(m.note)}</div>` : ''}
          ${m.formation ? `<div class="alerte info">${esc(m.formation)}</div>` : ''}
          ${m.cat === 'chaufferie' ? `<div class="alerte"><strong>Chaudière en panne ?</strong> <a href="/urgence-chauffage">Demande d'urgence</a> : rappel prioritaire, livraison et mise en service par nos techniciens.</div>` : ''}
          ${(kitsAvec => kitsAvec.length ? `<p class="kits-lies">Existe en kit : ${kitsAvec.map(k => `<a href="/kits/${k.id}">${esc(k.nom)}</a>`).join(' · ')}</p>` : '')(B.KITS.filter(k => k.lignes.some(l => l.materiel === m.id)))}
          ${detailsTechniques(m)}
          ${galerie(m)}
          ${m.porteEngin ? `<p class="discret">Livraison par camion porte-engin : supplément de ${euros(C.PORTE_ENGIN)} HT.</p>` : ''}
          ${window.Pages.blocVitrine(vitrine, { materiel: m.id, max: 3, titre: 'Utilisé sur ces chantiers', seulRefs: true })}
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
      $('ajouter').outerHTML = `<div class="grille-champs"><a class="btn btn-primaire" href="/reservation">Finaliser la réservation</a><a class="btn btn-secondaire" href="/location">Ajouter du matériel</a></div>`;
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
      ${parent ? `<p class="discret">S'utilise avec : <a href="/location/${parent.id}">${esc(parent.nom)}</a>.</p>` : ''}
      <h2>Plage d'utilisation</h2>
      <ul class="liste-caracs">${m.plage.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <h2>Caractéristiques</h2>
      <ul class="liste-caracs">${m.caracs.filter(c => !c.startsWith('Caractéristiques types')).map(c => `<li>${esc(c)}</li>`).join('')}${m.poids ? `<li>Poids : ${poidsTexte(m.poids)}</li>` : ''}${m.ref ? `<li>Référence fabricant : ${esc(m.ref)}</li>` : ''}</ul>
      <h2>Fourni avec</h2>
      <ul class="liste-caracs">${m.inclus.length ? m.inclus.map(c => `<li>${esc(c)}</li>`).join('') : '<li>Matériel seul</li>'}</ul>
      ${m.etalonnage ? `<h2>Étalonnage et traçabilité</h2><ul class="liste-caracs">${C.etalonnageLignes(m).map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      ${lies.length ? `<h2>Accessoires à louer avec</h2><ul class="liste-caracs">${lies.map(x => `<li><a href="/location/${x.id}">${esc(x.nom)}</a> — ${euros(x.jour)} HT / jour</li>`).join('')}</ul>` : ''}
      <h2>Consommables et options</h2>
      ${tableConso(m)}`;
  }
  function ficheProduit(id) {
    const m = C.materiel(id);
    if (!m) { aller('/location'); return; }
    document.title = `Fiche produit — ${m.nom} — Tecniloc`;
    app.innerHTML = `<div class="conteneur fiche-produit">
      <div class="barre-fiche no-print"><a class="btn btn-lien" href="/location/${m.id}">‹ Retour au matériel</a><button class="btn btn-primaire btn-petit" type="button" id="imprimer">Imprimer / enregistrer en PDF</button></div>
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
          ${C.REMISES_LONGUES.map(r => `<tr><td>Dès ${esc(r.nom)}</td><td class="d num">−${Math.round(r.taux * 100)} %</td></tr>`).join('')}
          <tr><td>Caution (non encaissée)</td><td class="d num">${euros(m.caution)}</td></tr>
          <tr><td>Garantie casse-vol (facultative)</td><td class="d">${C.ASSURANCE * 100} % du montant de la location</td></tr>
        </tbody></table>
        ${m.caces ? `<div class="alerte">${esc(m.caces)}</div>` : ''}${m.note ? `<div class="alerte info">${esc(m.note)}</div>` : ''}${m.formation ? `<div class="alerte info">${esc(m.formation)}</div>` : ''}
        ${detailsTechniques(m)}
        ${galerie(m)}
        <footer class="feuille-pied">${m.fiche ? `Fiche technique du fabricant : <a href="${esc(m.fiche)}" target="_blank" rel="noopener">${esc(m.fiche.replace(/^https?:\/\//, '').slice(0, 70))}…</a><br>` : ''}
          Tecniloc · un service de TECNITUB SARL · 251 rue du Ruisseau d'Aumas, 07430 Davézieux · 04 75 32 42 31 · Prix hors taxes, susceptibles d'évoluer.</footer>
      </article>
      <p class="no-print"><a class="btn btn-primaire" href="/location/${m.id}">Réserver ce matériel</a></p>
    </div>`;
    document.getElementById('imprimer').addEventListener('click', () => window.print());
  }

  /* ---------- Réservation ---------- */
  function reserver() {
    document.title = 'Ma réservation — Tecniloc';
    if (!panier.length) {
      app.innerHTML = `<div class="conteneur vide-etat"><h1>Votre réservation est vide</h1><p>Choisissez du matériel et vos dates sur sa fiche.</p><a class="btn btn-primaire" href="/location">Voir le matériel</a></div>`;
      return;
    }
    const cl = { ...relire(CLE_CLIENT, {}), ...(pro ? { email: pro.compte.email, societe: pro.compte.societe || relire(CLE_CLIENT, {}).societe } : {}) };
    const v = k => esc(cl[k] || '');
    app.innerHTML = `<div class="conteneur">
      <div class="fil"><a href="/">Accueil</a> › Réservation</div>
      <h1>Ma réservation</h1>
      ${pro ? `<div class="alerte info">Connecté au compte pro <strong>${esc(pro.compte.societe || pro.compte.email)}</strong> : remise de ${Math.round(pro.compte.remise * 100)} % appliquée à l'envoi. <a href="/espace-pro">Espace pro</a></div>` : ''}
      <form class="reserver" id="f-resa" novalidate>
        <div>
          <div class="lignes" id="lignes"></div>
          <a class="btn-lien" href="/location">+ Ajouter du matériel</a>
          <div class="encart" id="encart-conso" hidden></div>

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
              <label class="large">E-mail<input name="email" type="email" autocomplete="email" required value="${v('email')}"${pro ? ' readonly' : ''}><span class="discret">${pro ? 'Adresse du compte pro connecté.' : 'Compte professionnel : <a href="/espace-pro">connectez-vous à votre espace pro</a> avant d\'envoyer pour bénéficier de votre remise. <a href="/compte-pro">Ouvrir un compte</a>'}</span></label>
              <label>Chantier <span class="discret">(facultatif)</span><input name="chantier" value=""></label>
              <label>N° de bon de commande <span class="discret">(facultatif)</span><input name="reference" value=""></label>
              <label class="large">Message <span class="discret">(facultatif)</span><textarea name="message" placeholder="Accès au chantier, accessoires supplémentaires…"></textarea></label>
              <label class="case large" id="case-certificats" hidden><input type="checkbox" name="certificats"><span><strong>Mesures pour un rapport</strong> (bureau de contrôle, diagnostic) : joindre la copie des certificats d'étalonnage, avec les numéros de série et dates de validité.</span></label>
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
          <a class="picto${m.photo ? ' a-photo' : ''}" href="/location/${m.id}">${m.photo ? imgPhoto(m) : P.html(m.picto || m.id, m.nom)}</a>
          <div><h3>${esc(m.nom)}</h3>
            <div class="discret">${plage(l.debut, l.fin)} · ${nbJours(l.debut, l.fin)}${p ? ` · ${esc(p.formule)}` : ''}</div>
            ${err ? `<div class="erreur">${esc(err)} : <a href="/location/${m.id}">changer les dates</a></div>` : ''}
            ${indispos.has(k) ? `<div class="erreur">Plus assez d'unités libres : <a href="/location/${m.id}">changer les dates</a></div>` : ''}
            <div class="qte"><button type="button" data-i="${i}" data-d="-1" aria-label="Moins">−</button><output>${l.qte}</output><button type="button" data-i="${i}" data-d="1" aria-label="Plus">+</button>
              <button type="button" class="btn-lien" data-retirer="${i}">Retirer</button></div>
          </div>
          <div class="montant num">${p ? euros(p.montant * l.qte) : '—'}</div>
        </div>`;
      }).join('');
    }
    function dessinerConso() {
      consoValides(); stocker(CLE_CONSO, consoPanier);
      const e = document.getElementById('encart-conso');
      e.hidden = !consoPanier.length;
      if (!consoPanier.length) return;
      const l = K.controler(consoPanier, panier);
      e.innerHTML = `<h2>Consommables à préparer</h2><p class="discret">Estimés avec l'assistant chantier : l'agence les prépare avec le matériel et les facture au réel au retour (hors total de la location).</p>
        <table class="tableau tableau-conso"><tbody>${l.map((x, i) => `<tr><td>${esc(x.nom)}</td><td class="d num">${x.qte} ${esc(x.unite)}</td><td class="d num">${x.prix ? euros(x.montant) : 'sur demande'}</td><td class="d"><button type="button" class="btn-lien" data-retirer-conso="${i}">Retirer</button></td></tr>`).join('')}
        <tr><td colspan="2"><strong>Estimation HT</strong></td><td class="d num"><strong>${euros(K.totalConso(l))}</strong></td><td></td></tr></tbody></table>`;
    }
    function recap() {
      const z = zone();
      document.getElementById('adresse-chantier').hidden = z === 'agence';
      document.getElementById('info-agence').hidden = z !== 'agence';
      document.getElementById('case-attestation').hidden = val('assurance');
      document.getElementById('case-certificats').hidden = !panier.some(l => C.materiel(l.materiel) && C.materiel(l.materiel).etalonnage);
      let t, err = '';
      const remisePro = pro && val('email').trim().toLowerCase() === pro.compte.email ? pro.compte.remise : 0;
      try { t = C.totaliser(panier, { livraison: z, assurance: val('assurance'), remisePro }); } catch (e) { err = e.message; }
      document.getElementById('recap').innerHTML = t ? `
        <h2>Récapitulatif</h2>
        <div class="calcul">
          ${t.remisePro ? `<div class="ligne"><span>Location (${panier.reduce((s, l) => s + l.qte, 0)} matériel${panier.length > 1 ? 's' : ''})</span><span class="num">${euros(t.brut)}</span></div>
          <div class="ligne"><span>Remise compte pro (${Math.round(t.remisePro.taux * 100)} %)</span><span class="num">−${euros(t.remisePro.montant)}</span></div>`
          : `<div class="ligne"><span>Location (${panier.reduce((s, l) => s + l.qte, 0)} matériel${panier.length > 1 ? 's' : ''})</span><span class="num">${euros(t.location)}</span></div>`}
          <div class="ligne"><span>${z === 'agence' ? 'Retrait à l\'agence' : 'Livraison et reprise'}</span><span class="num">${t.livraison.prix ? euros(t.livraison.prix) : 'Gratuit'}</span></div>
          ${t.porteEngin ? `<div class="ligne"><span>Porte-engin</span><span class="num">${euros(t.porteEngin)}</span></div>` : ''}
          ${t.assurance ? `<div class="ligne"><span>Garantie casse-vol</span><span class="num">${euros(t.montantAssurance)}</span></div>` : ''}
          <div class="ligne total"><span>Total HT</span><span class="num">${euros(t.ht)}</span></div>
          <div class="ligne"><span>TVA 20 %</span><span class="num">${euros(t.tva)}</span></div>
          <div class="ligne"><strong>Total TTC</strong><strong class="num">${euros(t.ttc)}</strong></div>
          <div class="ligne discret"><span>Caution (non encaissée)</span><span class="num">${euros(t.caution)}</span></div>
          ${consoPanier.length ? `<div class="ligne discret"><span>Consommables estimés, au réel</span><span class="num">≈ ${euros(K.totalConso(K.controler(consoPanier, panier)))} HT</span></div>` : ''}
        </div>
        <label class="case"><input type="checkbox" name="cgl" form="f-resa"><span>J'accepte les <a href="/conditions" target="_blank">conditions générales de location</a>.</span></label>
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
      const b = e.target.closest('[data-i]'), r = e.target.closest('[data-retirer]'), rc = e.target.closest('[data-retirer-conso]');
      if (rc) { const x = K.controler(consoPanier, panier)[+rc.dataset.retirerConso]; consoPanier = consoPanier.filter(y => !(y.materiel === x.materiel && y.nom === x.nom)); dessinerConso(); recap(); return; }
      if (b) { const l = panier[+b.dataset.i]; l.qte = Math.max(1, Math.min(C.materiel(l.materiel).parc, l.qte + +b.dataset.d)); }
      else if (r) panier.splice(+r.dataset.retirer, 1);
      else return;
      majPanier();
      if (!panier.length) return reserver();
      dessinerLignes(); dessinerConso(); recap(); verifier();
    });
    f.addEventListener('change', e => { if (['zone', 'assurance'].includes(e.target.name)) recap(); memoriser(); });
    f.addEventListener('input', e => { memoriser(); if (e.target.name === 'email' && pro) recap(); });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('envoyer');
      btn.disabled = true; btn.textContent = 'Envoi…';
      try {
        const r = await api('reservations', {
          lignes: panier, consommables: K.controler(consoPanier, panier).map(x => ({ materiel: x.materiel, nom: x.nom, qte: x.qte })), assurance: val('assurance'), attestation: val('attestation'), certificats: val('certificats') && !document.getElementById('case-certificats').hidden, cgl: val('cgl'),
          livraison: { zone: zone(), adresse: val('adresse'), cp: val('cp'), ville: val('ville'), contact: val('contact'), creneau: val('creneau') },
          client: { societe: val('societe'), siret: val('siret'), nom: val('nom'), tel: val('tel'), email: val('email') },
          chantier: val('chantier'), reference: val('reference'), message: val('message'),
        });
        stocker(CLE_DERNIERE, { ...r, email: val('email') });
        panier = []; majPanier(); cacheDispo.clear(); consoPanier = []; stocker(CLE_CONSO, []);
        if (pro) api('pro/donnees').then(x => { pro = x; }).catch(() => {});
        aller(`/confirmation/${r.numero}`);
      } catch (err) {
        toast(err.message, true);
        btn.disabled = false; btn.textContent = 'Envoyer la demande';
        cacheDispo.clear(); verifier();
      }
    });
    dessinerLignes(); dessinerConso(); recap(); verifier();
  }

  /* ---------- Confirmation et suivi ---------- */
  function detailReservation(r) {
    return `<table class="tableau"><thead><tr><th>Matériel</th><th>Période</th><th class="d">Montant HT</th></tr></thead><tbody>
      ${r.lignes.map(l => `<tr><td>${l.qte > 1 ? `${l.qte} × ` : ''}${esc(l.nom)}</td><td>${plage(l.debut, l.fin)}<br><span class="discret">${nbJours(l.debut, l.fin)}</span></td><td class="d num">${euros(l.montant)}</td></tr>`).join('')}
      ${r.remisePro ? `<tr><td colspan="2">Remise compte professionnel (${Math.round(r.remisePro.taux * 100)} %)</td><td class="d num">−${euros(r.remisePro.montant)}</td></tr>` : ''}
      <tr><td colspan="2">${esc(r.livraison.nom)}${r.livraison.ville ? ` — ${esc(r.livraison.ville)}` : ''}</td><td></td></tr>
      <tr><td colspan="2"><strong>Total TTC</strong> <span class="discret">(${euros(r.ht)} HT)</span></td><td class="d num"><strong>${euros(r.ttc)}</strong></td></tr>
      <tr><td colspan="2" class="discret">Caution non encaissée</td><td class="d num discret">${euros(r.caution)}</td></tr>
      ${r.consommables ? `<tr><td colspan="2" class="discret">Consommables préparés, facturés au réel : ${r.consommables.map(x => `${x.qte} ${esc(x.unite)} ${esc(x.nom)}`).join(', ')}</td><td class="d num discret">≈ ${euros(r.consommablesEstimes)}</td></tr>` : ''}
      </tbody></table>`;
  }
  function confirmation(numero) {
    const r = relire(CLE_DERNIERE, null);
    document.title = 'Demande envoyée — Tecniloc';
    if (!r || r.numero !== numero) { aller('/suivi'); return; }
    app.innerHTML = `<div class="conteneur"><div class="carte-confirm">
      <div class="coche" aria-hidden="true">✓</div>
      <h1>Demande de réservation envoyée</h1>
      <p>Numéro <strong>${esc(r.numero)}</strong>. Le matériel est bloqué pour vous ; l'agence vous confirme la réservation sous 2 h ouvrées à <strong>${esc(r.email)}</strong>.</p>
      ${detailReservation(r)}
      <p class="discret">Le jour du retrait : pièce d'identité, caution par empreinte bancaire ou chèque${r.lignes.some(l => C.materiel(l.materiel) && C.materiel(l.materiel).caces) ? ', et les autorisations demandées sur la fiche du matériel' : ''}.</p>
      <p><a class="btn btn-secondaire" href="/suivi?numero=${encodeURIComponent(r.numero)}">Suivre ma réservation</a> <a class="btn btn-lien" href="/location">Louer autre chose</a></p>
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
      <p><strong>Semaine</strong> : 7 jours consécutifs. Au-delà, chaque semaine complète est au tarif semaine et les jours restants au tarif jour, sans jamais dépasser le prix d'une semaine.</p>
      <p><strong>Longue durée</strong> : ${C.texteRemises()}, jusqu'à ${C.DUREE_MAX} jours en ligne (au-delà, sur devis). <a href="/location-longue-duree">Location longue durée</a>.</p>
      <p><strong>Compte professionnel</strong> : remise sur toutes vos locations et facture mensuelle. <a href="/compte-pro">Ouvrir un compte</a>.</p>
      <h2>Livraison sur chantier</h2>
      <p>${C.LIVRAISONS.filter(z => z.prix).map(z => `${esc(z.nom)} : ${euros(z.prix)} HT`).join(' ; ')}, aller et retour compris. Supplément porte-engin pour les engins lourds (gerbeur, chaufferies…) : ${euros(C.PORTE_ENGIN)} HT.</p>
      <h2>Caution et assurance</h2>
      <p>Une caution est demandée au retrait (empreinte bancaire ou chèque) ; elle n'est pas encaissée et vous est rendue au retour du matériel en bon état. Avec la <strong>garantie casse-vol</strong> (${C.ASSURANCE * 100} % du montant de la location), votre franchise en cas de casse ou de vol est limitée à 10 % de la valeur à neuf. Sans elle, apportez l'attestation de votre assurance.</p>
      <h2>Au retrait</h2>
      <p>Pièce d'identité, et pour certains matériels une autorisation de conduite (CACES R485 pour le gerbeur) ou l'attestation de capacité fluides frigorigènes. Le matériel est contrôlé devant vous et sa prise en main vous est expliquée.</p>
      <h2>Prolonger, annuler</h2>
      <p>Prolongation sur simple appel, selon les disponibilités. Annulation gratuite en ligne jusqu'à la veille du retrait (rubrique « Ma réservation »).</p>
      <p><a class="btn btn-primaire" href="/location">Voir le matériel</a></p></div>`;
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
  chargerCommun();
})();
