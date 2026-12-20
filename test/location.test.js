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

test('longue durée : remise par paliers, 365 jours en ligne', () => {
  const m = C.materiel('sertisseuse'), l = lundi();
  const p = j => C.prixUnitaire(m, l, C.ajouterJours(l, j - 1));
  assert.strictEqual(p(27).formule.includes('longue durée'), false);
  assert.match(p(28).formule, /− 10 % longue durée/);
  assert.match(p(90).formule, /− 15 % longue durée/);
  assert.match(p(180).formule, /− 20 % longue durée/);
  assert.strictEqual(p(91).montant, Math.round((13 * 200) * 0.85 * 100) / 100);
  assert.doesNotThrow(() => C.controlerPeriode(l, C.ajouterJours(l, 364)));
  assert.throws(() => C.controlerPeriode(l, C.ajouterJours(l, 365)), /devis/);
  assert.match(C.texteRemises(), /−10 % dès 4 semaines, −15 % dès 3 mois, −20 % dès 6 mois/);
});

test('services : demandes de prestation, compte pro accepté, remise seulement pour le client connecté à son espace pro', async () => {
  const contact = { nom: 'Client services', tel: '06 11 22 33 44', email: 'achat@bureau-exemple.fr' };
  // Demandes refusées : type inconnu, prestation inconnue, compte pro sans SIRET
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'autre' })).status, 400);
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'prestation', cp: '07100', ville: 'Annonay', details: { prestation: 'inconnue' } })).status, 400);
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'compte-pro', societe: 'Bureau Exemple', details: {} })).status, 400);
  const pr = await json('/api/demandes', { ...contact, type: 'prestation', cp: '07100', ville: 'Annonay', details: { prestation: 'thermographie', quantite: '1 appartement' } });
  assert.strictEqual(pr.status, 201);
  assert.match(pr.body.numero, /^DEM-\d{4}-\d{4}$/);
  const cp = await json('/api/demandes', { ...contact, type: 'compte-pro', societe: 'Bureau Exemple', siret: '123 456 789 00011', details: { activite: 'Bureau de contrôle, diagnostic', mensuelle: true } });
  assert.strictEqual(cp.status, 201);

  const cookie = (await json('/api/admin/login', { password: 'mot-de-passe-test' })).headers.get('set-cookie').split(';')[0];
  const h = { headers: { Cookie: cookie } };
  const d = (await json('/api/admin/donnees', null, h)).body;
  assert.ok(d.demandes.some(x => x.numero === pr.body.numero && x.details.nom.startsWith('Thermographie')));
  // Ouverture du compte : remise obligatoire, 30 % au plus
  const url = `/api/admin/demandes/${cp.body.numero}`;
  assert.strictEqual((await json(url, { statut: 'acceptee' }, { method: 'PUT', ...h })).status, 400);
  assert.strictEqual((await json(url, { remise: 40, statut: 'acceptee' }, { method: 'PUT', ...h })).status, 400);
  const ok = await json(url, { remise: 10, statut: 'acceptee' }, { method: 'PUT', ...h });
  assert.strictEqual(ok.body.statut, 'acceptee');
  assert.strictEqual(ok.body.remise, 0.1);

  const l = C.ajouterJours(lundi(), 21);
  const resa = { lignes: [{ materiel: 'filiere', qte: 1, debut: l, fin: C.ajouterJours(l, 2) }], assurance: false, attestation: true, cgl: true, livraison: { zone: 'agence' } };
  const sans = C.totaliser(resa.lignes, { livraison: 'agence' }, { admin: true });
  // Sans connexion à l'espace pro : pas de remise, même avec l'adresse e-mail du compte
  const sansConnexion = await json('/api/reservations', { ...resa, lignes: [{ ...resa.lignes[0], debut: C.ajouterJours(l, 4), fin: C.ajouterJours(l, 4) }], client: { ...contact } });
  assert.strictEqual(sansConnexion.status, 201);
  assert.strictEqual(sansConnexion.body.remisePro, undefined);
  // Connecté à l'espace pro avec le code remis par l'agence : remise appliquée
  const code = (await json(`/api/admin/demandes/${cp.body.numero}/acces`, {}, h)).body.code;
  const sid = (await json('/api/pro/login', { email: contact.email, code })).headers.get('set-cookie').split(';')[0];
  const r = await json('/api/reservations', { ...resa, client: { ...contact, email: 'ACHAT@bureau-exemple.fr' } }, { headers: { Cookie: sid } });
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual(r.body.remisePro, { taux: 0.1, montant: Math.round(sans.location * 10) / 100 });
  assert.strictEqual(r.body.ht, Math.round(sans.location * 90) / 100);
  const admin = (await json('/api/admin/donnees', null, h)).body.reservations.find(x => x.numero === r.body.numero);
  assert.strictEqual(admin.comptePro.societe, 'Bureau Exemple');
  // Une autre adresse n'a pas de remise
  // Connecté mais une autre adresse : pas de remise
  const autre = await json('/api/reservations', { ...resa, lignes: [{ ...resa.lignes[0], debut: C.ajouterJours(l, 7), fin: C.ajouterJours(l, 7) }], client: { ...contact, email: 'autre@exemple.fr' } }, { headers: { Cookie: sid } });
  assert.strictEqual(autre.body.remisePro, undefined);
});

