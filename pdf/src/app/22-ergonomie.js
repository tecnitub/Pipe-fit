  // ---------- Ergonomie : barre de réglages contextuelle, conseils, menus du clic droit ----------

  // Barre de réglages : seuls ceux qui servent à l'outil choisi ou à l'élément sélectionné sont affichés
  function majBarreContexte() {
    const e = ed.elements[ed.choisi];
    const type = e ? e.type : ed.outil;
    let visibles = 0;
    document.querySelectorAll('.ed-barre [data-pour]').forEach(n => {
      const pour = n.dataset.pour.split(' ');
      const ok = pour.includes(type) || (e && pour.includes('element'));
      n.hidden = !ok;
      if (ok && n.closest('.groupe-outils') === $('#ed-vide').parentElement) visibles++;
    });
    $('#ed-vide').hidden = visibles > 0 || !$('#ed-metre').hidden || !$('#ed-police-zone').hidden || !$('#ed-memoriser').hidden;
    $('#ed-annuler').disabled = !ed.hist.length;
    majConseil(type, !!e);
  }

  // Conseil de la ligne du bas : ce que fait l'outil choisi, en une phrase
  const CONSEILS = {
    selection: 'Cliquez sur un élément ajouté pour le choisir, glissez-le pour le déplacer · clic droit : plus d\'actions · Ctrl+molette : zoom.',
    editertexte: 'Cliquez sur une ligne du PDF pour la corriger (Maj+clic : tout le paragraphe) · police, taille et couleur d\'origine reprises.',
    texte: 'Cliquez sur la page à l\'endroit voulu puis écrivez · Échap : terminer.',
    bulle: 'Tracez la bulle (ou cliquez sur le point à commenter), puis écrivez · le point orange règle la pointe.',
    ligne: 'Glissez pour tracer · Maj : horizontal, vertical ou 45°.', fleche: 'Glissez de la queue vers la pointe · Maj : horizontale, verticale ou 45°.',
    cadre: 'Glissez pour tracer le cadre.', ellipse: 'Glissez pour tracer le cercle ou l\'ellipse.', crayon: 'Dessinez à main levée en gardant le bouton appuyé.',
    surligne: 'Glissez sur le texte à surligner.', masque: 'Glissez sur la zone à blanchir (le contenu reste dans le fichier : pour supprimer, Caviarder).',
    copiezone: 'Encadrez la partie à copier : la copie se fait glisser · Ctrl+C / Ctrl+V pour la coller sur une autre page.',
    zone: 'Encadrez la partie à déplacer, puis faites-la glisser · sa place d\'origine devient blanche.',
    caviarde: 'Glissez sur l\'information à supprimer définitivement · « Caviarder mot » la cherche dans tout le dossier.',
    image: 'Choisissez l\'image, puis cliquez sur la page · Ctrl+V colle une image copiée.',
    tampon: 'Choisissez le tampon dans la liste, puis cliquez sur la page (ou glissez pour lui donner sa taille).',
    cote: 'Glissez d\'un point à l\'autre · les points s\'accrochent aux traits du plan (Alt : sans) · réglez d\'abord l\'échelle.',
    longueur: 'Un clic par point, double-clic (ou Entrée) pour finir · choisissez le réseau et le diamètre avant de tracer.',
    surface: 'Un clic par sommet, double-clic (ou Entrée) pour finir.', angle: 'Un clic sur un côté, un sur le sommet, un sur l\'autre côté.',
    compte: 'Écrivez le symbole, puis un clic sur chacun sur le plan · clic sur un repère numéroté pour le retirer.',
    etalonner: 'Tracez un trait sur une cote connue du plan, puis tapez sa longueur réelle.', zoneEchelle: 'Tracez le cadre du détail qui est à une autre échelle.',
  };
  function majConseil(type, element) {
    const t = element
      ? 'Glissez l\'élément pour le déplacer · poignées : taille · Suppr : supprimer · Ctrl+D : dupliquer · Ctrl+C / Ctrl+V : copier vers une autre page · clic droit : plus d\'actions.'
      : CONSEILS[type] || CONSEILS.selection;
    if ($('#ed-conseil').textContent !== t) $('#ed-conseil').textContent = t;
  }
  $('#ed-annuler').addEventListener('click', () => { edAnnuler(); majBarreContexte(); });

  // ----- Menu du clic droit -----
  const menuCtx = document.createElement('div');
  menuCtx.className = 'menu-contexte';
  menuCtx.hidden = true;
  document.body.appendChild(menuCtx);
  const fermerMenu = () => { menuCtx.hidden = true; };
  function ouvrirMenu(ev, items) {
    ev.preventDefault();
    menuCtx.replaceChildren(...items.filter(Boolean).map(it => {
      if (it === '-') return Object.assign(document.createElement('hr'), {});
      const b = document.createElement('button');
      b.dataset.ico = it.ico || '';
      b.innerHTML = `<span class="lib"></span>${it.touche ? `<kbd>${it.touche}</kbd>` : ''}`;
      b.querySelector('.lib').textContent = it.lib;
      b.disabled = !!it.desactive;
      if (it.danger) b.classList.add('danger');
      b.onclick = () => { fermerMenu(); it.action(); };
      return b;
    }));
    poserIcones(menuCtx);
    menuCtx.hidden = false;
    const r = menuCtx.getBoundingClientRect();
    menuCtx.style.left = `${Math.min(ev.clientX, innerWidth - r.width - 6)}px`;
    menuCtx.style.top = `${Math.min(ev.clientY, innerHeight - r.height - 6)}px`;
    menuCtx.querySelector('button:not(:disabled)')?.focus();
  }
  document.addEventListener('pointerdown', ev => { if (!menuCtx.hidden && !menuCtx.contains(ev.target)) fermerMenu(); }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !menuCtx.hidden) { ev.stopPropagation(); fermerMenu(); } }, true);
  window.addEventListener('blur', fermerMenu);
  window.addEventListener('resize', fermerMenu);

  // Pages de la grille
  $('#grille').addEventListener('contextmenu', ev => {
    const c = ev.target.closest('.carte');
    if (!c) return;
    const id = c.dataset.id;
    if (!etat.selection.has(id)) { etat.selection = new Set([id]); etat.ancre = id; rafraichir(); }
    const ids = new Set(etat.selection), n = ids.size, pl = n > 1 ? `les ${n} pages` : 'la page';
    ouvrirMenu(ev, [
      { lib: 'Ouvrir en grand', ico: 'loupe', touche: 'Double-clic', action: () => ouvrirEditeur(id) },
      '-',
      { lib: 'Pivoter à gauche', ico: 'pivoter-g', touche: 'Maj+R', action: () => pivoter(-90, ids) },
      { lib: 'Pivoter à droite', ico: 'pivoter-d', touche: 'R', action: () => pivoter(90, ids) },
      { lib: `Dupliquer ${pl}`, ico: 'dupliquer', touche: 'Ctrl+D', action: () => $('#b-dupliquer').click() },
      { lib: 'Insérer une page blanche après', ico: 'blanche', action: () => insererBlanche() },
      '-',
      { lib: `Enregistrer ${pl} dans un nouveau PDF`, ico: 'extraire', action: () => $('#b-extraire').click() },
      { lib: n === 2 ? 'Comparer ces deux pages' : 'Comparer (sélectionnez 2 pages)', ico: 'comparer', desactive: n !== 2, action: () => $('#b-comparer').click() },
      '-',
      { lib: `Supprimer ${pl}`, ico: 'supprimer', touche: 'Suppr', danger: true, action: () => supprimer(ids) },
    ]);
  });

  // Vignettes de la vue d'une page
  $('#ed-vignettes').addEventListener('contextmenu', ev => {
    const d = ev.target.closest('.vg');
    const p = d && etat.pages.find(x => x.id === d.dataset.id);
    if (!p) return;
    if (!etat.selection.has(p.id)) { etat.selection = new Set([p.id]); majSelectionVg(); }
    const ids = new Set(etat.selection), n = ids.size, pl = n > 1 ? `les ${n} pages` : 'la page';
    ouvrirMenu(ev, [
      { lib: 'Aller à la page', ico: 'suiv', action: () => allerA(p) },
      { lib: `Enregistrer ${pl} dans un nouveau PDF`, ico: 'enregistrer', action: () => { validerEditeur(); enregistrerPages(etat.pages.filter(x => ids.has(x.id)), 'Extrait'); } },
      { lib: `Pivoter ${pl} à droite`, ico: 'pivoter-d', action: () => { validerEditeur(); pivoter(90, ids); } },
      '-',
      { lib: `Supprimer ${pl}`, ico: 'supprimer', danger: true, desactive: ids.size >= etat.pages.length, action: () => {
        validerEditeur();
        const suivante = etat.pages.find(x => !ids.has(x.id) && etat.pages.indexOf(x) > etat.pages.indexOf(ed.page)) || etat.pages.find(x => !ids.has(x.id));
        supprimer(ids);
        if (ids.has(ed.page.id) && suivante) chargerDansEditeur(suivante);
      } },
    ]);
  });

  // Page affichée : élément sous le pointeur, ou la page elle-même
  calque.addEventListener('contextmenu', ev => {
    const n = ev.target.closest('[data-i]');
    const i = n ? Number(n.dataset.i) : null;
    const pt = posFraction(ev);
    ed.point = pt;
    const coller = { lib: 'Coller', ico: 'copiezone', touche: 'Ctrl+V', desactive: !ed.pressePapier, action: () => collerElement() };
    if (i == null || !ed.elements[i]) {
      ouvrirMenu(ev, [
        coller,
        { lib: 'Écrire un texte ici', ico: 'texte', action: () => { choisirOutil('texte'); const t = reglages.texte.taille || 12; nouvelElement('texte', { x: pt.x, y: Math.max(0, pt.y - (t * 0.6 * ed.ech) / ed.H), texte: '' }); dessinerCalque(); editerTexte(ed.choisi); ed.hist.pop(); } },
        { lib: 'Modifier le texte du PDF', ico: 'editertexte', action: () => choisirOutil('editertexte') },
        { lib: 'Poser un tampon', ico: 'tampon', action: () => $('#ed-tampon').click() },
        { lib: 'Caviarder un mot dans tout le dossier…', ico: 'caviarder-mot', action: () => caviarderRecherche() },
        '-',
        { lib: 'Page entière', ico: 'zoom-moins', touche: 'Ctrl+0', action: () => zoomer('page') },
        { lib: 'Pleine largeur', ico: 'zoom-plus', action: () => zoomer('largeur') },
      ]);
      return;
    }
    if (ed.outil !== 'selection') choisirOutil('selection');
    choisirElement(i);
    const deplacerPile = vers => { edMemo(); const [x] = ed.elements.splice(i, 1); if (vers === 'haut') ed.elements.push(x); else ed.elements.unshift(x); ed.choisi = vers === 'haut' ? ed.elements.length - 1 : 0; dessinerCalque(); };
    const e = ed.elements[i];
    ouvrirMenu(ev, [
      ['texte', 'bulle', 'texteModifie'].includes(e.type) && { lib: 'Modifier le texte', ico: 'texte', touche: 'Double-clic', action: () => editerTexte(i) },
      { lib: 'Dupliquer', ico: 'dupliquer', touche: 'Ctrl+D', action: () => dupliquerElement() },
      { lib: 'Copier (pour une autre page)', ico: 'copiezone', touche: 'Ctrl+C', action: () => copierElement() },
      coller,
      '-',
      { lib: 'Mettre au premier plan', ico: 'pivoter-d', desactive: i === ed.elements.length - 1, action: () => deplacerPile('haut') },
      { lib: 'Mettre à l\'arrière-plan', ico: 'pivoter-g', desactive: i === 0, action: () => deplacerPile('bas') },
      '-',
      { lib: e.type === 'zone' && !e.copie ? 'Remettre en place' : 'Supprimer', ico: 'supprimer', touche: 'Suppr', danger: true, action: () => supprimerElement() },
    ]);
  });
