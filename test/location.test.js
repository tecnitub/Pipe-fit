// Location de matériel : tarifs, disponibilités et réservations (serveur réel sur une base temporaire).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'location-'));
process.env.LOCATION_DB_FILE = path.join(dossier, 'location.db');
process.env.LOCATION_ADMIN_PASSWORD = 'mot-de-passe-test';
const C = require('../location/catalogue');
const { server } = require('../location/server');

let base;
test.before(() => new Promise(r => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

const json = async (chemin, corps, opts = {}) => {
  const r = await fetch(base + chemin, { method: opts.method || (corps ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, body: corps ? JSON.stringify(corps) : undefined });
  return { status: r.status, body: await r.json(), headers: r.headers };
};
// Prochain lundi à au moins 2 jours d'aujourd'hui
const lundi = () => { let s = C.ajouterJours(C.aujourdhui(), 2); while (C.jourSemaine(s) !== 1) s = C.ajouterJours(s, 1); return s; };
const client = { nom: 'Test', email: 'test@exemple.fr', tel: '06 00 00 00 00' };

test('tarifs : jour, plafond semaine, forfait week-end, longue durée', () => {
  const m = C.materiel('sertisseuse'), l = lundi();
  assert.strictEqual(C.prixUnitaire(m, l, C.ajouterJours(l, 2)).montant, 3 * 50);
  assert.strictEqual(C.prixUnitaire(m, l, C.ajouterJours(l, 5)).montant, 200); // 6 j × 50 = 300 plafonné à la semaine (4 jours)
  assert.strictEqual(C.prixUnitaire(m, l, C.ajouterJours(l, 8)).montant, 200 + 100);
  const vendredi = C.ajouterJours(l, 4);
  assert.strictEqual(C.prixUnitaire(m, vendredi, C.ajouterJours(vendredi, 3)).formule, 'Forfait week-end');
  assert.strictEqual(C.prixUnitaire(m, l, C.ajouterJours(l, 27)).montant, 4 * 200 * 0.9);
});

test('réservation : prix recalculé, dernière unité protégée, suivi et annulation', async () => {
  const l = lundi(), fin = C.ajouterJours(l, 2);
  const corps = { lignes: [{ materiel: 'rainureuse', qte: 1, debut: l, fin }], assurance: true, cgl: true, livraison: { zone: 'agence' }, client, montant: 1 };
  const r1 = await json('/api/reservations', corps);
  assert.strictEqual(r1.status, 201);
  assert.strictEqual(r1.body.ht, 165); // 3 j × 50 € + 10 % de garantie
  const r2 = await json('/api/reservations', { ...corps, lignes: [{ materiel: 'rainureuse', qte: 1, debut: fin, fin: C.ajouterJours(fin, 1) }] });
  assert.strictEqual(r2.status, 409);
  const d = await json(`/api/disponibilites?materiel=rainureuse&debut=${l}&fin=${fin}`);
  assert.deepStrictEqual(Object.values(d.body.jours), [0, 0, 0]);
  assert.strictEqual((await json('/api/suivi', { numero: r1.body.numero, email: 'autre@exemple.fr' })).status, 404);
  const an = await json('/api/annuler', { numero: r1.body.numero, email: client.email });
  assert.strictEqual(an.body.statut, 'annulee');
  assert.strictEqual((await json('/api/reservations', { ...corps, lignes: [{ materiel: 'rainureuse', qte: 1, debut: fin, fin }] })).status, 201);
});

test('catalogue : 57 matériels (fichier + coupe orbitale Axxair + fileteuse RIDGID + chanfreineuse 120E + module de chanfrein GA122 + patin à timon LEVAC + lève-charge KSF BD 1 + grue à porte-à-faux SCH075 + multigaz ALTAIR 4X + dresseuse Protem SE65 + affûteuse ESG Plus + RCC Tecofi), chaufferies livrées obligatoirement', () => {
  assert.strictEqual(C.MATERIELS.length, 63);
  assert.strictEqual(C.MATERIELS.reduce((s, m) => s + m.parc, 0), 77);
  const l = lundi();
  assert.throws(() => C.totaliser([{ materiel: 'chaufferie-50', qte: 1, debut: l, fin: l }], { livraison: 'agence' }), /livraison/);
  assert.ok(C.totaliser([{ materiel: 'chaufferie-50', qte: 1, debut: l, fin: l }], { livraison: 'z1' }).porteEngin > 0);
  for (const m of C.MATERIELS) {
    assert.ok(m.plage.length && m.resume && m.jour > 0 && m.caution >= 100, m.id);
    if (m.accessoireDe) assert.ok(C.materiel(m.accessoireDe), m.id);
  }
});

test('réservation refusée : dates passées, sans assurance ni attestation, livraison sans adresse', async () => {
  const l = lundi();
  const ok = { lignes: [{ materiel: 'cric', qte: 1, debut: l, fin: l }], assurance: true, cgl: true, livraison: { zone: 'agence' }, client };
  assert.strictEqual((await json('/api/reservations', { ...ok, lignes: [{ materiel: 'cric', qte: 1, debut: C.aujourdhui(), fin: l }] })).status, 400);
  assert.strictEqual((await json('/api/reservations', { ...ok, assurance: false })).status, 400);
  assert.strictEqual((await json('/api/reservations', { ...ok, livraison: { zone: 'z1' } })).status, 400);
  assert.strictEqual((await json('/api/reservations', { ...ok, lignes: [{ materiel: 'cric', qte: 9, debut: l, fin: l }] })).status, 400);
});

test('administration : connexion, statut, prolongation, immobilisation', async () => {
  assert.strictEqual((await json('/api/admin/donnees')).status, 401);
  const lg = await json('/api/admin/login', { password: 'mot-de-passe-test' });
  const cookie = lg.headers.get('set-cookie').split(';')[0];
  const h = { headers: { Cookie: cookie } };
  const l = C.ajouterJours(lundi(), 14);
  const r = (await json('/api/reservations', { lignes: [{ materiel: 'camera', qte: 1, debut: l, fin: l }], assurance: true, cgl: true, livraison: { zone: 'agence' }, client })).body;
  const conf = await json(`/api/admin/reservations/${r.numero}`, { statut: 'confirmee', prolonger: { index: 0, fin: C.ajouterJours(l, 1) } }, { method: 'PUT', ...h });
  assert.strictEqual(conf.body.statut, 'confirmee');
  assert.strictEqual(conf.body.lignes[0].montant, 2 * C.MATERIELS.find(m => m.id === 'camera').jour);
  const bl = await json('/api/admin/blocages', { materiel: 'camera', debut: C.ajouterJours(l, 2), fin: C.ajouterJours(l, 3), motif: 'Réparation' }, h);
  assert.strictEqual(bl.status, 201);
  const prol = await json(`/api/admin/reservations/${r.numero}`, { prolonger: { index: 0, fin: C.ajouterJours(l, 2) } }, { method: 'PUT', ...h });
  assert.strictEqual(prol.status, 409);
});

const B = require('../location/besoins');

test('trouver par besoin : diamètre et matière', () => {
  const ids = r => r.ok.map(x => x.materiel.id);
  assert.deepStrictEqual(ids(B.trouver('couper', 219.1, 'inox')), ['coupe-orbitale-222', 'coupe-orbitale-322']);
  assert.deepStrictEqual(ids(B.trouver('couper', '323,9', 'acier')), ['coupe-orbitale-322']);
  assert.deepStrictEqual(ids(B.trouver('couper', 400)), []);
  assert.strictEqual(B.trouver('sertir', 22, 'cuivre').ok[0].avec.id, 'pinces-m');
  assert.strictEqual(B.trouver('sertir', 26, 'multicouche').ok[0].avec.id, 'pinces-th');
  assert.strictEqual(B.trouver('sertir', 76.1, 'inox').ok[0].avec.id, 'boucles-m');
  assert.ok(B.trouver('sertir', 60.3, 'acier').ok[0].manque);
  assert.ok(B.materielsPour(22, 'cuivre').has('frigo'));
  assert.ok(!B.materielsPour(219.1, 'inox').has('cento'));
  for (const k of B.KITS) for (const l of k.lignes) assert.ok(C.materiel(l.materiel), `${k.id} : ${l.materiel}`);
  for (const b of B.BESOINS) for (const s of b.solutions) assert.ok(C.materiel(s.materiel), `${b.id} : ${s.materiel}`);
});

test('module de chanfrein orbital : uniquement avec la coupe orbitale, dans sa période', () => {
  const j = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const mod = { materiel: 'chanfrein-orbital', qte: 1, debut: j(3), fin: j(5) };
  const A = { admin: true };
  assert.throws(() => C.totaliser([mod], {}, A), /coupe orbitale/);
  assert.throws(() => C.totaliser([mod, { materiel: 'coupe-orbitale-222', qte: 1, debut: j(4), fin: j(5) }], {}, A), /mêmes dates/);
  assert.ok(C.totaliser([mod, { materiel: 'coupe-orbitale-322', qte: 1, debut: j(3), fin: j(6) }], {}, A).ht > 0);
  assert.deepStrictEqual(B.kit('coupe-chanfrein-dn200').lignes.map(l => l.materiel), ['coupe-orbitale-222', 'chanfrein-orbital']);
});

test('trouver par besoin : critères propres à chaque travail', () => {
  const ids = (id, v) => B.trouver(id, v).ok.map(x => x.materiel.id);
  assert.deepStrictEqual(B.besoin('eprouver').criteres, ['p', 'fluide']);
  assert.ok(!B.besoin('eprouver').criteres.includes('d'));
  assert.deepStrictEqual(ids('eprouver', { p: '16' }), ['pompe-epreuve', 'enregistreur-pression']);
  assert.deepStrictEqual(ids('eprouver', { p: 50 }), ['enregistreur-pression']);
  assert.ok(B.trouver('eprouver', { p: 50 }).sinon);
  assert.ok(/eau/.test(B.trouver('eprouver', { fluide: 'air' }).sinon));
  assert.ok(!B.trouver('eprouver', { p: 10, fluide: 'eau' }).sinon);
  assert.deepStrictEqual(B.besoin('souder-metal').criteres.slice(0, 3), ['procede', 'mat', 'ep']);
  assert.deepStrictEqual(ids('souder-metal', { procede: 'tig', mat: 'inox', ep: '2' }), ['tig', 'affuteuse', 'positionneur']);
  assert.deepStrictEqual(ids('souder-metal', { procede: 'tig', ep: 8 }), ['positionneur']);
  assert.deepStrictEqual(ids('souder-metal', { mat: 'alu' }), ['mig', 'positionneur']);
  assert.deepStrictEqual(ids('souder-metal', { courant: 'non' }), ['motosoudeuse']);
  assert.deepStrictEqual(ids('souder-metal', { procede: 'orbital', d: 100 }), []);
  assert.deepStrictEqual(ids('lever', { charge: 250, mouvement: 'escalier' }), ['monte-escalier']);
  assert.ok(B.trouver('lever', { charge: 450, mouvement: 'escalier' }).sinon);
  assert.deepStrictEqual(ids('chauffer', { kw: 120 }), ['chaufferie-150']);
  assert.ok(B.trouver('chauffer', { kw: 1500 }).sinon);
  assert.deepStrictEqual(ids('mesurer-air', { debit: 1000 }), ['valise-aeraulique', 'balometre', 'enregistreurs-th']);
  // valeurs inconnues ou hors du travail ignorées
  assert.deepStrictEqual(B.lire(B.besoin('eprouver'), { p: 'abc', d: 50, fluide: 'mercure' }), {});
  assert.strictEqual(B.resume(B.besoin('souder-metal'), { procede: 'tig', mat: 'inox', ep: 2 }), 'TIG, inox, épaisseur 2 mm');
  for (const b of B.BESOINS) for (const s of b.solutions) for (const k of Object.keys(s)) {
    if (B.CRITERES[k]) assert.ok(b.criteres.includes(k) || k === 'mat', `${b.id} / ${s.materiel} : critère ${k} non demandé`);
  }
});

test('urgence chauffage : chaufferie conseillée, enregistrement et suivi par l\'agence', async () => {
  assert.strictEqual(B.chaufferiePour(120).materiel.id, 'chaufferie-150');
  assert.strictEqual(B.chaufferiePour(1500).plusieurs, true);
  assert.deepStrictEqual(B.puissanceBesoin('', '2500'), { kw: 250, source: 'surface' });
  const demande = { nom: 'Gardien', tel: '06 00 00 00 00', typeSite: 'Logements collectifs', cp: '07100', ville: 'Annonay', surface: 2500 };
  assert.strictEqual((await json('/api/urgences', { ...demande, cp: '' })).status, 400);
  const r = await json('/api/urgences', demande);
  assert.strictEqual(r.status, 201);
  assert.match(r.body.numero, /^URG-\d{4}-0001$/);
  assert.strictEqual(r.body.besoin.conseil, 'chaufferie-300');
  const login = await json('/api/admin/login', { password: 'mot-de-passe-test' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const d = await json('/api/admin/donnees', null, { headers: { Cookie: cookie } });
  assert.strictEqual(d.body.urgences[0].statut, 'nouvelle');
  const m = await json(`/api/admin/urgences/${r.body.numero}`, { statut: 'rappelee', note: 'Livraison demain 8 h' }, { method: 'PUT', headers: { Cookie: cookie } });
  assert.strictEqual(m.body.statut, 'rappelee');
  assert.strictEqual(m.body.historique.length, 2);
});

test('référencement : pages complètes à de vraies adresses, plan du site, robots.txt', async () => {
  const page = async chemin => { const r = await fetch(base + chemin); return { status: r.status, html: await r.text() }; };
  const m = await page('/location/coupe-orbitale-322');
  assert.strictEqual(m.status, 200);
  assert.match(m.html, /<title>Location machine de coupe orbitale Axxair 322 \| Tecniloc<\/title>/);
  assert.match(m.html, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/location\/coupe-orbitale-322">/);
  assert.match(m.html, /<h1>Machine de coupe orbitale Axxair 322/);
  const ld = JSON.parse(m.html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  const produit = ld['@graph'].find(x => x['@type'] === 'Product');
  assert.strictEqual(produit.offers.price, 140);
  assert.ok(ld['@graph'].some(x => x['@type'] === 'LocalBusiness' && x.address.postalCode === '07430'));
  assert.match((await page('/zones/saint-etienne')).html, /<h1>Location de matériel à Saint-Étienne<\/h1>/);
  assert.match((await page('/location/cento/fiche-produit')).html, /noindex/);
  assert.strictEqual((await page('/location/inconnu')).status, 404);
  assert.strictEqual((await fetch(base + '/kits/', { redirect: 'manual' })).status, 301);
  const plan = await page('/sitemap.xml');
  assert.ok(plan.html.includes('/categorie/chaufferie</loc>') && plan.html.includes('/zones/valence</loc>'));
  assert.strictEqual((plan.html.match(/<loc>/g) || []).length, require('../location/pages').adresses().length);
  assert.match((await page('/robots.txt')).html, /Disallow: \/admin[\s\S]*Sitemap: http/);
  assert.strictEqual((await fetch(base + '/catalogue.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
});

test('avis Google : demandé seulement une fois le matériel rendu', () => {
  const M = require('../location/moteur');
  const r = { statut: 'sortie', historique: [] };
  assert.throws(() => M.modifierAdmin(r, { avisDemande: true }, {}), /rendu/);
  r.statut = 'retournee';
  M.modifierAdmin(r, { avisDemande: true }, { maintenant: '2026-12-05T10:00:00.000Z' });
  assert.strictEqual(r.avisDemande, '2026-12-05T10:00:00.000Z');
  assert.match(r.historique[0].detail, /Avis/);
});

test('bureaux de contrôle : étalonnage affiché, recherche « rapport », demande de certificats', async () => {
  const kh = { etalonnage: { certificat: true, unites: [{ serie: 'K1', validite: '2027-03-01' }, { serie: 'K2', validite: '2026-12-20' }, { serie: 'K3', validite: '2026-01-01' }, { serie: 'K4' }] } };
  assert.deepStrictEqual(C.etalonnage(kh, '2026-12-14').unites.map(u => u.etat), ['valide', 'bientot', 'expiree', 'inconnue']);
  const lignes = C.etalonnageLignes(kh, '2026-12-14');
  assert.match(lignes[0], /Certificat d'étalonnage remis/);
  assert.ok(lignes.includes('N° de série K1 : étalonnage valide jusqu\'au 01/03/2027'));
  assert.ok(lignes.includes('N° de série K3 : en cours de réétalonnage'));
  assert.match(C.etalonnageLignes(C.materiel('rcc')).join(' '), /indiqués sur le bon de location/);
  assert.strictEqual(C.etalonnage(C.materiel('camera')), null);
  assert.deepStrictEqual(B.trouver('rapport', { grandeur: 'air' }).ok.map(x => x.materiel.id), ['valise-aeraulique', 'cones', 'balometre']);
  assert.deepStrictEqual(B.trouver('rapport', { grandeur: 'video' }).ok.map(x => x.materiel.id), ['camera']);
  const M = require('../location/moteur');
  const l = C.ajouterJours(lundi(), 21);
  const demande = { lignes: [{ materiel: 'enregistreurs-th', qte: 1, debut: l, fin: l }], assurance: true, cgl: true, livraison: { zone: 'agence' }, client };
  assert.strictEqual(M.creer({ ...demande, certificats: true }, { numero: 'T1' }).certificats, true);
  assert.strictEqual(M.creer(demande, { numero: 'T2' }).certificats, undefined);
  assert.match(await (await fetch(base + '/location/enregistreurs-th')).text(), /Étalonnage et traçabilité/);
});
