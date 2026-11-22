// Petit serveur pour utiliser Paysage CRM sur le réseau local (téléphone et ordinateur).
// Usage : node paysage/serve.js [port]   (défaut 3200) puis ouvrir http://ADRESSE-DU-PC:3200
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const dir = __dirname;
const port = Number(process.argv[2] || process.env.PORT || 3200);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.normalize(path.join(dir, rel));
  if (!file.startsWith(dir + path.sep) || /(^|[\\/])(serve|build)\.js$/.test(file)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Introuvable'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(port, () => console.log(`Paysage CRM : http://localhost:${port}`));
