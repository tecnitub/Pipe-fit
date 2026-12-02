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

test('catalogue : 53 matériels (fichier + coupe orbitale Axxair), chaufferies livrées obligatoirement', () => {
  assert.strictEqual(C.MATERIELS.length, 53);
  assert.strictEqual(C.MATERIELS.reduce((s, m) => s + m.parc, 0), 65);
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
  assert.strictEqual(conf.body.lignes[0].montant, 140);
  const bl = await json('/api/admin/blocages', { materiel: 'camera', debut: C.ajouterJours(l, 2), fin: C.ajouterJours(l, 3), motif: 'Réparation' }, h);
  assert.strictEqual(bl.status, 201);
  const prol = await json(`/api/admin/reservations/${r.numero}`, { prolonger: { index: 0, fin: C.ajouterJours(l, 2) } }, { method: 'PUT', ...h });
  assert.strictEqual(prol.status, 409);
});
