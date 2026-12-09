// Captures pour le guide d'installation : serveur réel lancé sur une base temporaire vide (aucune donnée réelle).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const RACINE = path.join(__dirname, '..', '..'), OUT = path.join(__dirname, 'img');
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-guide-'));
const PORT = 3998, URL = `http://localhost:${PORT}`;
const MDP = 'Guide-installation-2026';
(async () => {
  const srv = spawn(process.execPath, [path.join(RACINE, 'server/server.js')], { env: { ...process.env, PORT: String(PORT), DB_FILE: path.join(TMP, 'pipefit.db'), SEED_DEMO: '0', DOCUMENTS_DIR: path.join(TMP, 'Documents') }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(URL + '/api/setup'); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
  const b = await chromium.launch(), erreurs = [];
  process.on('exit', () => { try { srv.kill(); } catch {} });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('pf-aide-auto', '0'); } catch {} });
  const habiller = () => p.evaluate(t => {
    const rep = v => v.split(t + '/Documents/Pièces jointes').join('\\\\NAS\\PipeFit\\Pièces jointes').split(t + '/Documents').join('D:\\PipeFit\\Documents').split(t + '/Sauvegardes').join('\\\\NAS\\PipeFit\\Sauvegardes').split(t).join('C:\\ProgramData\\PipeFitCRM\\data').split('localhost:3998').join('NOM-DU-SERVEUR:3000');
    document.querySelectorAll('input').forEach(i => { if (i.value) i.value = rep(i.value); });
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes(t) || n.nodeValue.includes('localhost:3998')) n.nodeValue = rep(n.nodeValue);
  }, TMP);
  const shot = async (nom, opts = {}) => { await habiller(); await p.addStyleTag({ content: '.toast,#toasts{display:none!important}' }); await p.waitForTimeout(opts.attente || 600);
    if (opts.sel) { const el = await p.$(opts.sel); if (el) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(OUT, nom + '.png') }); return; } erreurs.push('introuvable ' + opts.sel); }
    await p.screenshot({ path: path.join(OUT, nom + '.png') }); };
  // 1. Écran de première configuration
  await p.goto(URL); await p.waitForTimeout(1200);
  await p.fill('input[name=password]', MDP); await p.fill('input[name=confirm]', MDP);
  await shot('setup', { sel: '#setup-form' });
  await p.click('#setup-form button[type=submit]'); await p.waitForTimeout(2500);
  // 2. Page de connexion (après déconnexion)
  await ctx.clearCookies(); await p.goto(URL); await p.waitForTimeout(1500);
  await p.evaluate(() => { const d = document.querySelector('details.mdp-oublie'); if (d) d.open = true; });
  await shot('connexion', { sel: '.card.login' });
  await (await p.$$('input'))[0].fill('admin'); await p.fill('input[type=password]', MDP); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  // 3. Paramètres
  await p.evaluate(() => { location.hash = '#/parametres'; }); await p.waitForTimeout(2000);
  const titres = await p.$$eval('h2', hs => hs.map(h => h.textContent.trim()));
  console.log('titres', titres.join(' | '));
  const carteApres = async (nom, titre) => { await habiller(); const h = await p.evaluateHandle(t => [...document.querySelectorAll('h2')].find(h => h.textContent.trim().startsWith(t)), titre);
    const el = h.asElement(); if (!el) { erreurs.push('h2 ' + titre); return; }
    await p.evaluate(e => { e.id = 'cible-h2'; const s = e.nextElementSibling; if (s) s.id = 'cible-carte'; }, el);
    const box = await p.evaluate(() => { const a = document.getElementById('cible-h2').getBoundingClientRect(); let n = document.getElementById('cible-h2'), fin = a.bottom;
      for (let i = 0; i < 3 && (n = n.nextElementSibling) && n.tagName !== 'H2'; i++) fin = n.getBoundingClientRect().bottom; return { y: a.top + scrollY - 6, h: fin - a.top + 14 }; });
    await p.screenshot({ path: path.join(OUT, nom + '.png'), fullPage: true, clip: { x: 0, y: box.y, width: 1280, height: Math.min(box.h, 1400) } });
    await p.evaluate(() => { document.getElementById('cible-h2')?.removeAttribute('id'); document.getElementById('cible-carte')?.removeAttribute('id'); }); };
  await p.addStyleTag({ content: '.toast,#toasts{display:none!important}' });
  await carteApres('param-societe', 'Société');
  await carteApres('param-equipe', 'Équipe');
  await carteApres('param-comptes', 'Comptes utilisateurs');
  for (const t of titres) if (/Répertoire|Pièces jointes|Sécurité|Assistant|Appli des compagnons|Affichage|Planning dans Outlook|Mon compte/.test(t)) await carteApres('param-' + t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').toLowerCase().slice(0, 30), t);
  // Nouveau compte
  await p.click('#acc-add'); await p.waitForTimeout(800); await shot('nouveau-compte', { sel: '#modal-box' });
  await p.keyboard.press('Escape'); await p.evaluate(() => { try { Modal.close(); } catch {} });
  // Nouvelle personne
  await p.click('#u-add'); await p.waitForTimeout(800); await shot('nouvelle-personne', { sel: '#modal-box' });
  await p.evaluate(() => { try { Modal.close(); } catch {} });
  // E-mails et Microsoft 365
  await p.evaluate(() => { location.hash = '#/mails'; }); await p.waitForTimeout(2000);
  await shot('m365-connexion', { sel: '#mm-365' });
  await shot('m365-adresses', { sel: '#mm-adr' });
  await p.evaluate(() => { location.hash = '#/notifications?installer=1'; }); await p.waitForTimeout(1500);
  await shot('appli-telephone');
  console.log('erreurs', erreurs, fs.readdirSync(OUT).join(' '));
  await b.close(); srv.kill(); fs.rmSync(TMP, { recursive: true, force: true });
})();
