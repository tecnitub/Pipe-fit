  // ---------- Confort : fichiers récents, panneau repliable, mode simple, raccourcis clavier ----------

  // ----- Fichiers récents (copie gardée sur ce PC, rouvrable en un clic) -----
  const dateCourte = t => {
    const d = new Date(t), auj = new Date();
    const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === auj.toDateString()) return `aujourd'hui ${h}`;
    if (d.toDateString() === new Date(auj - 864e5).toDateString()) return `hier ${h}`;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === auj.getFullYear() ? undefined : 'numeric' });
  };
  async function noterRecent(f, pages) {
    try {
      let vignette = '';
      if (pages && pages[0]) {
        const c = document.createElement('canvas');
        const d = dims(pages[0]);
        await rendrePage(pages[0], c, d.h > d.l ? 90 * d.l / d.h : 90, 1);
        vignette = c.toDataURL('image/jpeg', 0.7);
        c.width = c.height = 0;
      }
      await Stockage.ajouterRecent({ id: nouvelId('r'), nom: f.name, type: f.type, taille: f.size, date: Date.now(), pages: pages ? pages.length : null, vignette, octets: new Uint8Array(await f.arrayBuffer()) });
      afficherRecents();
    } catch (e) { console.warn('Récents : non enregistré', e); }
  }
  async function rouvrirRecent(id) {
    let r;
    try { r = await Stockage.lireRecent(id); } catch { r = null; }
    if (!r) { note('Ce fichier n\'est plus dans la liste.', 'erreur'); afficherRecents(); return; }
    $('#menu-projet').hidden = true;
    await importer([new File([r.octets], r.nom, { type: r.type || '' })]);
  }
  async function afficherRecents() {
    let liste = [];
    try { liste = await Stockage.listerRecents(); } catch { /* stockage indisponible */ }
    $('#recents').hidden = !liste.length;
    document.querySelector('.liste-fonctions').hidden = liste.length > 0;
    $('#recents-liste').replaceChildren(...liste.map(r => {
      const b = document.createElement('div');
      b.className = 'recent';
      b.tabIndex = 0;
      b.title = `Rouvrir « ${r.nom} »`;
      b.innerHTML = '<div class="recent-vg"></div><div class="recent-infos"><b></b><span></span></div><button class="recent-retirer" title="Retirer de la liste" data-ico="retirer"></button>';
      if (r.vignette) b.querySelector('.recent-vg').appendChild(Object.assign(new Image(), { src: r.vignette, alt: '' }));
      else b.querySelector('.recent-vg').textContent = /\.atelierpdf$/i.test(r.nom) ? 'Projet' : 'PDF';
      b.querySelector('b').textContent = r.nom.replace(/\.(pdf|atelierpdf)$/i, '');
      b.querySelector('span').textContent = [dateCourte(r.date), r.pages ? `${r.pages} p.` : /\.atelierpdf$/i.test(r.nom) ? 'projet' : '', r.taille < 1048576 ? `${Math.max(1, Math.round(r.taille / 1024))} Ko` : `${(r.taille / 1048576).toFixed(1).replace('.', ',')} Mo`].filter(Boolean).join(' · ');
      b.onclick = ev => { if (!ev.target.closest('.recent-retirer')) rouvrirRecent(r.id); };
      b.onkeydown = ev => { if (ev.key === 'Enter') rouvrirRecent(r.id); };
      b.querySelector('.recent-retirer').onclick = async () => { await Stockage.retirerRecent(r.id); afficherRecents(); };
      return b;
    }));
    poserIcones($('#recents-liste'));
    // Menu Projet : les 6 derniers
    $('#menu-recents').replaceChildren(...(liste.length ? [Object.assign(document.createElement('p'), { className: 'aide', textContent: 'Récemment ouverts' })] : []),
      ...liste.slice(0, 6).map(r => { const b = document.createElement('button'); b.textContent = `${r.nom}  ·  ${dateCourte(r.date)}`; b.onclick = () => rouvrirRecent(r.id); return b; }));
  }
  $('#recents-vider').onclick = async () => {
    if (!confirm('Vider la liste des fichiers récents (et les copies gardées sur ce PC) ?')) return;
    await Stockage.viderRecents();
    afficherRecents();
  };
  afficherRecents();

  // ----- Panneau des réglages repliable -----
  const cote = $('#cote');
  function replierCote(replie) {
    cote.classList.toggle('repliee', replie);
    $('#b-replier').title = replie ? 'Afficher les réglages du PDF (titre, sommaire, numérotation, filigrane…)' : 'Masquer les réglages du PDF (plus de place pour les pages)';
    $('#b-replier').dataset.ico = replie ? 'suiv' : 'prec';
    $('#b-replier').querySelector('svg')?.remove();
    poserIcones(cote);
    $('#b-replier .lib').textContent = replie ? 'Réglages' : 'Masquer les réglages';
    try { localStorage.setItem('atelierpdf.cote', replie ? 'repliee' : ''); } catch { /* rien */ }
  }
  $('#b-replier').onclick = () => replierCote(!cote.classList.contains('repliee'));
  try { if (localStorage.getItem('atelierpdf.cote') === 'repliee') replierCote(true); } catch { /* rien */ }

  // ----- Mode simple : seulement les fonctions courantes -----
  function modeSimple(actif) {
    document.body.classList.toggle('mode-simple', actif);
    $('#mode-simple').checked = actif;
    // Outil avancé choisi : retour à la sélection
    if (actif && document.querySelector(`#ed-outils [data-outil="${ed.outil}"][data-avance]`)) choisirOutil('selection');
    try { localStorage.setItem('atelierpdf.simple', actif ? '1' : ''); } catch { /* rien */ }
  }
  $('#mode-simple').addEventListener('change', () => {
    modeSimple($('#mode-simple').checked);
    note($('#mode-simple').checked ? 'Mode simple : seules les fonctions courantes sont affichées. Décochez « Mode simple » (en haut à droite) pour tout retrouver.' : 'Toutes les fonctions sont affichées.', 'ok');
  });
  try { modeSimple(localStorage.getItem('atelierpdf.simple') === '1'); } catch { /* rien */ }

  // ----- Raccourcis clavier : lettres des outils personnalisables -----
  const RACCOURCIS_DEFAUT = { selection: 'v', texte: 't', bulle: 'b', ligne: 'l', fleche: 'f', cadre: 'r', ellipse: 'e', crayon: 'c', surligne: 's', masque: 'm',
    caviarde: 'x', image: 'i', copiezone: 'k', zone: 'd', compte: 'n', editertexte: '', tampon: '', cote: '', longueur: '', surface: '', angle: '' };
  let raccourcis = { ...RACCOURCIS_DEFAUT };
  try { Object.assign(raccourcis, JSON.parse(localStorage.getItem('atelierpdf.raccourcis') || '{}')); } catch { /* rien */ }
  // Lettre -> outil (utilisé par les raccourcis de l'éditeur)
  function outilsParTouche() { const m = {}; for (const [o, t] of Object.entries(raccourcis)) if (t) m[t] = o; return m; }
  const nomOutil = o => (document.querySelector(`#ed-outils [data-outil="${o}"] .lib, #ed-outils [data-outil-menu="${o}"] .lib`)?.textContent || o);
  // Infobulles des outils : « (lettre) » à jour
  function majInfobullesOutils() {
    document.querySelectorAll('#ed-outils [data-outil], #ed-outils [data-outil-menu]').forEach(b => {
      const o = b.dataset.outil || b.dataset.outilMenu;
      const base = (b.dataset.titreBase ??= b.title.replace(/\s*\(([A-Z])\)/g, ''));
      b.title = raccourcis[o] ? `${base} (${raccourcis[o].toUpperCase()})` : base;
    });
  }
  const FIXES = [
    ['Partout', [['Ctrl+O', 'Ajouter des fichiers'], ['Ctrl+S', 'Enregistrer le PDF'], ['Ctrl+P', 'Imprimer'], ['Ctrl+F', 'Rechercher'], ['F3', 'Résultat suivant'], ['F1', 'Aide « Comment faire ? »']]],
    ['Pages (grille)', [['Ctrl+Z / Ctrl+Y', 'Annuler / rétablir'], ['Ctrl+A', 'Tout sélectionner'], ['Ctrl+D', 'Dupliquer'], ['Suppr', 'Supprimer'], ['R / Maj+R', 'Pivoter à droite / à gauche'], ['Entrée', 'Ouvrir la page en grand'], ['Clic droit', 'Actions de la page']]],
    ['Dans la page', [['Échap', 'Terminer / revenir à la sélection'], ['Ctrl+Z', 'Annuler'], ['Ctrl+C / Ctrl+V', 'Copier / coller (aussi vers une autre page)'], ['Ctrl+D', 'Dupliquer l\'élément'], ['Suppr', 'Supprimer l\'élément'],
      ['Flèches (Maj : ×10)', 'Déplacer l\'élément'], ['Ctrl + molette, Ctrl +/−', 'Zoom'], ['Ctrl+0', 'Page entière'], ['Espace + glisser', 'Se déplacer dans la page'], ['Page préc. / suiv.', 'Changer de page'], ['Entrée, double-clic', 'Finir une longueur ou une surface']]],
  ];
  function afficherRaccourcis() {
    const lignes = (titre, items) => `<h3>${titre}</h3><table>${items.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('')}</table>`;
    const outils = Object.keys(RACCOURCIS_DEFAUT).filter(o => document.querySelector(`#ed-outils [data-outil="${o}"], #ed-outils [data-outil-menu="${o}"]`));
    $('#raccourcis-liste').innerHTML = `<div class="raccourcis-col"><h3>Outils de la page (lettre modifiable)</h3><table>${outils.map(o => `<tr><td><input class="touche" maxlength="1" data-outil="${o}" value="${(raccourcis[o] || '').toUpperCase()}" aria-label="Lettre de l'outil ${nomOutil(o)}"></td><td>${nomOutil(o)}</td></tr>`).join('')}</table></div>
      <div class="raccourcis-col">${FIXES.map(([t, i]) => lignes(t, i)).join('')}</div>`;
    $('#raccourcis-liste').querySelectorAll('input.touche').forEach(inp => {
      inp.addEventListener('focus', () => inp.select());
      inp.addEventListener('input', () => {
        const v = inp.value.toLowerCase().replace(/[^a-z0-9]/g, '');
        // Lettres réservées aux pages et à la grille : aucune ; une lettre déjà prise est retirée de l'autre outil
        const autre = Object.keys(raccourcis).find(o => o !== inp.dataset.outil && raccourcis[o] === v && v);
        if (autre) { raccourcis[autre] = ''; const i2 = $('#raccourcis-liste').querySelector(`input[data-outil="${autre}"]`); if (i2) i2.value = ''; note(`« ${v.toUpperCase()} » était la lettre de « ${nomOutil(autre)} » : retirée de cet outil.`); }
        raccourcis[inp.dataset.outil] = v;
        inp.value = v.toUpperCase();
        try { localStorage.setItem('atelierpdf.raccourcis', JSON.stringify(raccourcis)); } catch { /* rien */ }
        majInfobullesOutils();
      });
    });
  }
  function ouvrirRaccourcis() { $('#aide').hidden = true; afficherRaccourcis(); $('#dlg-raccourcis').hidden = false; }
  $('#aide-raccourcis').onclick = ouvrirRaccourcis;
  $('#raccourcis-fermer').onclick = () => { $('#dlg-raccourcis').hidden = true; };
  $('#raccourcis-defaut').onclick = () => { raccourcis = { ...RACCOURCIS_DEFAUT }; try { localStorage.removeItem('atelierpdf.raccourcis'); } catch { /* rien */ } afficherRaccourcis(); majInfobullesOutils(); };
  majInfobullesOutils();
