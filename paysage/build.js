// Construit Paysage CRM en un seul fichier HTML autonome (sans serveur, utilisable hors ligne).
// Usage : node paysage/build.js [fichier-de-sortie]   (défaut : dist/paysage-crm.html)
const fs = require('node:fs');
const path = require('node:path');
const dir = __dirname;
const out = path.resolve(process.argv[2] || path.join(dir, '..', 'dist', 'paysage-crm.html'));
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const html = read('index.html');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const icone = 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64');
let page = html
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '')
  .replace('href="icon.svg"', `href="${icone}"`)
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${read('style.css')}\n</style>`)
  .replace(/<script src="[^"]+"><\/script>\n?/g, '');
const code = ['window.PAYSAGE_FICHIER_UNIQUE = true;', ...scripts.map(read)].map(c => `<script>\n${c.replace(/<\/script/gi, '<\\/script')}\n</script>`).join('\n');
page = page.replace('</body>', () => code + '\n</body>');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, page);
console.log(`Paysage CRM : ${out} (${Math.round(page.length / 1024)} Ko)`);