test('occasion : annonce publiée par l\'agence, demande d\'achat, annonce vendue retirée du site', async () => {
  const cookie = (await json('/api/admin/login', { password: 'mot-de-passe-test' })).headers.get('set-cookie').split(';')[0];
  const h = { headers: { Cookie: cookie } };
  assert.strictEqual((await json('/api/admin/annonces', { titre: 'Sans prix' })).status, 401);
  assert.strictEqual((await json('/api/admin/annonces', { titre: 'Sans prix' }, h)).status, 400);
  const a = (await json('/api/admin/annonces', { materiel: 'tig', prix: '650', annee: '2022', etat: 'Très bon état', description: 'Révisé' }, h)).body;
  assert.strictEqual(a.titre, C.materiel('tig').nom);
  const pub = (await json('/api/annonces')).body.annonces.find(x => x.id === a.id);
  assert.strictEqual(pub.photo, C.materiel('tig').photo || null);
  const page = await (await fetch(base + '/occasion')).text();
  assert.ok(page.includes('650 €'));
  const contact = { nom: 'Acheteur', tel: '06 22 33 44 55' };
  const dem = await json('/api/demandes', { ...contact, type: 'occasion', details: { annonce: a.id, offre: '600' } });
  assert.strictEqual(dem.status, 201);
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'occasion', details: { recherche: 'Palan 2 t' } })).status, 201);
  assert.strictEqual((await json(`/api/admin/annonces/${a.id}`, { statut: 'vendue' }, { method: 'PUT', ...h })).body.statut, 'vendue');
  assert.ok(!(await json('/api/annonces')).body.annonces.some(x => x.id === a.id));
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'occasion', details: { annonce: a.id } })).status, 400);
  assert.strictEqual((await json(`/api/admin/annonces/${a.id}`, null, { method: 'DELETE', ...h })).status, 200);
});

test('services : contrat saisonnier, longue durée, pages et plan du site', async () => {
  const contact = { nom: 'Gestionnaire', tel: '04 11 22 33 44', email: 'syndic@exemple.fr' };
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'saisonnier', details: { sites: 3 } })).status, 400); // ville obligatoire
  const s = await json('/api/demandes', { ...contact, type: 'saisonnier', cp: '07100', ville: 'Annonay', details: { typeSite: 'Logements collectifs', sites: '3', kw: '250', astreinte: true } });
  assert.strictEqual(s.status, 201);
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'longue-duree', details: { materiels: '', mois: 6 } })).status, 400);
  assert.strictEqual((await json('/api/demandes', { ...contact, type: 'longue-duree', details: { materiels: '2 sertisseuses', mois: 14 } })).status, 201);
  const plan = await (await fetch(base + '/sitemap.xml')).text();
  for (const u of ['/services', '/prestations', '/prestations/equilibrage-aeraulique', '/compte-pro', '/location-longue-duree', '/occasion', '/chauffage-saisonnier']) {
    assert.ok(plan.includes(`${u}</loc>`), u);
    const r = await fetch(base + u);
    assert.strictEqual(r.status, 200, u);
    const html = await r.text();
    assert.ok(html.includes('id="zone-demande"') || u === '/services', u);
  }
  assert.strictEqual((await fetch(base + '/prestations/inconnue')).status, 404);
  const presta = await (await fetch(base + '/prestations/thermographie')).text();
  assert.ok(presta.includes('"@type":"Service"') && presta.includes('/location/camera-thermique'));
});

