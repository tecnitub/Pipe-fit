// Construit la démonstration de la location sans serveur : deux pages autonomes (site + administration) qui partagent
// le stockage de l'appareil. Réservations simulées par location/demo-backend.js : rien n'est envoyé.
// Usage : node location/build-demo.js [dossier-de-sortie]   (défaut : dist/location-demo)
const fs = require('node:fs');
const path = require('node:path');

const ici = __dirname;
const sortie = path.resolve(process.argv[2] || path.join(ici, '..', 'dist', 'location-demo'));
const lire = f => fs.readFileSync(path.join(ici, f), 'utf8');
const script = code => `<script>\n${code.replace(/<\/script/gi, '<\\/script')}\n</script>`;
// Logos SVG intégrés en data: (le site publié n'a pas de dossier logo/)
const svg = f => `data:image/svg+xml;base64,${fs.readFileSync(path.join(ici, 'public', 'logo', f)).toString('base64')}`;
const logo = svg('icone-tecniloc.svg');
const avecLogo = s => s.replace(/(["'])logo\/([\w-]+\.svg)\1/g, (_, q, f) => `${q}${svg(f)}${q}`);
// Photos fabricant intégrées en data: (référencées 'photos/<id>.jpg' dans catalogue.js)
const avecPhotos = s => s.replace(/(["'])photos\/([\w-]+\.jpg)\1/g, (_, q, f) => `${q}data:image/jpeg;base64,${fs.readFileSync(path.join(ici, 'public', 'photos', f)).toString('base64')}${q}`);
const corps = html => html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.indexOf('</body>')).replace(/<script src="[^"]+"><\/script>\s*/g, '').trim();

const styleDemo = `
.bandeau-demo { background: #fde68a; color: #713f12; font-size: .82rem; padding: 7px 16px; display: flex; gap: 8px 14px; flex-wrap: wrap; justify-content: center; align-items: center; text-align: center; }
.bandeau-demo a, .bandeau-demo button { color: #713f12; font: inherit; font-weight: 700; background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; min-height: 0; }
.entete { top: env(safe-area-inset-top, 0px); }
.toast { bottom: calc(24px + env(safe-area-inset-bottom, 0px)); }`;
const bandeau = lien => `<div class="bandeau-demo"><span>Démonstration : les réservations restent sur cet appareil, rien n'est envoyé.</span>${lien}<button type="button" data-demo="reinitialiser">Remettre à zéro</button></div>`;
const reinit = `document.addEventListener('click', e => { if (e.target.closest('[data-demo="reinitialiser"]')) { window.DemoLocation.reinitialiser(); try { ['tecnitub-location-panier', 'tecnitub-location-derniere', 'tecnitub-location-dates', 'tecnitub-location-conso'].forEach(k => localStorage.removeItem(k)); } catch (er) {} location.reload(); } });`;
const communs = [script(avecPhotos(lire('catalogue.js'))), script(lire('besoins.js')), script(lire('zones.js')), script(lire('services.js')), script(lire('chantiers.js')), script(lire('pages.js')), script(lire('moteur.js')), script(lire('demo-backend.js')), script(reinit)];

// Site public (contenu seul : la page d'accueil de l'artefact reçoit son squelette HTML à la publication)
const site = [
  '<meta charset="utf-8">',
  '<title>Tecniloc démo</title>',
  `<link rel="icon" href="${logo}">`,
  `<style>\n${lire('public/css/location.css')}\n${styleDemo}\n</style>`,
  bandeau('<a href="admin.html">Ouvrir l\'administration</a><span>Espace pro : pro@exemple.fr, code DEMO-2026.</span>'),
  avecLogo(corps(lire('public/index.html'))),
  ...communs,
  script(lire('public/js/pictos.js')),
  script(avecLogo(lire('public/js/location.js'))),
].join('\n');

// Administration : document complet (servi tel quel à côté du site)
const admin = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Administration Tecniloc démo</title>
<link rel="icon" href="${logo}">
<style>\n${lire('public/css/location.css')}\n${lire('public/css/admin.css')}\n${styleDemo}\nbody { margin: 0; }\n</style>
</head>
<body class="admin">
${bandeau('<a href="#" data-retour>Retour au site</a><span>Mot de passe : au choix.</span>')}
${avecLogo(corps(lire('public/admin.html'))).replace('<a href="./" class="marque">', '<a href="#" class="marque" data-retour>')}
${communs.join('\n')}
${script("document.addEventListener('click', e => { if (e.target.closest('[data-retour]')) { e.preventDefault(); location.href = './'; } });")}
${script(lire('public/js/admin.js'))}
</body>
</html>`;

fs.mkdirSync(sortie, { recursive: true });
fs.writeFileSync(path.join(sortie, 'index.html'), site);
fs.writeFileSync(path.join(sortie, 'admin.html'), admin);
for (const f of ['index.html', 'admin.html']) console.log(`Démo location : ${path.join(sortie, f)} (${Math.round(fs.statSync(path.join(sortie, f)).size / 1024)} Ko)`);
