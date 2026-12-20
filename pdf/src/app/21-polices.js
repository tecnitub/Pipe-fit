  // ---------- Police exacte du texte modifié ----------
  // PDF : la police d'origine est nommée dans le fichier (ex. « ABCDEF+Calibri-Bold ») ; si elle ne contient pas toutes
  // les lettres du nouveau texte (police réduite aux lettres utilisées), la même police installée sur le PC est
  // intégrée au PDF. Scan ou photo : la police, la graisse, l'italique et la taille sont reconnus en comparant la ligne
  // scannée au rendu de chaque police courante. Polices du PC : API « Local Font Access » (Edge, autorisation demandée
  // une fois) ; sans elle, police standard la plus proche (Arial / Times / Courier).
  etat.polices = etat.polices || new Map(); // nom PostScript -> octets du fichier de police (intégrés au PDF)
  // Familles équivalentes (mêmes dimensions de lettres) : polices Windows et leurs jumelles libres
  const ALIAS_POLICES = [
    ['arial', 'helvetica', 'liberation sans', 'arimo'], ['times new roman', 'times', 'liberation serif', 'tinos'],
    ['courier new', 'courier', 'liberation mono', 'cousine'], ['calibri', 'carlito'], ['cambria', 'caladea'],
  ];
  // Polices proposées à la reconnaissance d'un scan
  const POLICES_COURANTES = ['Arial', 'Calibri', 'Times New Roman', 'Verdana', 'Tahoma', 'Segoe UI', 'Georgia', 'Cambria', 'Courier New',
    'Century Gothic', 'Trebuchet MS', 'Garamond', 'Book Antiqua', 'Franklin Gothic Medium', 'Liberation Sans', 'Liberation Serif', 'Liberation Mono', 'Carlito', 'Caladea', 'DejaVu Sans'];
  const normPolice = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // « ABCDEF+TimesNewRomanPS-BoldItalicMT » -> { famille: 'timesnewroman', gras: true, italique: true }
  function analyserNomPolice(nom) {
    const brut = String(nom || '').replace(/^[A-Z]{6}\+/, '');
    const [base, style = ''] = brut.split(/[-,]/);
    const s = `${style} ${brut}`;
    return {
      brut,
      famille: normPolice(base).replace(/(psmt|mt|ps)$/, ''),
      gras: /bold|black|heavy|semibold|demi/i.test(s),
      italique: /italic|oblique/i.test(s),
    };
  }
  const aliasDe = fam => ALIAS_POLICES.find(a => a.some(x => normPolice(x) === fam)) || [fam];
  let listePolices = null;
  async function policesDuPC() {
    if (listePolices) return listePolices;
    if (!window.queryLocalFonts) return (listePolices = []);
    try { listePolices = await window.queryLocalFonts(); } catch (e) { console.warn('Polices du PC indisponibles', e); listePolices = []; }
    return listePolices;
  }
  // Police installée la plus proche : même nom PostScript, sinon même famille (ou jumelle) et même style
  async function trouverPoliceLocale(famille, gras, italique, nomComplet = '') {
    const polices = await policesDuPC();
    if (!polices.length) return null;
    const exacte = nomComplet && polices.find(f => normPolice(f.postscriptName) === normPolice(nomComplet));
    if (exacte) return exacte;
    for (const fam of aliasDe(normPolice(famille))) {
      const memes = polices.filter(f => normPolice(f.family) === fam);
      if (!memes.length) continue;
      const score = f => { const st = (f.style || '').toLowerCase(); const g = /bold|black|heavy|semibold|demi/.test(st), i = /italic|oblique/.test(st);
        return (g === gras ? 2 : 0) + (i === italique ? 2 : 0) + (/regular|normal|^$/.test(st) || g || i ? 1 : 0); };
      return memes.sort((a, b) => score(b) - score(a))[0];
    }
    return null;
  }
  async function chargerPoliceLocale(f) {
    if (!etat.polices.has(f.postscriptName)) etat.polices.set(f.postscriptName, new Uint8Array(await (await f.blob()).arrayBuffer()));
    return f.postscriptName;
  }
  // Police standard du PDF la plus proche d'une famille (si la police du PC ne peut pas être intégrée)
  const standardDe = fam => (/courier|mono|consol/i.test(fam) ? 'courier' : /times|roman|serif|garamond|georgia|cambria|caladea|antiqua|book/i.test(fam) && !/sans/i.test(fam) ? 'times' : 'helvetica');

  // ----- Reconnaissance sur un scan : la ligne est comparée au rendu de chaque police (graisse, italique, taille) -----
  function encreDe(img, fond) {
    // Pixels d'encre : nettement plus foncés que le fond
    const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
    const lf = lum(...fond), d = img.data, n = img.width * img.height, m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = lf - lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 70 ? 1 : 0;
    return m;
  }
  const dilater = (m, w, h) => { const o = new Uint8Array(m.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) o[j * w + i] = 1; return o; };
  async function reconnaitrePoliceScan(l, st) {
    const c = $('#ed-canvas');
    const kx = c.width / ed.L, ky = c.height / ed.H;
    // Ligne un peu agrandie (accents, jambages)
    const mx = l.zone.h * 0.15;
    const x0 = Math.max(0, Math.floor((l.zone.x - mx) * ed.L * kx)), y0 = Math.max(0, Math.floor((l.zone.y - mx) * ed.H * ky));
    const w = Math.min(c.width - x0, Math.ceil((l.zone.w + 2 * mx) * ed.L * kx)), h = Math.min(c.height - y0, Math.ceil((l.zone.h + 2 * mx) * ed.H * ky));
    if (w < 8 || h < 6 || !l.t.trim()) return null;
    const hex = v => [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const encre = encreDe(c.getContext('2d').getImageData(x0, y0, w, h), hex(st.fond || '#ffffff'));
    let gauche = w, droite = -1, haut = h, bas = -1, nEncre = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (encre[y * w + x]) { nEncre++; if (x < gauche) gauche = x; if (x > droite) droite = x; if (y < haut) haut = y; if (y > bas) bas = y; }
    if (nEncre < 20 || droite <= gauche) return null;
    const encreD = dilater(encre, w, h);
    const base = l.base * ed.H * ky - y0; // ligne de base (pixels de l'image)
    const toile = document.createElement('canvas'); toile.width = w; toile.height = h;
    const g = toile.getContext('2d', { willReadFrequently: true });
    // Polices disponibles : celles du PC si on les connaît, sinon celles que le navigateur sait dessiner
    const pc = new Set((await policesDuPC()).map(f => normPolice(f.family)));
    const familles = POLICES_COURANTES.filter(f => !pc.size || pc.has(normPolice(f)) || document.fonts.check(`12px "${f}"`));
    let meilleur = null;
    for (const fam of familles) for (const [gras, italique] of [[false, false], [true, false], [false, true], [true, true]]) {
      const police = t => `${italique ? 'italic ' : ''}${gras ? 'bold ' : ''}${t}px "${fam}", sans-serif`;
      g.font = police(100);
      const m100 = g.measureText(l.t);
      const largeur100 = m100.actualBoundingBoxLeft + m100.actualBoundingBoxRight;
      if (largeur100 <= 0) continue;
      const t = 100 * (droite - gauche + 1) / largeur100;
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#000';
      g.font = police(t);
      const m = g.measureText(l.t);
      g.fillText(l.t, gauche + m.actualBoundingBoxLeft, base);
      const rendu = g.getImageData(0, 0, w, h).data;
      let nR = 0, rDansE = 0, eDansR = 0;
      const r = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) if (rendu[i * 4 + 3] > 110) { r[i] = 1; nR++; if (encreD[i]) rDansE++; }
      if (!nR) continue;
      const rD = dilater(r, w, h);
      for (let i = 0; i < w * h; i++) if (encre[i] && rD[i]) eDansR++;
      const precision = rDansE / nR, rappel = eDansR / nEncre;
      const score = 2 * precision * rappel / (precision + rappel || 1);
      if (!meilleur || score > meilleur.score) meilleur = { famille: fam, gras, italique, tPx: t, score };
    }
    if (!meilleur || meilleur.score < 0.45) return null;
    // Pixels de l'image -> points de la page
    return { ...meilleur, taille: Math.round(meilleur.tPx / (kx * ed.ech) * 10) / 10 };
  }

  // Police exacte d'une ligne à modifier : { familleLocale, policeLocale (nom PostScript), police, gras, italique, taille? }
  async function policeExacte(l, st) {
    if (l.ocr) {
      const r = await reconnaitrePoliceScan(l, st);
      if (!r) return null;
      const f = await trouverPoliceLocale(r.famille, r.gras, r.italique);
      return { familleLocale: r.famille, policeLocale: f ? await chargerPoliceLocale(f) : null, police: standardDe(r.famille), gras: r.gras, italique: r.italique, taille: r.taille, reconnue: r };
    }
    let nom = '';
    try { const f = l.police && ed.pagePdfjs && ed.pagePdfjs.commonObjs.has(l.police) ? ed.pagePdfjs.commonObjs.get(l.police) : null; nom = (f && f.name) || ''; } catch { /* police non chargée */ }
    if (!nom) return null;
    const a = analyserNomPolice(nom);
    const f = await trouverPoliceLocale(a.famille, st.gras || a.gras, st.italique || a.italique, a.brut);
    if (!f) return null;
    return { familleLocale: f.family, policeLocale: await chargerPoliceLocale(f), police: standardDe(f.family), gras: st.gras || a.gras, italique: st.italique || a.italique };
  }
  // Famille d'écran d'un texte modifié : la police exacte d'abord
  function familleEcran(e) { return `${e.familleLocale ? `"${e.familleLocale}", ` : ''}${FAMILLES[e.police] || FAMILLES.helvetica}`; }