const K = require('../location/chantiers');
test('assistant chantier : lot de matériel, durée conseillée, consommables chiffrés au catalogue', () => {
  const s = K.estimer('sertissage', { mat: 'cuivre', d: '28', raccords: '1200', equipes: '1', epreuve: true });
  assert.deepStrictEqual(s.lignes.map(l => l.materiel), ['sertisseuse', 'pinces-m', 'cento', 'pompe-epreuve', 'enregistreur-pression']);
  assert.strictEqual(s.joursConseilles, 9); // 1 200 raccords à 150 par jour + 1 jour d'épreuve
  const molettes = s.consommables.find(x => x.nom.startsWith('Molette de coupe Cu-INOX'));
  assert.strictEqual(molettes.qte, 2); // 1 200 coupes / 500, une molette fournie
  assert.strictEqual(molettes.montant, 230);
  // Multicouche Ø 63 : pinces profil TH, molette V
  assert.ok(K.estimer('sertissage', { mat: 'multicouche', d: 63 }).lignes.some(l => l.materiel === 'pinces-th'));
  // Tuyauterie inox DN 200 : coupe orbitale 222, chanfrein orbital, argon et baguettes inox ; deux équipes bornées au parc
  const t = K.estimer('tuyauterie-soudee', { mat: 'inox', d: 219.1, ep: 3.76, soudures: 30, equipes: 2 });
  assert.deepStrictEqual(t.lignes.map(l => [l.materiel, l.qte]), [['coupe-orbitale-222', 1], ['chanfrein-orbital', 1], ['tig', 1], ['affuteuse', 1]]);
  assert.ok(t.conseils.some(c => /1 au parc, 2 demandés/.test(c)));
  assert.ok(t.consommables.some(x => x.nom.startsWith('Baguette d\'apport inox')) && t.consommables.some(x => x.nom === 'Argon : gaz consommé'));
  assert.strictEqual(t.totalConso, Math.round(t.consommables.reduce((a, x) => a + x.montant, 0) * 100) / 100);
  // Consommables à la journée : selon la durée choisie
  assert.strictEqual(K.estimer('tuyauterie-soudee', {}, 12).consommables.find(x => x.parJour).qte, 12);
  // Hors parc : conseil plutôt que matériel
  assert.deepStrictEqual(K.estimer('vanne-sans-vidange', { d: 88.9 }).lignes, []);
  assert.strictEqual(K.estimer('inconnu', {}), null);
  // Contrôle des consommables d'une réservation : seulement ceux des matériels réservés, prix du catalogue
  const c = K.controler([{ materiel: 'tig', nom: 'Argon : gaz consommé', qte: 3, prix: 0 }, { materiel: 'cento', nom: 'Molette de coupe St (acier, fonte SML)', qte: 1 }, { materiel: 'tig', nom: 'inventé', qte: 1 }], [{ materiel: 'tig' }]);
  assert.deepStrictEqual(c, [{ materiel: 'tig', nom: 'Argon : gaz consommé', unite: 'm³', prix: 15, qte: 3, montant: 45 }]);
});

test('assistant chantier : consommables joints à la réservation, hors total, pages référencées', async () => {
  const l = C.ajouterJours(lundi(), 35);
  const lignes = [{ materiel: 'filiere', qte: 1, debut: l, fin: C.ajouterJours(l, 1) }];
  const r = await json('/api/reservations', { lignes, consommables: [{ materiel: 'filiere', nom: 'Huile de coupe, bidon 5 L', qte: 2 }, { materiel: 'tig', nom: 'Argon : gaz consommé', qte: 4 }],
    assurance: false, attestation: true, cgl: true, livraison: { zone: 'agence' }, client });
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual(r.body.consommables.map(x => [x.nom, x.qte, x.montant]), [['Huile de coupe, bidon 5 L', 2, 96]]);
  assert.strictEqual(r.body.consommablesEstimes, 96);
  assert.strictEqual(r.body.ht, C.totaliser(lignes, { livraison: 'agence' }, { admin: true }).ht); // facturés au réel : hors total
  const plan = await (await fetch(base + '/sitemap.xml')).text();
  for (const u of ['/chantier', '/chantier/sertissage', '/chantier/tuyauterie-soudee', '/references']) {
    assert.ok(plan.includes(`${u}</loc>`), u);
    assert.strictEqual((await fetch(base + u)).status, 200, u);
  }
  const page = await (await fetch(base + '/chantier/acier-filete')).text();
  assert.ok(page.includes('Huile de coupe') && page.includes('Durée conseillée'));
  assert.ok(!plan.includes('/espace-pro<'));
  assert.match(await (await fetch(base + '/espace-pro')).text(), /noindex/);
});

