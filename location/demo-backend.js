// Serveur simulé de la démonstration sans serveur : remplace fetch('api/...') dans le navigateur.
// Réservations et immobilisations gardées sur l'appareil (localStorage), avec les mêmes règles que le serveur (moteur.js).
// Partagé par la page publique et la page d'administration de la démo.
(function () {
  'use strict';
  const C = window.Catalogue, M = window.Moteur;
  const CLE = 'tecnitub-location-demo';
  let memoire = null; // navigation privée : données gardées pour la session seulement

  // PDF d'une page (texte seul) pour les certificats d'exemple de la démonstration
  function pdfExemple(lignes) {
    const txt = lignes.map((l, i) => `BT /F1 ${i ? 11 : 15} Tf 60 ${770 - i * 24} Td (${l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[()\\]/g, '')}) Tj ET`).join('\n');
    const objets = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${txt.length} >>\nstream\n${txt}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
    let pdf = '%PDF-1.4\n'; const pos = [];
    objets.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = pdf.length;
    pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${pos.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    return `data:application/pdf;base64,${btoa(pdf)}`;
  }
  function documentsExemples(j) {
    const d = (id, materiel, serie, date, validite, organisme) => ({ id, materiel, type: 'etalonnage', titre: '', serie, date, validite, organisme, fichier: `${id}.pdf`, nomFichier: `certificat-${materiel}.pdf`, archive: false, created_at: new Date().toISOString(), exemple: true });
    const docs = [d('00000000-0000-4000-8000-00000000e001', 'balometre', 'EX-DBM-0420', j(-200), j(165), 'Laboratoire exemple (COFRAC)'),
      d('00000000-0000-4000-8000-00000000e002', 'camera-thermique', 'EX-872-0117', j(-340), j(25), 'Fabricant (exemple)')];
    const fichiers = {};
    for (const x of docs) fichiers[x.fichier] = pdfExemple(['EXEMPLE - Certificat d\'etalonnage (demonstration)', `Appareil : ${C.materiel(x.materiel).nom}`, `N de serie : ${x.serie}`, `Date : ${x.date}  -  Valide jusqu'au : ${x.validite}`, `Organisme : ${x.organisme}`, 'Document fictif, sans valeur.']);
    return { documents: docs, fichiers };
  }

  // Exemples datés autour d'aujourd'hui, pour que l'administration ne soit pas vide (marqués « exemple »)
  function exemples() {
    const a = C.aujourdhui(), j = n => C.ajouterJours(a, n), ilya = n => new Date(Date.now() - n * 86400000).toISOString();
    const faire = (numero, statut, cree, client, lignes, livraison, { remise, ...extra } = {}) => {
      const t = C.totaliser(lignes, { livraison: livraison.zone, assurance: true, remisePro: remise || 0 }, { admin: true });
      const hist = [{ statut: 'demande', date: ilya(cree) }];
      if (['confirmee', 'sortie', 'retournee'].includes(statut)) hist.push({ statut: 'confirmee', date: ilya(cree - 0.1), par: 'agence' });
      if (['sortie', 'retournee'].includes(statut)) hist.push({ statut: 'sortie', date: ilya(Math.max(0, cree - 1)), par: 'agence' });
      if (statut === 'retournee') hist.push({ statut: 'retournee', date: ilya(1), par: 'agence' });
      return { numero, statut, created_at: ilya(cree), updated_at: ilya(0), exemple: true, client: { siret: '', adresse: '', cp: '', ville: '', ...client },
        reference: '', chantier: '', message: '', ...t, livraison: { contact: '', creneau: '', adresse: '', cp: '', ville: '', ...livraison, nom: t.livraison.nom },
        livraisonPrix: t.livraison.prix, historique: hist, ...extra };
    };
    const an = new Date().getFullYear();
    return {
      reservations: [
        faire(`LOC-${an}-0001`, 'sortie', 6, { societe: 'Exemple — Thermique Ardèche', nom: 'Client exemple', email: 'exemple@exemple.fr', tel: '04 00 00 00 01' },
          [{ materiel: 'chaufferie-150', qte: 1, debut: j(-4), fin: j(0) }, { materiel: 'palan', qte: 2, debut: j(-4), fin: j(0) }],
          { zone: 'z2', adresse: '12 avenue de l\'Exemple', cp: '07100', ville: 'Annonay', contact: 'Chef de chantier exemple' }, { chantier: 'Exemple — Collège' }),
        faire(`LOC-${an}-0002`, 'confirmee', 3, { societe: 'Exemple — Plomberie du Haut-Vivarais', nom: 'Client exemple', email: 'exemple@exemple.fr', tel: '04 00 00 00 02' },
          [{ materiel: 'sertisseuse', qte: 2, debut: j(0), fin: j(4) }], { zone: 'agence' }),
        faire(`LOC-${an}-0003`, 'demande', 0.2, { societe: '', nom: 'Particulier exemple', email: 'exemple@exemple.fr', tel: '06 00 00 00 03' },
          [{ materiel: 'frigo', qte: 1, debut: j(2), fin: j(3) }], { zone: 'agence' }, { message: 'Exemple : intervention sur une vanne 1½" sans vidanger le réseau.' }),
        faire(`LOC-${an}-0004`, 'sortie', 10, { societe: 'Exemple — Froid Service', nom: 'Client exemple', email: 'exemple@exemple.fr', tel: '04 00 00 00 04' },
          [{ materiel: 'recuperation', qte: 1, debut: j(-9), fin: j(-1) }], { zone: 'agence' }),
        faire(`LOC-${an}-0005`, 'confirmee', 2, { societe: 'Exemple — Inox Process', nom: 'Client exemple', email: 'exemple@exemple.fr', tel: '04 00 00 00 05' },
          [{ materiel: 'orbital', qte: 1, debut: j(1), fin: j(14) }, { materiel: 'chanfreineuse', qte: 1, debut: j(1), fin: j(14) }],
          { zone: 'z3', adresse: '3 rue de l\'Exemple', cp: '26000', ville: 'Valence' }),
        // Compte pro d'exemple (pro@exemple.fr, remise 10 %) : visible dans l'espace pro de la démonstration
        faire(`LOC-${an}-0006`, 'retournee', 25, { societe: 'Exemple — Contrôle Technique Vivarais', nom: 'Gérant exemple', email: 'pro@exemple.fr', tel: '04 00 00 00 08' },
          [{ materiel: 'balometre', qte: 1, debut: j(-21), fin: j(-17) }, { materiel: 'enregistreurs-th', qte: 2, debut: j(-21), fin: j(-17) }], { zone: 'agence' },
          { remise: 0.10, chantier: 'Exemple — Réception EHPAD', reference: 'BC-EX-118', certificats: true, comptePro: { societe: 'Exemple — Contrôle Technique Vivarais', remise: 0.10, mensuelle: true, numero: `DEM-${an}-0002` } }),
        faire(`LOC-${an}-0007`, 'confirmee', 1, { societe: 'Exemple — Contrôle Technique Vivarais', nom: 'Gérant exemple', email: 'pro@exemple.fr', tel: '04 00 00 00 08' },
          [{ materiel: 'camera-thermique', qte: 1, debut: j(3), fin: j(5) }], { zone: 'agence' },
          { remise: 0.10, chantier: 'Exemple — Expertise fuite plancher', comptePro: { societe: 'Exemple — Contrôle Technique Vivarais', remise: 0.10, mensuelle: true, numero: `DEM-${an}-0002` } }),
      ],
      urgences: [Object.assign(M.urgence({ nom: 'Gestionnaire exemple', societe: 'Exemple — Syndic du Vivarais', tel: '04 00 00 00 06', typeSite: 'Logements collectifs',
        adresse: '8 place de l\'Exemple', cp: '07100', ville: 'Annonay', kw: 120, ecs: true, energie: 'Gaz', message: 'Exemple : chaudière en panne, 40 logements sans chauffage.' },
      { numero: `URG-${an}-0001`, maintenant: ilya(0.02) }), { exemple: true })],
      demandes: [
        Object.assign(M.demande({ type: 'prestation', nom: 'Responsable travaux exemple', societe: 'Exemple — Bâtiment Rhône-Loire', tel: '04 00 00 00 07', email: 'exemple@exemple.fr', cp: '42000', ville: 'Saint-Étienne',
          details: { prestation: 'equilibrage-aeraulique', quantite: '64 bouches, 2 CTA' }, message: 'Exemple : réception d\'un collège, relevé à joindre au DOE.' }, { numero: `DEM-${an}-0001`, maintenant: ilya(0.1) }), { exemple: true }),
        Object.assign(M.demande({ type: 'compte-pro', nom: 'Gérant exemple', societe: 'Exemple — Contrôle Technique Vivarais', siret: '12345678900011', tel: '04 00 00 00 08', email: 'pro@exemple.fr',
          details: { activite: 'Bureau de contrôle, diagnostic', volume: 'Régulier (une à quatre par mois)', mensuelle: true } }, { numero: `DEM-${an}-0002`, maintenant: ilya(2) }),
        { exemple: true, statut: 'acceptee', remise: 0.10 }),
      ],
      annonces: [
        { id: 'exemple-occ-1', materiel: 'tig', titre: 'Poste TIG (exemple d\'annonce)', prix: 690, annee: 2021, etat: 'Très bon état', description: 'Exemple : révisé par l\'atelier, torche et câble de masse fournis.', statut: 'vente', created_at: ilya(3), exemple: true },
        { id: 'exemple-occ-2', materiel: 'palan', titre: 'Palan à chaîne manuel 1 t (exemple d\'annonce)', prix: 180, annee: 2019, etat: 'Bon état', description: 'Exemple : chaîne contrôlée, rapport de VGP fourni.', statut: 'vente', created_at: ilya(5), exemple: true },
      ],
      // Avis et références d'exemple (l'agence saisit les vrais, avec l'accord des clients)
      vitrine: [
        { id: 'exemple-avis-1', type: 'avis', auteur: 'Client exemple', societe: 'Exemple — Plomberie', note: 5, texte: 'Exemple d\'avis : sertisseuse prête à 7 h 30, pinces complètes et explications claires. Retour rapide, facture le jour même.', date: `${an}-10`, source: 'Google', materiel: 'sertisseuse', visible: true, created_at: ilya(20), exemple: true },
        { id: 'exemple-avis-2', type: 'avis', auteur: 'Client exemple', societe: 'Exemple — Bureau de contrôle', note: 5, texte: 'Exemple d\'avis : balomètre étalonné avec son certificat, idéal pour nos relevés de réception.', date: `${an}-09`, source: 'Google', materiel: 'balometre', visible: true, created_at: ilya(40), exemple: true },
        { id: 'exemple-avis-3', type: 'avis', auteur: 'Client exemple', note: 4, texte: 'Exemple d\'avis : chaufferie livrée le lendemain de la panne, 40 logements rechauffés dans la journée.', date: `${an}-01`, source: 'Client (courrier, e-mail)', materiel: 'chaufferie-150', visible: true, created_at: ilya(300), exemple: true },
      ].concat([
        { id: 'exemple-ref-1', type: 'reference', titre: 'Équilibrage aéraulique d\'un collège (exemple)', client: 'Exemple — Département', lieu: 'Annonay (07)', annee: an, nature: 'prestation', prestation: 'equilibrage-aeraulique', materiels: ['balometre', 'valise-aeraulique'], description: 'Exemple de référence : 180 bouches mesurées et réglées en 4 jours, relevé remis pour le DOE avant la réception.', visible: true, created_at: ilya(30), exemple: true },
        { id: 'exemple-ref-2', type: 'reference', titre: 'Chaufferie de secours pour une résidence (exemple)', client: 'Exemple — Syndic', lieu: 'Saint-Étienne (42)', annee: an, nature: 'urgence', prestation: '', materiels: ['chaufferie-150'], description: 'Exemple de référence : chaudière hors service en janvier, chaufferie 150 kW livrée et raccordée en 24 h, 3 semaines de location.', visible: true, created_at: ilya(60), exemple: true },
        { id: 'exemple-ref-3', type: 'reference', titre: 'Tuyauterie inox DN 100 en process (exemple)', client: '', lieu: 'Valence (26)', annee: an - 1, nature: 'location', prestation: '', materiels: ['coupe-orbitale-222', 'chanfrein-orbital', 'tig'], description: 'Exemple de référence : 120 soudures TIG sur 3 semaines, coupe orbitale et chanfrein, consommables préparés par l\'agence.', visible: true, created_at: ilya(200), exemple: true },
      ]),
      google: { note: 4.8, nombre: 27, url: 'https://g.page/r/EXEMPLE/review', exemple: true },
      // Accès à l'espace pro du compte d'exemple (démonstration : code en clair, sur l'appareil)
      acces: [{ email: 'pro@exemple.fr', numero: `DEM-${an}-0002`, created_at: ilya(2), code: 'DEMO-2026' }],
      sessionPro: null,
      parc: [],
      ...documentsExemples(j),
      blocages: [{ id: 'exemple-vgp', materiel: 'gerbeur', qte: 1, debut: j(5), fin: j(7), motif: 'Vérification générale périodique (exemple)' }],
      session: false,
    };
  }
  function lire() {
    if (memoire) return memoire;
    try { const v = localStorage.getItem(CLE); if (v) { memoire = JSON.parse(v); ['urgences', 'demandes', 'annonces', 'vitrine', 'acces', 'parc', 'documents'].forEach(k => { memoire[k] = memoire[k] || []; }); memoire.fichiers = memoire.fichiers || {}; return memoire; } } catch (e) { /* stockage indisponible */ }
    return (memoire = exemples());
  }
  function ecrire() {
    try { localStorage.setItem(CLE, JSON.stringify(memoire)); }
    catch (e) { if (e && e.name === 'QuotaExceededError') throw M.erreur('Stockage de l\'appareil plein : supprimez des documents ou réinitialisez la démonstration', 507); }
  }

  // Fichiers de la démonstration : gardés en data: URL, servis au navigateur en blob: URL (images et PDF)
  const blobs = {};
  function versBlob(dataUrl) {
    const [tete, b64] = dataUrl.split(','), bin = atob(b64), oct = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) oct[i] = bin.charCodeAt(i);
    return new Blob([oct], { type: tete.slice(5).split(';')[0] });
  }
  function urlFichier(db, f) {
    const cle = String(f || '').replace(/^fichiers\//, '');
    if (!db.fichiers[cle]) return f;
    if (/^data:image\//.test(db.fichiers[cle])) return db.fichiers[cle]; // images : data: (affichées partout) ; PDF : blob: (ouvrables)
    return blobs[cle] || (blobs[cle] = URL.createObjectURL(versBlob(db.fichiers[cle])));
  }
  function persoDemo(db) {
    const p = M.perso(db.parc, db.documents);
    for (const x of p.materiels) for (const k of ['photo', 'fiche']) if (x.champs[k]) x.champs[k] = urlFichier(db, x.champs[k]);
    for (const d of Object.values(p.docs)) for (const k of ['fiche', 'notice']) if (d[k]) d[k] = urlFichier(db, d[k]);
    return p;
  }
  const appliquer = db => C.appliquerParc(persoDemo(db));
  const TYPES_FICHIER = { 'application/pdf': ['pdf', b => String.fromCharCode(...b.slice(0, 5)) === '%PDF-'], 'image/jpeg': ['jpg', b => b[0] === 0xff && b[1] === 0xd8], 'image/png': ['png', b => b[0] === 0x89 && b[1] === 0x50], 'image/webp': ['webp', b => String.fromCharCode(...b.slice(8, 12)) === 'WEBP'] };
  const lireDataUrl = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });

  const reponse = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
  const actives = db => db.reservations.filter(r => C.STATUTS_BLOQUANTS.includes(r.statut));
  const copie = o => JSON.parse(JSON.stringify(o));

  async function traiter(url, opts) {
    const u = new URL(url, 'http://demo/'), chemin = '/' + u.pathname.slice(u.pathname.indexOf('api/')), m = (opts.method || 'GET').toUpperCase(), q = u.searchParams;
    const b = opts.body && typeof opts.body === 'string' ? JSON.parse(opts.body) : {};
    const db = lire();
    try {
      if (chemin === '/api/disponibilites') {
        const mat = C.materiel(q.get('materiel'));
        if (!mat) return reponse(404, { error: 'Matériel inconnu' });
        return reponse(200, { materiel: mat.id, parc: mat.parc, jours: C.calendrier(mat.id, q.get('debut'), q.get('fin'), actives(db), db.blocages) });
      }
      if (chemin === '/api/reservations' && m === 'POST') {
        const r = M.creer(b, { reservations: actives(db), blocages: db.blocages, comptes: M.comptesPro(db.demandes).filter(c => c.email === db.sessionPro), numero: M.numero(db.reservations.map(x => x.numero)) });
        db.reservations.unshift(r); ecrire();
        return reponse(201, M.vueClient(r));
      }
      if (chemin === '/api/urgences' && m === 'POST') {
        const u = M.urgence(b, { numero: M.numero(db.urgences.map(x => x.numero), undefined, 'URG') });
        db.urgences.unshift(u); ecrire();
        return reponse(201, { numero: u.numero, besoin: u.besoin });
      }
      if (chemin === '/api/demandes' && m === 'POST') {
        const d = M.demande(b, { numero: M.numero(db.demandes.map(x => x.numero), undefined, 'DEM'), annonces: db.annonces });
        db.demandes.unshift(d); ecrire();
        return reponse(201, { numero: d.numero, type: d.type });
      }
      if (chemin === '/api/annonces') return reponse(200, { annonces: db.annonces.filter(a => a.statut !== 'vendue').map(M.vueAnnonce) });
      if (chemin === '/api/vitrine') return reponse(200, M.vueVitrine(db.vitrine, db.google || null));
      if (chemin === '/api/pro/login' && m === 'POST') {
        const email = M.texte(b.email, 160).toLowerCase(), a = db.acces.find(x => x.email === email);
        if (!a || a.code !== M.normaliserCode(b.code) || !M.comptesPro(db.demandes).some(c => c.email === email)) return reponse(401, { error: 'Adresse e-mail ou code d\'accès incorrect' });
        db.sessionPro = email; ecrire();
        return reponse(200, { ok: true });
      }
      if (chemin === '/api/pro/logout') { db.sessionPro = null; ecrire(); return reponse(200, { ok: true }); }
      if (chemin === '/api/pro/donnees') {
        const c = db.sessionPro && M.comptesPro(db.demandes).find(x => x.email === db.sessionPro);
        if (!c) return reponse(401, { error: 'Connexion requise' });
        return reponse(200, M.vuePro(c, db.reservations, db.demandes, db.documents));
      }
      let mp;
      if ((mp = chemin.match(/^\/api\/pro\/documents\/(.+)$/))) {
        const c = db.sessionPro && M.comptesPro(db.demandes).find(x => x.email === db.sessionPro);
        if (!c) return reponse(401, { error: 'Connexion requise' });
        const ok = M.vuePro(c, db.reservations, db.demandes, db.documents).reservations.some(r => r.lignes.some(l => l.certificats.some(d => d.id === mp[1])));
        const d = ok && db.documents.find(x => x.id === mp[1]);
        if (!d || !db.fichiers[d.fichier]) return reponse(404, { error: 'Document introuvable' });
        return new Response(versBlob(db.fichiers[d.fichier]), { status: 200 });
      }
      if ((chemin === '/api/suivi' || chemin === '/api/annuler') && m === 'POST') {
        const r = db.reservations.find(x => x.numero === M.texte(b.numero, 20).toUpperCase());
        if (!r || r.client.email !== M.texte(b.email, 160).toLowerCase()) return reponse(404, { error: 'Aucune réservation avec ce numéro et cette adresse e-mail' });
        if (chemin === '/api/annuler') { M.annulerParClient(r); ecrire(); }
        return reponse(200, M.vueClient(r));
      }
      if (chemin === '/api/admin/login') { db.session = true; ecrire(); return reponse(200, { ok: true }); }
      if (!db.session) return reponse(401, { error: 'Connexion requise' });
      if (chemin === '/api/admin/logout') { db.session = false; ecrire(); return reponse(200, { ok: true }); }
      if (chemin === '/api/admin/donnees') return reponse(200, copie({ reservations: db.reservations, blocages: db.blocages, urgences: db.urgences, demandes: db.demandes, annonces: db.annonces, vitrine: db.vitrine, google: db.google || null, acces: db.acces.map(({ code, ...a }) => a), parc: db.parc, documents: db.documents, perso: persoDemo(db), echeances: M.echeances(db.documents), config: { avisUrl: 'https://g.page/r/EXEMPLE/review' } }));
      let mm;
      if ((mm = chemin.match(/^\/api\/admin\/reservations\/(LOC-\d{4}-\d{4,})$/)) && m === 'PUT') {
        const r = db.reservations.find(x => x.numero === mm[1]);
        if (!r) return reponse(404, { error: 'Réservation introuvable' });
        const essai = copie(r);
        M.modifierAdmin(essai, b, { reservations: actives(db), blocages: db.blocages });
        Object.assign(r, essai); ecrire();
        return reponse(200, copie(r));
      }
      if ((mm = chemin.match(/^\/api\/admin\/urgences\/(URG-\d{4}-\d{4,})$/)) && m === 'PUT') {
        const u = db.urgences.find(x => x.numero === mm[1]);
        if (!u) return reponse(404, { error: 'Demande introuvable' });
        M.modifierUrgence(u, b); ecrire();
        return reponse(200, copie(u));
      }
      if ((mm = chemin.match(/^\/api\/admin\/demandes\/(DEM-\d{4}-\d{4,})$/)) && m === 'PUT') {
        const d = db.demandes.find(x => x.numero === mm[1]);
        if (!d) return reponse(404, { error: 'Demande introuvable' });
        const essai = copie(d);
        M.modifierDemande(essai, b);
        Object.assign(d, essai); ecrire();
        return reponse(200, copie(d));
      }
      if ((mm = chemin.match(/^\/api\/admin\/demandes\/(DEM-\d{4}-\d{4,})\/acces$/)) && m === 'POST') {
        const d = db.demandes.find(x => x.numero === mm[1]);
        if (!d || d.type !== 'compte-pro' || d.statut !== 'acceptee' || !(d.remise > 0)) return reponse(400, { error: 'Ouvrez d\'abord le compte (statut « Acceptée » avec une remise)' });
        const code = M.codeAcces(crypto.getRandomValues(new Uint8Array(8)));
        db.acces = db.acces.filter(a => a.email !== d.email).concat([{ email: d.email, numero: d.numero, created_at: new Date().toISOString(), code }]);
        if (db.sessionPro === d.email) db.sessionPro = null;
        ecrire();
        return reponse(201, { code, email: d.email });
      }
      /* Fichiers, documents et matériels (démonstration : sur l'appareil, 1,5 Mo par fichier) */
      if (chemin === '/api/admin/fichiers' && m === 'POST') {
        const blob = opts.body instanceof Blob ? opts.body : null, type = (opts.headers && opts.headers['Content-Type']) || (blob && blob.type), t = TYPES_FICHIER[type];
        if (!blob || !t) return reponse(415, { error: 'Fichier PDF, JPEG, PNG ou WebP attendu' });
        if (blob.size > 1.5 * 1024 * 1024) return reponse(413, { error: 'Démonstration : 1,5 Mo au plus par fichier (20 Mo sur le site réel)' });
        const tete = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
        if (!t[1](tete)) return reponse(400, { error: 'Le contenu du fichier ne correspond pas à son type' });
        const nom = `${crypto.randomUUID()}.${t[0]}`, prive = q.get('acces') !== 'public';
        db.fichiers[nom] = await lireDataUrl(new Blob([blob], { type })); ecrire();
        return reponse(201, { fichier: prive ? nom : `fichiers/${nom}`, prive, taille: blob.size });
      }
      if (chemin === '/api/admin/documents' && m === 'POST') {
        const t = C.TYPES_DOC[b.type], f = M.texte(b.fichier, 80), nom = f.replace(/^fichiers\//, '');
        if (!t || !db.fichiers[nom] || (t.prive === f.startsWith('fichiers/'))) return reponse(400, { error: 'Déposez d\'abord le fichier' });
        const d = M.document(b, crypto.randomUUID(), { fichier: f });
        db.documents.unshift(d); M.archiverAnciens(db.documents, d); ecrire(); appliquer(db);
        return reponse(201, d);
      }
      if ((mm = chemin.match(/^\/api\/admin\/documents\/([^/]+)(\/fichier)?$/))) {
        const d = db.documents.find(x => x.id === mm[1]);
        if (!d) return reponse(404, { error: 'Document introuvable' });
        const nom = d.fichier.replace(/^fichiers\//, '');
        if (mm[2]) return db.fichiers[nom] ? new Response(versBlob(db.fichiers[nom]), { status: 200 }) : reponse(404, { error: 'Fichier introuvable' });
        if (m === 'DELETE') {
          db.documents = db.documents.filter(x => x !== d); delete db.fichiers[nom];
          const prec = db.documents.filter(x => x.archive && x.materiel === d.materiel && x.type === d.type && (x.serie || '') === (d.serie || '')).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
          if (prec && !d.archive) prec.archive = false;
          ecrire(); appliquer(db);
          return reponse(200, { ok: true });
        }
      }
      if (chemin === '/api/admin/materiels' && m === 'POST') {
        const x = M.materielAdmin(b, { existants: [...C.MATERIELS, ...C.RETIRES].map(y => y.id) });
        db.parc.push(x); ecrire(); appliquer(db);
        return reponse(201, { ...x, materiel: C.materiel(x.id) });
      }
      if ((mm = chemin.match(/^\/api\/admin\/materiels\/([a-z0-9-]{1,60})$/)) && (m === 'PUT' || m === 'DELETE')) {
        const entree = db.parc.find(y => y.id === mm[1]);
        if (!C.materiel(mm[1])) return reponse(404, { error: 'Matériel introuvable' });
        if (m === 'DELETE') {
          if (!entree) return reponse(400, { error: 'Fiche d\'origine non modifiée' });
          if (entree.ajout && db.reservations.some(r => r.lignes.some(l => l.materiel === mm[1]))) return reponse(409, { error: 'Matériel déjà réservé : retirez-le de la location plutôt que de le supprimer' });
          db.parc = db.parc.filter(y => y !== entree); ecrire(); appliquer(db);
          return reponse(200, { ok: true });
        }
        const x = M.materielAdmin(b, { id: mm[1] });
        x.ajout = entree ? !!entree.ajout : !C.BRUTS.some(y => y.id === mm[1]);
        db.parc = db.parc.filter(y => y !== entree).concat([x]); ecrire(); appliquer(db);
        return reponse(200, { ...x, materiel: C.materiel(x.id) });
      }
      if (chemin === '/api/admin/vitrine' && m === 'POST') {
        const x = b.type === 'reference' ? M.reference(b, `ref-${Date.now().toString(36)}`) : M.avis(b, `avis-${Date.now().toString(36)}`);
        db.vitrine.unshift(x); ecrire();
        return reponse(201, x);
      }
      if ((mm = chemin.match(/^\/api\/admin\/vitrine\/(.+)$/)) && (m === 'PUT' || m === 'DELETE')) {
        const x = db.vitrine.find(y => y.id === mm[1]);
        if (!x) return reponse(404, { error: 'Contenu introuvable' });
        if (m === 'DELETE') db.vitrine = db.vitrine.filter(y => y !== x); else M.modifierContenu(x, b);
        ecrire();
        return reponse(200, m === 'DELETE' ? { ok: true } : copie(x));
      }
      if (chemin === '/api/admin/google' && m === 'PUT') { db.google = M.noteGoogle(b); ecrire(); return reponse(200, { google: db.google }); }
      if (chemin === '/api/admin/annonces' && m === 'POST') {
        const a = M.annonce(b, `occ-${Date.now().toString(36)}`);
        db.annonces.unshift(a); ecrire();
        return reponse(201, a);
      }
      if ((mm = chemin.match(/^\/api\/admin\/annonces\/(.+)$/)) && (m === 'PUT' || m === 'DELETE')) {
        const a = db.annonces.find(x => x.id === mm[1]);
        if (!a) return reponse(404, { error: 'Annonce introuvable' });
        if (m === 'DELETE') db.annonces = db.annonces.filter(x => x !== a);
        else M.modifierAnnonce(a, b);
        ecrire();
        return reponse(200, m === 'DELETE' ? { ok: true } : copie(a));
      }
      if (chemin === '/api/admin/blocages' && m === 'POST') {
        const bl = M.blocage(b, `bl-${Date.now().toString(36)}`);
        db.blocages.push(bl); ecrire();
        return reponse(201, bl);
      }
      if ((mm = chemin.match(/^\/api\/admin\/blocages\/(.+)$/)) && m === 'DELETE') {
        db.blocages = db.blocages.filter(x => x.id !== mm[1]); ecrire();
        return reponse(200, { ok: true });
      }
      return reponse(404, { error: 'Introuvable' });
    } catch (e) {
      return reponse(e.status || 400, { error: e.message });
    }
  }

  appliquer(lire()); // matériels ajoutés ou modifiés dans l'administration de la démonstration
  const fetchReel = window.fetch.bind(window);
  window.fetch = (url, opts = {}) => (typeof url === 'string' && url.startsWith('api/') ? traiter(url, opts) : fetchReel(url, opts));
  window.DemoLocation = { reinitialiser() { memoire = null; try { localStorage.removeItem(CLE); } catch (e) { /* rien */ } } };
})();
