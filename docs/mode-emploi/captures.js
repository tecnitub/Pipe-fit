// Captures d'écran de la démo pour le mode d'emploi imprimable (données de démonstration fictives)
const { chromium } = require('playwright');
const path = require('path');
const DIST = path.join(__dirname, '..', '..', 'dist'), OUT = path.join(__dirname, 'img');
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(), erreurs = [];
  async function ouvrir(fichier, compte, taille = { width: 1280, height: 800 }) {
    const p = await (await b.newContext({ viewport: taille, deviceScaleFactor: 2 })).newPage();
    p.on('pageerror', e => erreurs.push(`${fichier}: ${e.message}`));
    await p.goto(`file://${DIST}/${fichier}`); await p.waitForTimeout(1000);
    await p.evaluate(c => { localStorage.clear(); localStorage.setItem('pf-aide-auto', '0'); if (c) localStorage.setItem('pipefit-crm-demo-me', c); location.reload(); }, compte);
    await p.waitForTimeout(2200);
    if (await p.$('input[type=password]')) { await (await p.$$('input'))[0].fill('jacky'); await p.fill('input[type=password]', 'demo'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); }
    return p;
  }
  const shot = async (p, nom, hash, attente = 1500) => { if (hash) { await p.evaluate(h => { location.hash = typeof h === 'string' ? h : ''; }, hash); } await p.waitForTimeout(attente); await p.addStyleTag({ content: '.demo-banner,.bandeau-demo,.badge-demo,.toast,#toast,.toasts,#toasts{display:none!important}' }).catch(() => {}); await p.waitForTimeout(200); await p.screenshot({ path: path.join(OUT, `${nom}.png`) }); console.log('✓', nom); };

  // CRM bureau (chargée d'affaires)
  let p = await ouvrir('pipefit-crm-demo.html', 'acc-claire');
  await shot(p, 'crm-tableau-de-bord', '#/dashboard');
  await shot(p, 'crm-chantiers', '#/chantiers');
  const ch = await p.evaluate(() => { const a = Store.all('affaires').find(x => !x.archive && !(typeof estHorsDevis === 'function' && estHorsDevis(x))); return a ? `#/chantier/${a.id}` : '#/chantiers'; });
  await shot(p, 'crm-fiche-chantier', ch);
  await shot(p, 'crm-consultations', '#/consultations');
  await shot(p, 'crm-planning', '#/planning');
  // Appli compagnon (téléphone)
  p = await ouvrir('pipefit-crm-demo.html', 'acc-kevin', { width: 390, height: 780 });
  await shot(p, 'compagnon-heures', '#/pointage');
  await shot(p, 'compagnon-chantiers', '#/pointage/chantiers');
  // Études
  p = await ouvrir('etudes.html', '');
  await shot(p, 'etudes-accueil', '#/');
  const et = await p.evaluate(() => { const e = S.etudes.find(x => !x.modele && x.notes.length >= 3) || S.etudes.find(x => !x.modele); return e ? `#/etude/${e.id}` : '#/'; });
  await shot(p, 'etudes-etude', et, 2500);
  const note = await p.evaluate(h => { const id = h.split('/')[2], e = S.etudes.find(x => x.id === id), n = e && e.notes.find(x => x.type === 'pid'); return n ? `#/etude/${id}/${n.id}` : h; }, et);
  await shot(p, 'etudes-calcul', note, 2500);
  // DOE
  p = await ouvrir('doe.html', '');
  await shot(p, 'doe-accueil', '#/');
  console.log('erreurs', erreurs);
  await b.close();
})();