test('avis et références : saisis par l\'agence, masquables, publiés sur le site', async () => {
  const cookie = (await json('/api/admin/login', { password: 'mot-de-passe-test' })).headers.get('set-cookie').split(';')[0];
  const h = { headers: { Cookie: cookie } };
  assert.strictEqual((await json('/api/admin/vitrine', { type: 'avis', auteur: 'Marc D.', note: 5, texte: 'Parfait' })).status, 401);
  assert.strictEqual((await json('/api/admin/vitrine', { type: 'avis', auteur: 'Marc D.', note: 6, texte: 'Parfait' }, h)).status, 400);
  assert.strictEqual((await json('/api/admin/vitrine', { type: 'reference', titre: 'Sans description' }, h)).status, 400);
  const a = (await json('/api/admin/vitrine', { type: 'avis', auteur: 'Marc D.', societe: 'Plomberie Test', note: 5, texte: 'Sertisseuse prête à l\'heure <b>', date: '2026-11', source: 'Google' }, h)).body;
  const ref = (await json('/api/admin/vitrine', { type: 'reference', titre: 'Équilibrage d\'un collège', lieu: 'Annonay (07)', annee: '2026', nature: 'prestation', prestation: 'equilibrage-aeraulique',
    materiels: ['balometre', 'inconnu'], description: '180 bouches en 4 jours' }, h)).body;
  assert.deepStrictEqual(ref.materiels, ['balometre']);
  assert.strictEqual((await json('/api/admin/google', { note: '4,8', nombre: '27', url: 'javascript:alert(1)' }, { method: 'PUT', ...h })).status, 400);
  assert.deepStrictEqual((await json('/api/admin/google', { note: '4,8', nombre: '27', url: 'https://g.page/r/test' }, { method: 'PUT', ...h })).body.google, { note: 4.8, nombre: 27, url: 'https://g.page/r/test' });
  const v = (await json('/api/vitrine')).body;
  assert.ok(v.avis.some(x => x.id === a.id) && v.references.some(x => x.id === ref.id) && v.google.nombre === 27);
  const accueil = await (await fetch(base + '/')).text();
  assert.ok(accueil.includes('Ils nous font confiance') && accueil.includes('&lt;b&gt;') && accueil.includes('sur 27 avis Google'));
  assert.ok((await (await fetch(base + '/location/balometre')).text()).includes('Équilibrage d&#39;un collège'));
  assert.ok((await (await fetch(base + '/prestations/equilibrage-aeraulique')).text()).includes('Équilibrage d&#39;un collège'));
  assert.ok(!(await (await fetch(base + '/location/sertisseuse')).text()).includes('Équilibrage d&#39;un collège'));
  // Masqué : retiré du site
  await json(`/api/admin/vitrine/${a.id}`, { visible: false }, { method: 'PUT', ...h });
  assert.ok(!(await json('/api/vitrine')).body.avis.some(x => x.id === a.id));
  assert.strictEqual((await json(`/api/admin/vitrine/${ref.id}`, null, { method: 'DELETE', ...h })).status, 200);
  assert.ok(!(await (await fetch(base + '/references')).text()).includes('Équilibrage d&#39;un collège'));
});

