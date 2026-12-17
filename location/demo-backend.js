// Serveur simulé de la démonstration sans serveur : remplace fetch('api/...') dans le navigateur.
// Réservations et immobilisations gardées sur l'appareil (localStorage), avec les mêmes règles que le serveur (moteur.js).
// Partagé par la page publique et la page d'administration de la démo.
(function () {
  'use strict';
  const C = window.Catalogue, M = window.Moteur;
  const CLE = 'tecnitub-location-demo';
  let memoire = null; // navigation privée : données gardées pour la session seulement

  // Exemples datés autour d'aujourd'hui, pour que l'administration ne soit pas vide (marqués « exemple »)
  function exemples() {
    const a = C.aujourdhui(), j = n => C.ajouterJours(a, n), ilya = n => new Date(Date.now() - n * 86400000).toISOString();
    const faire = (numero, statut, cree, client, lignes, livraison, extra = {}) => {
      const t = C.totaliser(lignes, { livraison: livraison.zone, assurance: true }, { admin: true });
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
      blocages: [{ id: 'exemple-vgp', materiel: 'gerbeur', qte: 1, debut: j(5), fin: j(7), motif: 'Vérification générale périodique (exemple)' }],
      session: false,
    };
  }
  function lire() {
    if (memoire) return memoire;
    try { const v = localStorage.getItem(CLE); if (v) { memoire = JSON.parse(v); ['urgences', 'demandes', 'annonces'].forEach(k => { memoire[k] = memoire[k] || []; }); return memoire; } } catch (e) { /* stockage indisponible */ }
    return (memoire = exemples());
  }
  function ecrire() { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch (e) { /* reste en mémoire */ } }

  const reponse = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
  const actives = db => db.reservations.filter(r => C.STATUTS_BLOQUANTS.includes(r.statut));
  const copie = o => JSON.parse(JSON.stringify(o));

  async function traiter(url, opts) {
    const u = new URL(url, 'http://demo/'), chemin = '/' + u.pathname.slice(u.pathname.indexOf('api/')), m = (opts.method || 'GET').toUpperCase(), q = u.searchParams;
    const b = opts.body ? JSON.parse(opts.body) : {};
    const db = lire();
    try {
      if (chemin === '/api/disponibilites') {
        const mat = C.materiel(q.get('materiel'));
        if (!mat) return reponse(404, { error: 'Matériel inconnu' });
        return reponse(200, { materiel: mat.id, parc: mat.parc, jours: C.calendrier(mat.id, q.get('debut'), q.get('fin'), actives(db), db.blocages) });
      }
      if (chemin === '/api/reservations' && m === 'POST') {
        const r = M.creer(b, { reservations: actives(db), blocages: db.blocages, comptes: M.comptesPro(db.demandes), numero: M.numero(db.reservations.map(x => x.numero)) });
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
      if ((chemin === '/api/suivi' || chemin === '/api/annuler') && m === 'POST') {
        const r = db.reservations.find(x => x.numero === M.texte(b.numero, 20).toUpperCase());
        if (!r || r.client.email !== M.texte(b.email, 160).toLowerCase()) return reponse(404, { error: 'Aucune réservation avec ce numéro et cette adresse e-mail' });
        if (chemin === '/api/annuler') { M.annulerParClient(r); ecrire(); }
        return reponse(200, M.vueClient(r));
      }
      if (chemin === '/api/admin/login') { db.session = true; ecrire(); return reponse(200, { ok: true }); }
      if (!db.session) return reponse(401, { error: 'Connexion requise' });
      if (chemin === '/api/admin/logout') { db.session = false; ecrire(); return reponse(200, { ok: true }); }
      if (chemin === '/api/admin/donnees') return reponse(200, copie({ reservations: db.reservations, blocages: db.blocages, urgences: db.urgences, demandes: db.demandes, annonces: db.annonces, config: { avisUrl: 'https://g.page/r/EXEMPLE/review' } }));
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

  const fetchReel = window.fetch.bind(window);
  window.fetch = (url, opts = {}) => (typeof url === 'string' && url.startsWith('api/') ? traiter(url, opts) : fetchReel(url, opts));
  window.DemoLocation = { reinitialiser() { memoire = null; try { localStorage.removeItem(CLE); } catch (e) { /* rien */ } } };
})();
