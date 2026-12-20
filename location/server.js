// Location de matériel TECNITUB : site public (catalogue, disponibilités, réservation, suivi) et administration du parc
// (réservations, sorties et retours, planning, immobilisations). Règles dans location/moteur.js, tarifs dans location/catalogue.js.
// Aucune dépendance externe : Node.js >= 22.13 (node:sqlite).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const HS = require('../server/http-securite');
const C = require('./catalogue');
const M = require('./moteur');
const Pages = require('./pages');

const PORT = +process.env.LOCATION_PORT || 3300;
const HOST = process.env.HOST || '0.0.0.0';
const DB_FILE = process.env.LOCATION_DB_FILE || path.join(__dirname, 'data', 'location.db');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PARTAGES = { '/catalogue.js': path.join(__dirname, 'catalogue.js'), '/moteur.js': path.join(__dirname, 'moteur.js'), '/besoins.js': path.join(__dirname, 'besoins.js'),
  '/zones.js': path.join(__dirname, 'zones.js'), '/pages.js': path.join(__dirname, 'pages.js'), '/services.js': path.join(__dirname, 'services.js'),
  '/chantiers.js': path.join(__dirname, 'chantiers.js') };
// Adresse publique du site (adresses canoniques, plan du site) : https://www.exemple.fr ; à défaut, déduite de la requête
// Lien vers le formulaire d'avis Google de la fiche d'établissement (Google Business Profile > « Demander des avis »)
const AVIS_URL = /^https:\/\//.test(process.env.LOCATION_AVIS_URL || '') ? process.env.LOCATION_AVIS_URL : '';
const SITE_URL = String(process.env.LOCATION_SITE_URL || '').replace(/\/+$/, '');
const MAX_JSON = 256 * 1024, SESSION_HEURES = 12, SESSION_PRO_JOURS = 30;
// Fichiers déposés dans l'administration : public/ (photos, fiches techniques, notices) servi à /fichiers/… ;
// prives/ (certificats d'étalonnage, VGP, rapports) servi seulement à l'agence et au client pro qui a loué l'appareil
const FICHIERS = path.join(path.dirname(DB_FILE), 'fichiers');
const MAX_FICHIER = 20 * 1024 * 1024;
const TYPES_FICHIER = { 'application/pdf': ['pdf', b => b.subarray(0, 5).toString() === '%PDF-'], 'image/jpeg': ['jpg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  'image/png': ['png', b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))], 'image/webp': ['webp', b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP'] };
const NOM_FICHIER = /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;
const MIME = { '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
for (const d of ['public', 'prives']) fs.mkdirSync(path.join(FICHIERS, d), { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(`PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS reservations (numero TEXT PRIMARY KEY, email TEXT, statut TEXT, data TEXT NOT NULL, created_at TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS urgences (numero TEXT PRIMARY KEY, statut TEXT, data TEXT NOT NULL, created_at TEXT);
  CREATE TABLE IF NOT EXISTS demandes (numero TEXT PRIMARY KEY, type TEXT, statut TEXT, data TEXT NOT NULL, created_at TEXT);
  CREATE TABLE IF NOT EXISTS annonces (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS vitrine (id TEXT PRIMARY KEY, type TEXT, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS acces_pro (email TEXT PRIMARY KEY, hash TEXT NOT NULL, numero TEXT, created_at TEXT);
  CREATE TABLE IF NOT EXISTS sessions_pro (sid TEXT PRIMARY KEY, email TEXT NOT NULL, created_at TEXT);
  CREATE TABLE IF NOT EXISTS parc (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS blocages (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, created_at TEXT);
  CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT);`);

/* ---------- Mot de passe d'administration ---------- */
// LOCATION_ADMIN_PASSWORD s'il est défini ; sinon tiré au hasard au premier démarrage et affiché une fois dans la console
const hacher = (mdp, sel = crypto.randomBytes(16).toString('hex')) => `${sel}:${crypto.scryptSync(String(mdp), sel, 32).toString('hex')}`;
function verifierMdp(mdp, h) {
  const [sel, attendu] = String(h).split(':');
  const calc = crypto.scryptSync(String(mdp), sel, 32), ref = Buffer.from(attendu || '', 'hex');
  return calc.length === ref.length && crypto.timingSafeEqual(calc, ref);
}
const lireConf = k => (db.prepare('SELECT value FROM config WHERE key = ?').get(k) || {}).value;
const ecrireConf = (k, v) => db.prepare('INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
let mdpInitial = null;
if (process.env.LOCATION_ADMIN_PASSWORD) ecrireConf('admin', hacher(process.env.LOCATION_ADMIN_PASSWORD));
else if (!lireConf('admin')) { mdpInitial = crypto.randomBytes(9).toString('base64url'); ecrireConf('admin', hacher(mdpInitial)); }

/* ---------- Données ---------- */
const versObjet = r => ({ ...JSON.parse(r.data), numero: r.numero, statut: r.statut, created_at: r.created_at, updated_at: r.updated_at });
const toutes = () => db.prepare('SELECT * FROM reservations ORDER BY created_at DESC').all().map(versObjet);
const actives = () => db.prepare(`SELECT * FROM reservations WHERE statut IN (${C.STATUTS_BLOQUANTS.map(() => '?').join(',')})`).all(...C.STATUTS_BLOQUANTS).map(versObjet);
const blocages = () => db.prepare('SELECT * FROM blocages').all().map(b => ({ ...JSON.parse(b.data), id: b.id }));
const urgences = () => db.prepare('SELECT * FROM urgences ORDER BY created_at DESC').all().map(u => ({ ...JSON.parse(u.data), numero: u.numero, statut: u.statut, created_at: u.created_at }));
function enregistrerUrgence(u, nouvelle) {
  const { numero, statut, created_at, ...data } = u;
  if (nouvelle) db.prepare('INSERT INTO urgences (numero, statut, data, created_at) VALUES (?, ?, ?, ?)').run(numero, statut, JSON.stringify(data), created_at);
  else db.prepare('UPDATE urgences SET statut = ?, data = ? WHERE numero = ?').run(statut, JSON.stringify(data), numero);
}
// Demandes de services (prestation, compte pro, occasion, contrat saisonnier) et annonces de matériel d'occasion
const demandes = () => db.prepare('SELECT * FROM demandes ORDER BY created_at DESC').all().map(d => ({ ...JSON.parse(d.data), numero: d.numero, type: d.type, statut: d.statut, created_at: d.created_at }));
function enregistrerDemande(d, nouvelle) {
  const { numero, type, statut, created_at, ...data } = d;
  if (nouvelle) db.prepare('INSERT INTO demandes (numero, type, statut, data, created_at) VALUES (?, ?, ?, ?, ?)').run(numero, type, statut, JSON.stringify(data), created_at);
  else db.prepare('UPDATE demandes SET statut = ?, data = ? WHERE numero = ?').run(statut, JSON.stringify(data), numero);
}
const annonces = () => db.prepare('SELECT * FROM annonces').all().map(a => ({ ...JSON.parse(a.data), id: a.id })).sort((x, y) => (x.created_at < y.created_at ? 1 : -1));
const enregistrerAnnonce = a => { const { id, ...data } = a; db.prepare('INSERT INTO annonces (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(id, JSON.stringify(data)); };
const annoncesPubliques = () => annonces().filter(a => a.statut !== 'vendue').map(M.vueAnnonce);
// Avis clients et références de chantiers (onglet « Vitrine » de l'administration), note de la fiche Google
const contenus = () => db.prepare('SELECT * FROM vitrine').all().map(x => ({ ...JSON.parse(x.data), id: x.id, type: x.type }));
const enregistrerContenu = x => { const { id, type, ...data } = x; db.prepare('INSERT INTO vitrine (id, type, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(id, type, JSON.stringify(data)); };
const google = () => { try { return JSON.parse(lireConf('google') || 'null'); } catch (e) { return null; } };
const vitrinePublique = () => M.vueVitrine(contenus(), google());
// Espace client pro : code d'accès (empreinte scrypt) par adresse e-mail de compte, sessions de 30 jours
const accesPro = () => db.prepare('SELECT email, numero, created_at FROM acces_pro').all().map(x => ({ ...x }));
const compteActif = email => M.comptesPro(demandes()).find(c => c.email === email) || null;
function clientPro(req) {
  const sid = cookies(req).pro_sid;
  if (!sid) return null;
  const s = db.prepare('SELECT * FROM sessions_pro WHERE sid = ?').get(empreinte(sid));
  if (!s) return null;
  if (Date.now() - new Date(s.created_at) > SESSION_PRO_JOURS * 86400000) { db.prepare('DELETE FROM sessions_pro WHERE sid = ?').run(s.sid); return null; }
  return compteActif(s.email);
}
// Parc géré dans l'administration : fiches modifiées ou ajoutées, documents ; appliqué au catalogue partagé (C)
const parcPerso = () => db.prepare('SELECT * FROM parc').all().map(x => ({ ...JSON.parse(x.data), id: x.id }));
const enregistrerParc = x => { const { id, ...data } = x; db.prepare('INSERT INTO parc (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(id, JSON.stringify(data)); };
const documents = () => db.prepare('SELECT * FROM documents').all().map(x => ({ ...JSON.parse(x.data), id: x.id })).sort((a, b) => (a.date < b.date ? 1 : -1));
const enregistrerDocument = x => { const { id, ...data } = x; db.prepare('INSERT INTO documents (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(id, JSON.stringify(data)); };
let persoPublic = null;
function appliquerParc() { persoPublic = M.perso(parcPerso(), documents()); C.appliquerParc(persoPublic); }
appliquerParc();
function envoyerFichier(req, res, f, nom, mime) {
  fs.readFile(f, (err, buf) => {
    if (err) return fail(res, 404, 'Fichier introuvable');
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'private, no-store', 'Content-Disposition': `inline; filename="${String(nom).replace(/[^\w.-]/g, '_')}"` });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}
const mimeDe = f => MIME[path.extname(f)] || 'application/octet-stream';
function lireFichier(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_FICHIER) { reject(M.erreur('Fichier trop volumineux (20 Mo au plus)', 413)); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const une = numero => { const r = db.prepare('SELECT * FROM reservations WHERE numero = ?').get(numero); return r && versObjet(r); };
function enregistrer(r, nouvelle) {
  const { numero, statut, created_at, updated_at, ...data } = r;
  if (nouvelle) db.prepare('INSERT INTO reservations (numero, email, statut, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(numero, r.client.email, statut, JSON.stringify(data), created_at, updated_at);
  else db.prepare('UPDATE reservations SET statut = ?, data = ?, updated_at = ? WHERE numero = ?').run(statut, JSON.stringify(data), updated_at, numero);
}
// Lecture, contrôle de disponibilité et écriture dans une même transaction : deux clients ne réservent pas la même dernière unité
function transaction(f) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/* ---------- Outils HTTP ---------- */
function send(res, status, obj, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}
const fail = (res, status, error) => send(res, status, { error });
function lireJSON(req) {
  if (!String(req.headers['content-type'] || '').includes('application/json')) return Promise.reject(M.erreur('JSON attendu', 415));
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_JSON) { reject(M.erreur('Requête trop volumineuse', 413)); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => { try { const b = Buffer.concat(chunks); resolve(b.length ? JSON.parse(b.toString('utf8')) : {}); } catch (e) { reject(M.erreur('JSON invalide')); } });
    req.on('error', reject);
  });
}
const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, v.join('=')]));
const empreinte = sid => crypto.createHash('sha256').update(String(sid)).digest('hex');
function estAdmin(req) {
  const sid = cookies(req).loc_sid;
  if (!sid) return false;
  const s = db.prepare('SELECT * FROM sessions WHERE sid = ?').get(empreinte(sid));
  if (!s) return false;
  if (Date.now() - new Date(s.created_at) > SESSION_HEURES * 3600000) { db.prepare('DELETE FROM sessions WHERE sid = ?').run(s.sid); return false; }
  return true;
}
const compteurs = new Map();
function tropDeTentatives(req, cle, max, minutes) {
  const k = `${cle}:${HS.ipClient(req)}`, now = Date.now();
  const l = (compteurs.get(k) || []).filter(t => now - t < minutes * 60000);
  l.push(now); compteurs.set(k, l);
  if (compteurs.size > 10000) compteurs.clear();
  return l.length > max;
}

/* ---------- API ---------- */
async function api(req, res, url) {
  const p = url.pathname, m = req.method, q = url.searchParams;
  let mm0;

  // Unités libres jour par jour (aucune donnée client)
  if (p === '/api/disponibilites' && m === 'GET') {
    const mat = C.materiel(q.get('materiel')), debut = q.get('debut'), fin = q.get('fin');
    if (!mat) return fail(res, 404, 'Matériel inconnu');
    if (!C.enDate(debut) || !C.enDate(fin) || fin < debut || C.ecart(debut, fin) > 400) return fail(res, 400, 'Période invalide');
    return send(res, 200, { materiel: mat.id, parc: mat.parc, jours: C.calendrier(mat.id, debut, fin, actives(), blocages()) });
  }

  if (p === '/api/reservations' && m === 'POST') {
    if (tropDeTentatives(req, 'resa', 20, 60)) return fail(res, 429, 'Trop de demandes envoyées : réessayez dans une heure ou appelez l\'agence.');
    const b = await lireJSON(req);
    const r = transaction(() => {
      const numero = M.numero(db.prepare('SELECT numero FROM reservations').all().map(x => x.numero));
      // Remise pro : seulement pour un client connecté à son espace pro, et pour l'adresse e-mail de son compte
      const pro = clientPro(req);
      const r = M.creer(b, { reservations: actives(), blocages: blocages(), comptes: pro ? [pro] : [], numero });
      enregistrer(r, true);
      return r;
    });
    return send(res, 201, M.vueClient(r));
  }

  // Demande de chaufferie de secours : enregistrée et signalée en tête de l'administration
  if (p === '/api/urgences' && m === 'POST') {
    if (tropDeTentatives(req, 'urgence', 10, 60)) return fail(res, 429, 'Trop de demandes envoyées : appelez directement l\'agence.');
    const b = await lireJSON(req);
    const u = transaction(() => {
      const u = M.urgence(b, { numero: M.numero(db.prepare('SELECT numero FROM urgences').all().map(x => x.numero), undefined, 'URG') });
      enregistrerUrgence(u, true);
      return u;
    });
    return send(res, 201, { numero: u.numero, besoin: u.besoin });
  }

  // Demandes de services : rappel par l'agence, suivi dans l'administration (onglet « Demandes »)
  if (p === '/api/demandes' && m === 'POST') {
    if (tropDeTentatives(req, 'demande', 20, 60)) return fail(res, 429, 'Trop de demandes envoyées : appelez directement l\'agence.');
    const b = await lireJSON(req);
    const d = transaction(() => {
      const d = M.demande(b, { numero: M.numero(db.prepare('SELECT numero FROM demandes').all().map(x => x.numero), undefined, 'DEM'), annonces: annonces() });
      enregistrerDemande(d, true);
      return d;
    });
    return send(res, 201, { numero: d.numero, type: d.type });
  }
  if (p === '/api/annonces' && m === 'GET') return send(res, 200, { annonces: annoncesPubliques() });
  if (p === '/api/vitrine' && m === 'GET') return send(res, 200, vitrinePublique());

  /* --- Espace client pro : adresse e-mail du compte + code d'accès remis par l'agence --- */
  if (p === '/api/pro/login' && m === 'POST') {
    if (tropDeTentatives(req, 'pro', 10, 15)) return fail(res, 429, 'Trop de tentatives : réessayez dans 15 minutes ou appelez l\'agence.');
    const b = await lireJSON(req);
    const email = M.texte(b.email, 160).toLowerCase(), code = M.normaliserCode(b.code);
    const a = db.prepare('SELECT * FROM acces_pro WHERE email = ?').get(email);
    if (!a || !compteActif(email) || !verifierMdp(code, a.hash)) return fail(res, 401, 'Adresse e-mail ou code d\'accès incorrect');
    const sid = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions_pro (sid, email, created_at) VALUES (?, ?, ?)').run(empreinte(sid), email, new Date().toISOString());
    return send(res, 200, { ok: true }, { 'Set-Cookie': `pro_sid=${sid}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_PRO_JOURS * 86400}${HS.estHttps(req) ? '; Secure' : ''}` });
  }
  if (p === '/api/pro/logout' && m === 'POST') {
    db.prepare('DELETE FROM sessions_pro WHERE sid = ?').run(empreinte(cookies(req).pro_sid));
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'pro_sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });
  }
  if (p === '/api/pro/donnees' && m === 'GET') {
    const c = clientPro(req);
    if (!c) return fail(res, 401, 'Connexion requise');
    return send(res, 200, M.vuePro(c, toutes(), demandes(), documents()));
  }
  // Certificat d'un appareil loué par ce client : seulement ceux que lui donne vuePro
  if ((mm0 = p.match(/^\/api\/pro\/documents\/([0-9a-f-]{36})$/)) && m === 'GET') {
    const c = clientPro(req);
    if (!c) return fail(res, 401, 'Connexion requise');
    const ok = M.vuePro(c, toutes(), demandes(), documents()).reservations.some(r => r.lignes.some(l => l.certificats.some(d => d.id === mm0[1])));
    const d = ok && documents().find(x => x.id === mm0[1]);
    if (!d) return fail(res, 404, 'Document introuvable');
    return envoyerFichier(req, res, path.join(FICHIERS, 'prives', d.fichier), d.nomFichier, mimeDe(d.fichier));
  }

  // Suivi et annulation : numéro + e-mail de la réservation (sans compte client)
  if ((p === '/api/suivi' || p === '/api/annuler') && m === 'POST') {
    if (tropDeTentatives(req, 'suivi', 30, 15)) return fail(res, 429, 'Trop de recherches : réessayez dans quelques minutes.');
    const b = await lireJSON(req);
    const r = une(M.texte(b.numero, 20).toUpperCase());
    if (!r || r.client.email !== M.texte(b.email, 160).toLowerCase()) return fail(res, 404, 'Aucune réservation avec ce numéro et cette adresse e-mail');
    if (p === '/api/annuler') transaction(() => enregistrer(M.annulerParClient(r), false));
    return send(res, 200, M.vueClient(r));
  }

  /* --- Administration --- */
  if (p === '/api/admin/login' && m === 'POST') {
    if (tropDeTentatives(req, 'login', 10, 15)) return fail(res, 429, 'Trop de tentatives : réessayez dans 15 minutes.');
    const b = await lireJSON(req);
    if (!verifierMdp(b.password || '', lireConf('admin'))) return fail(res, 401, 'Mot de passe incorrect');
    const sid = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (sid, created_at) VALUES (?, ?)').run(empreinte(sid), new Date().toISOString());
    return send(res, 200, { ok: true }, { 'Set-Cookie': `loc_sid=${sid}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HEURES * 3600}${HS.estHttps(req) ? '; Secure' : ''}` });
  }
  if (!p.startsWith('/api/admin/')) return fail(res, 404, 'Introuvable');
  if (!estAdmin(req)) return fail(res, 401, 'Connexion requise');

  if (p === '/api/admin/logout' && m === 'POST') {
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(empreinte(cookies(req).loc_sid));
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'loc_sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' });
  }
  if (p === '/api/admin/donnees' && m === 'GET') return send(res, 200, { reservations: toutes(), blocages: blocages(), urgences: urgences(), demandes: demandes(), annonces: annonces(), vitrine: contenus(), google: google(), acces: accesPro(),
    parc: parcPerso(), documents: documents(), perso: persoPublic, echeances: M.echeances(documents()), config: { avisUrl: AVIS_URL } });
  let mm;
  if ((mm = p.match(/^\/api\/admin\/urgences\/(URG-\d{4}-\d{4,})$/)) && m === 'PUT') {
    const b = await lireJSON(req);
    const u = transaction(() => {
      const u = urgences().find(x => x.numero === mm[1]);
      if (!u) throw M.erreur('Demande introuvable', 404);
      M.modifierUrgence(u, b);
      enregistrerUrgence(u, false);
      return u;
    });
    return send(res, 200, u);
  }
  if ((mm = p.match(/^\/api\/admin\/demandes\/(DEM-\d{4}-\d{4,})$/)) && m === 'PUT') {
    const b = await lireJSON(req);
    const d = transaction(() => {
      const d = demandes().find(x => x.numero === mm[1]);
      if (!d) throw M.erreur('Demande introuvable', 404);
      M.modifierDemande(d, b);
      enregistrerDemande(d, false);
      return d;
    });
    return send(res, 200, d);
  }
  // Code d'accès à l'espace pro : affiché une seule fois à l'agence, qui le transmet au client ; remplace l'ancien
  if ((mm = p.match(/^\/api\/admin\/demandes\/(DEM-\d{4}-\d{4,})\/acces$/)) && m === 'POST') {
    const d = demandes().find(x => x.numero === mm[1]);
    if (!d) return fail(res, 404, 'Demande introuvable');
    if (d.type !== 'compte-pro' || d.statut !== 'acceptee' || !(d.remise > 0)) return fail(res, 400, 'Ouvrez d\'abord le compte (statut « Acceptée » avec une remise)');
    const code = M.codeAcces(crypto.randomBytes(8));
    transaction(() => {
      db.prepare('INSERT INTO acces_pro (email, hash, numero, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, numero = excluded.numero, created_at = excluded.created_at')
        .run(d.email, hacher(code), d.numero, new Date().toISOString());
      db.prepare('DELETE FROM sessions_pro WHERE email = ?').run(d.email);
    });
    return send(res, 201, { code, email: d.email });
  }
  /* --- Fichiers, documents et fiches matériel --- */
  if (p === '/api/admin/fichiers' && m === 'POST') {
    const t = TYPES_FICHIER[String(req.headers['content-type'] || '').split(';')[0].trim()];
    if (!t) return fail(res, 415, 'Fichier PDF, JPEG, PNG ou WebP attendu');
    const prive = q.get('acces') !== 'public';
    const buf = await lireFichier(req);
    if (!buf.length || !t[1](buf)) return fail(res, 400, 'Le contenu du fichier ne correspond pas à son type');
    const nom = `${crypto.randomUUID()}.${t[0]}`;
    fs.writeFileSync(path.join(FICHIERS, prive ? 'prives' : 'public', nom), buf);
    return send(res, 201, { fichier: prive ? nom : `fichiers/${nom}`, prive, taille: buf.length });
  }
  if (p === '/api/admin/documents' && m === 'POST') {
    const b = await lireJSON(req);
    const t = C.TYPES_DOC[b.type];
    const f = M.texte(b.fichier, 80), nom = t && !t.prive ? f.replace(/^fichiers\//, '') : f;
    if (!t || !NOM_FICHIER.test(nom) || (!t.prive && !f.startsWith('fichiers/')) || !fs.existsSync(path.join(FICHIERS, t.prive ? 'prives' : 'public', nom))) return fail(res, 400, 'Déposez d\'abord le fichier');
    const d = transaction(() => {
      const d = M.document(b, crypto.randomUUID(), { fichier: f });
      const tous = documents(); tous.push(d);
      M.archiverAnciens(tous, d);
      tous.forEach(enregistrerDocument);
      return d;
    });
    appliquerParc();
    return send(res, 201, d);
  }
  if ((mm = p.match(/^\/api\/admin\/documents\/([0-9a-f-]{36})(\/fichier)?$/))) {
    const d = documents().find(x => x.id === mm[1]);
    if (!d) return fail(res, 404, 'Document introuvable');
    if (mm[2] && m === 'GET') return envoyerFichier(req, res, C.TYPES_DOC[d.type].prive ? path.join(FICHIERS, 'prives', d.fichier) : path.join(FICHIERS, 'public', d.fichier.replace(/^fichiers\//, '')), d.nomFichier, mimeDe(d.fichier));
    if (!mm[2] && m === 'DELETE') {
      db.prepare('DELETE FROM documents WHERE id = ?').run(d.id);
      const f = C.TYPES_DOC[d.type].prive ? path.join(FICHIERS, 'prives', d.fichier) : path.join(FICHIERS, 'public', d.fichier.replace(/^fichiers\//, ''));
      fs.rmSync(f, { force: true });
      // Le document précédent redevient celui en vigueur
      const prec = documents().filter(x => x.archive && x.materiel === d.materiel && x.type === d.type && (x.serie || '') === (d.serie || ''))[0];
      if (prec && !d.archive) { prec.archive = false; enregistrerDocument(prec); }
      appliquerParc();
      return send(res, 200, { ok: true });
    }
  }
  if (p === '/api/admin/materiels' && m === 'POST') {
    const x = M.materielAdmin(await lireJSON(req), { existants: [...C.MATERIELS, ...C.RETIRES].map(y => y.id) });
    enregistrerParc(x); appliquerParc();
    return send(res, 201, { ...x, materiel: C.materiel(x.id) });
  }
  if ((mm = p.match(/^\/api\/admin\/materiels\/([a-z0-9-]{1,60})$/)) && (m === 'PUT' || m === 'DELETE')) {
    const actuel = C.materiel(mm[1]), entree = parcPerso().find(y => y.id === mm[1]);
    if (!actuel) return fail(res, 404, 'Matériel introuvable');
    if (m === 'DELETE') {
      // Fiche d'origine : on revient au fichier catalogue.js ; matériel ajouté : supprimé s'il n'a jamais été réservé
      if (!entree) return fail(res, 400, 'Fiche d\'origine non modifiée');
      if (entree.ajout && toutes().some(r => r.lignes.some(l => l.materiel === mm[1]))) return fail(res, 409, 'Matériel déjà réservé : retirez-le de la location plutôt que de le supprimer');
      db.prepare('DELETE FROM parc WHERE id = ?').run(mm[1]); appliquerParc();
      return send(res, 200, { ok: true });
    }
    const x = M.materielAdmin(await lireJSON(req), { id: mm[1] });
    x.ajout = entree ? !!entree.ajout : !C.BRUTS.some(y => y.id === mm[1]);
    enregistrerParc(x); appliquerParc();
    return send(res, 200, { ...x, materiel: C.materiel(x.id) });
  }
  if (p === '/api/admin/vitrine' && m === 'POST') {
    const b = await lireJSON(req);
    const x = b.type === 'reference' ? M.reference(b, crypto.randomUUID()) : M.avis(b, crypto.randomUUID());
    enregistrerContenu(x);
    return send(res, 201, x);
  }
  if ((mm = p.match(/^\/api\/admin\/vitrine\/([0-9a-f-]{36})$/)) && (m === 'PUT' || m === 'DELETE')) {
    const x = contenus().find(y => y.id === mm[1]);
    if (!x) return fail(res, 404, 'Contenu introuvable');
    if (m === 'DELETE') { db.prepare('DELETE FROM vitrine WHERE id = ?').run(x.id); return send(res, 200, { ok: true }); }
    M.modifierContenu(x, await lireJSON(req));
    enregistrerContenu(x);
    return send(res, 200, x);
  }
  if (p === '/api/admin/google' && m === 'PUT') {
    const g = M.noteGoogle(await lireJSON(req));
    ecrireConf('google', JSON.stringify(g));
    return send(res, 200, { google: g });
  }
  if (p === '/api/admin/annonces' && m === 'POST') {
    const a = M.annonce(await lireJSON(req), crypto.randomUUID());
    enregistrerAnnonce(a);
    return send(res, 201, a);
  }
  if ((mm = p.match(/^\/api\/admin\/annonces\/([0-9a-f-]{36})$/)) && (m === 'PUT' || m === 'DELETE')) {
    const a = annonces().find(x => x.id === mm[1]);
    if (!a) return fail(res, 404, 'Annonce introuvable');
    if (m === 'DELETE') { db.prepare('DELETE FROM annonces WHERE id = ?').run(a.id); return send(res, 200, { ok: true }); }
    M.modifierAnnonce(a, await lireJSON(req));
    enregistrerAnnonce(a);
    return send(res, 200, a);
  }
  if ((mm = p.match(/^\/api\/admin\/reservations\/(LOC-\d{4}-\d{4,})$/)) && m === 'PUT') {
    const b = await lireJSON(req);
    const r = transaction(() => {
      const r = une(mm[1]);
      if (!r) throw M.erreur('Réservation introuvable', 404);
      M.modifierAdmin(r, b, { reservations: actives(), blocages: blocages() });
      enregistrer(r, false);
      return r;
    });
    return send(res, 200, r);
  }
  if (p === '/api/admin/blocages' && m === 'POST') {
    const b = M.blocage(await lireJSON(req), crypto.randomUUID());
    const { id, ...data } = b;
    db.prepare('INSERT INTO blocages (id, data) VALUES (?, ?)').run(id, JSON.stringify(data));
    return send(res, 201, b);
  }
  if ((mm = p.match(/^\/api\/admin\/blocages\/([0-9a-f-]{36})$/)) && m === 'DELETE') {
    const r = db.prepare('DELETE FROM blocages WHERE id = ?').run(mm[1]);
    return r.changes ? send(res, 200, { ok: true }) : fail(res, 404, 'Immobilisation introuvable');
  }
  return fail(res, 404, 'Introuvable');
}

/* ---------- Pages du site (adresses lisibles, contenu complet pour les moteurs de recherche) ---------- */
const echapper = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const baseSite = req => SITE_URL || `${HS.estHttps(req) ? 'https' : 'http'}://${String(req.headers.host || 'localhost').replace(/[^\w.:-]/g, '')}`;
function pageSite(req, res, url) {
  const base = baseSite(req);
  const trouvee = Pages.page(url.pathname, base, { annonces: annoncesPubliques(), vitrine: vitrinePublique() }), p = trouvee || Pages.introuvable();
  const gabarit = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const image = Pages.absolue(base, p.image || 'logo/logo-tecniloc.png');
  const tete = [
    p.canonique ? `<link rel="canonical" href="${echapper(base + p.canonique)}">` : '',
    `<meta name="robots" content="${p.index ? 'index, follow' : 'noindex, follow'}">`,
    '<meta property="og:type" content="website">', '<meta property="og:site_name" content="Tecniloc">', '<meta property="og:locale" content="fr_FR">',
    `<meta property="og:title" content="${echapper(p.titre)}">`, `<meta property="og:description" content="${echapper(p.description)}">`,
    p.canonique ? `<meta property="og:url" content="${echapper(base + p.canonique)}">` : '', `<meta property="og:image" content="${echapper(image)}">`,
    p.jsonld ? `<script type="application/ld+json">${JSON.stringify(p.jsonld).replace(/</g, '\\u003c')}</script>` : '',
  ].filter(Boolean).join('\n');
  const html = gabarit
    .replace(/<title>[^<]*<\/title>/, () => `<title>${echapper(p.titre)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${echapper(p.description)}">`)
    .replace('</head>', () => `${tete}\n</head>`)
    .replace('<main id="app" tabindex="-1"></main>', () => `<main id="app" tabindex="-1">${p.contenu}</main>`);
  res.writeHead(trouvee ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : html);
}
function robots(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(['User-agent: *', 'Disallow: /admin', 'Disallow: /api/', 'Disallow: /reservation', 'Disallow: /suivi', 'Disallow: /confirmation/', 'Disallow: /demande-envoyee', 'Disallow: /espace-pro', '', `Sitemap: ${baseSite(req)}/sitemap.xml`, ''].join('\n'));
}
function planDuSite(req, res) {
  const base = baseSite(req);
  res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Pages.adresses().map(u => `  <url><loc>${echapper(base + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
}

/* ---------- Fichiers statiques ---------- */
function statique(req, res, url) {
  // Catalogue partagé, complété du parc géré dans l'administration
  if (url.pathname === '/catalogue.js') {
    const code = fs.readFileSync(PARTAGES['/catalogue.js'], 'utf8') + `\n;self.Catalogue.appliquerParc(${JSON.stringify(persoPublic)});\n`;
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : code);
  }
  const fm = url.pathname.match(/^\/fichiers\/([^/]+)$/);
  if (fm) {
    if (!NOM_FICHIER.test(fm[1])) return fail(res, 404, 'Introuvable');
    return fs.readFile(path.join(FICHIERS, 'public', fm[1]), (err, buf) => {
      if (err) return fail(res, 404, 'Introuvable');
      res.writeHead(200, { 'Content-Type': mimeDe(fm[1]), 'Cache-Control': 'public, max-age=86400' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }
  let f = PARTAGES[url.pathname];
  if (!f) {
    let rel;
    try { rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname === '/admin' ? '/admin.html' : url.pathname); } catch (e) { return fail(res, 400, 'Adresse invalide'); }
    f = path.join(PUBLIC_DIR, path.normalize(rel));
    if (!f.startsWith(PUBLIC_DIR + path.sep)) return fail(res, 403, 'Interdit');
  }
  fs.readFile(f, (err, buf) => {
    if (err) return url.pathname.includes('.') ? fail(res, 404, 'Introuvable') : statique(req, res, new URL('/', url));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

const SERVEUR = HS.creerServeur(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (HS.origineRefusee(req)) return fail(res, 403, 'Origine refusée');
      return await api(req, res, url);
    }
    if (!['GET', 'HEAD'].includes(req.method)) return fail(res, 405, 'Méthode non permise');
    if (url.pathname === '/robots.txt') return robots(req, res);
    if (url.pathname === '/sitemap.xml') return planDuSite(req, res);
    if (url.pathname === '/index.html') { res.writeHead(301, { Location: '/' }); return res.end(); }
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname.replace(/\/+$/, '') + url.search }); return res.end(); }
    if (url.pathname !== '/admin' && !PARTAGES[url.pathname] && !path.extname(url.pathname) && !url.pathname.startsWith('/fichiers/')) return pageSite(req, res, url);
    return statique(req, res, url);
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) fail(res, e.status || 500, e.status ? e.message : 'Erreur interne');
  }
}, { dossierDonnees: path.dirname(DB_FILE), nom: 'Tecniloc' });
const server = SERVEUR.server;

if (require.main === module) {
  SERVEUR.surveiller();
  server.listen(PORT, HOST, () => {
    console.log(`Tecniloc (location) : ${SERVEUR.etat.https ? 'https' : 'http'}://localhost:${PORT}  (administration : /admin, base : ${DB_FILE})`);
    if (mdpInitial) console.log(`Mot de passe d'administration créé : ${mdpInitial}  (à changer avec LOCATION_ADMIN_PASSWORD)`);
  });
}
module.exports = { server, db };