test('espace client pro : code d\'accès remis par l\'agence, réservations et synthèse du compte seulement', async () => {
  const cookie = (await json('/api/admin/login', { password: 'mot-de-passe-test' })).headers.get('set-cookie').split(';')[0];
  const h = { headers: { Cookie: cookie } };
  const contact = { nom: 'Gérant', tel: '04 22 33 44 55', email: 'compta@pro-exemple.fr', societe: 'Pro Exemple', siret: '98765432100012' };
  const dem = (await json('/api/demandes', { ...contact, type: 'compte-pro', details: { mensuelle: true } })).body;
  // Pas de code tant que le compte n'est pas ouvert
  assert.strictEqual((await json(`/api/admin/demandes/${dem.numero}/acces`, {}, h)).status, 400);
  await json(`/api/admin/demandes/${dem.numero}`, { remise: 15, statut: 'acceptee' }, { method: 'PUT', ...h });
  const code = (await json(`/api/admin/demandes/${dem.numero}/acces`, {}, h)).body.code;
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  const d = (await json('/api/admin/donnees', null, h)).body;
  assert.ok(d.acces.some(x => x.email === contact.email && !x.hash));

  const l = C.ajouterJours(lundi(), 42);
  const resa = { lignes: [{ materiel: 'balometre', qte: 1, debut: l, fin: C.ajouterJours(l, 2) }], assurance: false, attestation: true, cgl: true, livraison: { zone: 'agence' }, chantier: 'EHPAD', reference: 'BC-7' };
  const log0 = await json('/api/pro/login', { email: contact.email, code });
  const r = (await json('/api/reservations', { ...resa, client: { ...contact } }, { headers: { Cookie: log0.headers.get('set-cookie').split(';')[0] } })).body;
  assert.strictEqual(r.remisePro.taux, 0.15);
  await json('/api/reservations', { ...resa, lignes: [{ ...resa.lignes[0], debut: C.ajouterJours(l, 7), fin: C.ajouterJours(l, 7) }], client: { ...client, email: 'autre-client@exemple.fr' } });

  assert.strictEqual((await json('/api/pro/donnees')).status, 401);
  assert.strictEqual((await json('/api/pro/login', { email: contact.email, code: 'AAAA-AAAA' })).status, 401);
  const log = await json('/api/pro/login', { email: contact.email.toUpperCase(), code: code.toLowerCase().replace('-', ' ') });
  assert.strictEqual(log.status, 200);
  const pro = { headers: { Cookie: log.headers.get('set-cookie').split(';')[0] } };
  assert.match(log.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const v = (await json('/api/pro/donnees', null, pro)).body;
  assert.strictEqual(v.compte.remise, 0.15);
  assert.deepStrictEqual(v.reservations.map(x => x.numero), [r.numero]);
  assert.strictEqual(v.reservations[0].reference, 'BC-7');
  assert.ok(v.reservations[0].lignes[0].etalonnage);
  assert.deepStrictEqual(v.synthese, [{ mois: l.slice(0, 7), reservations: 1, ht: r.ht, remise: r.remisePro.montant }]);
  assert.ok(v.demandes.some(x => x.numero === dem.numero));
  // La session admin ne donne pas accès à l'espace pro, et inversement
  assert.strictEqual((await json('/api/pro/donnees', null, h)).status, 401);
  assert.strictEqual((await json('/api/admin/donnees', null, pro)).status, 401);
  // Nouveau code : l'ancien ne marche plus, la session est fermée
  const code2 = (await json(`/api/admin/demandes/${dem.numero}/acces`, {}, h)).body.code;
  assert.notStrictEqual(code2, code);
  assert.strictEqual((await json('/api/pro/donnees', null, pro)).status, 401);
  assert.strictEqual((await json('/api/pro/login', { email: contact.email, code })).status, 401);
  // Compte fermé : connexion refusée
  await json(`/api/admin/demandes/${dem.numero}`, { statut: 'sansSuite' }, { method: 'PUT', ...h });
  assert.strictEqual((await json('/api/pro/login', { email: contact.email, code: code2 })).status, 401);
});

test('administration : ajout et modification d\'un matériel, documents et certificats d\'étalonnage', async () => {
  const cookie = (await json('/api/admin/login', { password: 'mot-de-passe-test' })).headers.get('set-cookie').split(';')[0];
  const h = { headers: { Cookie: cookie } };
  const deposer = (buf, type, acces) => fetch(`${base}/api/admin/fichiers?acces=${acces}`, { method: 'POST', headers: { 'Content-Type': type, Cookie: cookie }, body: buf }).then(async r => ({ status: r.status, body: await r.json() }));
  const pdf = Buffer.from('%PDF-1.4\n% test\n'), png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  // Dépôt réservé à l'agence, contenu contrôlé
  assert.strictEqual((await fetch(`${base}/api/admin/fichiers`, { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: pdf })).status, 401);
  assert.strictEqual((await deposer(Buffer.from('<html>'), 'application/pdf', 'public')).status, 400);
  assert.strictEqual((await deposer(pdf, 'text/html', 'public')).status, 415);
  const photo = (await deposer(png, 'image/png', 'public')).body.fichier;
  assert.match(photo, /^fichiers\/[0-9a-f-]{36}\.png$/);
  assert.strictEqual((await fetch(`${base}/${photo}`)).headers.get('content-type'), 'image/png');

  // Ajout d'un matériel : en ligne aussitôt (fiche, catalogue servi au navigateur)
  const fiche = { nom: 'Carotteuse Hilti DD 150', cat: 'percage', marque: 'Hilti', parc: 2, valeur: 3000, jour: 60, resume: 'Carottage béton jusqu\'à 162 mm', caracs: 'Ø 8 à 162 mm\nMoteur 2 500 W', conso: 'Couronne Ø 52 ; 85 ; pièce', photo };
  assert.strictEqual((await json('/api/admin/materiels', { ...fiche, jour: '' }, h)).status, 400);
  if (!C.CATEGORIES.some(c => c.id === fiche.cat)) fiche.cat = C.CATEGORIES[0].id;
  const a = await json('/api/admin/materiels', fiche, h);
  assert.strictEqual(a.status, 201);
  assert.strictEqual(a.body.id, 'carotteuse-hilti-dd-150');
  assert.strictEqual(a.body.materiel.semaine, 240);
  assert.strictEqual(a.body.materiel.caution, 900);
  assert.ok((await fetch(`${base}/location/${a.body.id}`)).status === 200);
  assert.ok((await (await fetch(`${base}/catalogue.js`)).text()).includes('carotteuse-hilti-dd-150'));
  // Modification d'une fiche d'origine, puis retour à l'origine
  const tig = C.materiel('tig'), jour = tig.jour;
  const champs = { ...tig, caracs: tig.caracs.join('\n'), plage: tig.plage.join('\n'), inclus: tig.inclus.join('\n'), conso: tig.conso.map(c => `${c.nom} ; ${c.prix} ; ${c.unite}`).join('\n'), photo: '', fiche: '', weekend: '', semaine: '', caution: '', etalonnage: '' };
  assert.strictEqual((await json('/api/admin/materiels/tig', { ...champs, jour: jour + 5 }, { method: 'PUT', ...h })).body.materiel.jour, jour + 5);
  assert.strictEqual(C.materiel('tig').jour, jour + 5);
  assert.strictEqual((await json('/api/admin/materiels/tig', null, { method: 'DELETE', ...h })).status, 200);
  assert.strictEqual(C.materiel('tig').jour, jour);
  // Retiré de la location : plus réservable, la fiche reste pour l'historique
  await json(`/api/admin/materiels/${a.body.id}`, { ...fiche, retire: true }, { method: 'PUT', ...h });
  assert.ok(!C.MATERIELS.some(m => m.id === a.body.id) && C.materiel(a.body.id));
  const l = C.ajouterJours(lundi(), 35);
  const resa = { lignes: [{ materiel: a.body.id, qte: 1, debut: l, fin: l }], assurance: false, attestation: true, cgl: true, livraison: { zone: 'agence' }, client };
  assert.strictEqual((await json('/api/reservations', resa)).status, 400);
  assert.strictEqual((await json(`/api/admin/materiels/${a.body.id}`, null, { method: 'DELETE', ...h })).status, 200);
  assert.ok(!C.materiel(a.body.id));

  // Certificat d'étalonnage : privé, remplace le précédent, visible par le client pro qui loue l'appareil
  const vieux = (await deposer(pdf, 'application/pdf', 'prive')).body.fichier, neuf = (await deposer(pdf, 'application/pdf', 'prive')).body.fichier;
  assert.match(neuf, /^[0-9a-f-]{36}\.pdf$/);
  assert.strictEqual((await fetch(`${base}/fichiers/${neuf}`)).status, 404);
  const doc = { materiel: 'camera-thermique', type: 'etalonnage', serie: 'SN-872-001', organisme: 'Testo Industrial Services', nomFichier: 'certificat.pdf' };
  const hier = C.ajouterJours(C.aujourdhui(), -1);
  assert.strictEqual((await json('/api/admin/documents', { ...doc, fichier: neuf, date: hier }, h)).status, 400); // validité manquante
  const d1 = (await json('/api/admin/documents', { ...doc, fichier: vieux, date: C.ajouterJours(hier, -360), validite: C.ajouterJours(hier, 5) }, h)).body;
  const d2 = await json('/api/admin/documents', { ...doc, fichier: neuf, date: hier, validite: C.ajouterJours(hier, 365) }, h);
  assert.strictEqual(d2.status, 201);
  const dd = (await json('/api/admin/donnees', null, h)).body;
  assert.ok(dd.documents.find(x => x.id === d1.id).archive);
  assert.deepStrictEqual(C.materiel('camera-thermique').etalonnage.unites, [{ serie: 'SN-872-001', validite: C.ajouterJours(hier, 365) }]);
  assert.strictEqual((await fetch(`${base}/api/admin/documents/${d2.body.id}/fichier`, h)).status, 200);
  assert.strictEqual((await fetch(`${base}/api/admin/documents/${d2.body.id}/fichier`)).status, 401);

  const contact = { nom: 'Contrôle', tel: '06 55 44 33 22', email: 'mesure@controle-exemple.fr' };
  const cp = await json('/api/demandes', { ...contact, type: 'compte-pro', societe: 'Contrôle Exemple', siret: '987 654 321 00012', details: {} });
  await json(`/api/admin/demandes/${cp.body.numero}`, { remise: 5, statut: 'acceptee' }, { method: 'PUT', ...h });
  const code = (await json(`/api/admin/demandes/${cp.body.numero}/acces`, {}, h)).body.code;
  const sid = (await json('/api/pro/login', { email: contact.email, code })).headers.get('set-cookie').split(';')[0];
  const r = await json('/api/reservations', { ...resa, lignes: [{ materiel: 'camera-thermique', qte: 1, debut: l, fin: C.ajouterJours(l, 1) }], client: contact }, { headers: { Cookie: sid } });
  assert.strictEqual(r.status, 201);
  assert.strictEqual((await json(`/api/admin/reservations/${r.body.numero}`, { series: { index: 0, series: ['SN-872-001'] } }, { method: 'PUT', ...h })).status, 200);
  const pro = (await json('/api/pro/donnees', null, { headers: { Cookie: sid } })).body;
  const ligne = pro.reservations.find(x => x.numero === r.body.numero).lignes[0];
  assert.deepStrictEqual(ligne.series, ['SN-872-001']);
  assert.deepStrictEqual(ligne.certificats.map(c => c.id), [d2.body.id]);
  assert.strictEqual((await fetch(`${base}/api/pro/documents/${d2.body.id}`, { headers: { Cookie: sid } })).status, 200);
  assert.strictEqual((await fetch(`${base}/api/pro/documents/${d1.id}`, { headers: { Cookie: sid } })).status, 404);
  assert.strictEqual((await fetch(`${base}/api/pro/documents/${d2.body.id}`)).status, 401);
  // Échéances : certificat expirant sous 30 jours, puis suppression
  assert.strictEqual((await json(`/api/admin/documents/${d2.body.id}`, null, { method: 'DELETE', ...h })).status, 200);
  const apres = (await json('/api/admin/donnees', null, h)).body;
  assert.ok(!apres.documents.find(x => x.id === d1.id).archive);
  assert.ok(apres.echeances.some(e => e.id === d1.id));
  await json(`/api/admin/reservations/${r.body.numero}`, { statut: 'annulee' }, { method: 'PUT', ...h });
  await json(`/api/admin/documents/${d1.id}`, null, { method: 'DELETE', ...h });
  assert.deepStrictEqual(C.materiel('camera-thermique').etalonnage.unites, []);
});
