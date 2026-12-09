// Mode d'emploi global de Pipe-Fit (CRM, appli des compagnons, Études, DOE), à imprimer : HTML A4 → PDF (Chromium).
// Contenu des écrans repris de l'aide intégrée (aide-contenu.js, rédigée d'après les écrans réels) ; chapitres généraux
// d'après le README et le guide d'installation. Captures : démonstration (données fictives).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const RACINE = path.join(__dirname, '..', '..'), ICI = __dirname, IMG = path.join(ICI, 'img');
const VERSION = JSON.parse(fs.readFileSync(path.join(RACINE, 'package.json'), 'utf8')).version;
const CRM = require(path.join(RACINE, 'public/js/aide-contenu.js'));
delete require.cache[require.resolve(path.join(RACINE, 'public/js/aide-contenu.js'))];
const ETU = require(path.join(RACINE, 'etudes/public/js/aide-contenu.js'));
const DOE = require(path.join(RACINE, 'doe/public/js/aide-contenu.js'));

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// « texte » → guillemets conservés ; ce qui est entre guillemets (noms de boutons) mis en évidence
const fmt = s => esc(s).replace(/«\s([^»]{1,60})\s»/g, '« <b>$1</b> »');
const img = (f, legende, cls = '') => fs.existsSync(path.join(IMG, f)) ? `<figure class="${cls}"><img src="file://${path.join(IMG, f)}"><figcaption>${esc(legende)}</figcaption></figure>` : '';

let numPartie = 0;
const sommaire = [];
function partie(titre, intro = '') {
  numPartie++; sommaire.push({ n: numPartie, titre, sous: [] });
  return `<section class="partie"><h1 id="p${numPartie}"><span class="num">${numPartie}</span>${esc(titre)}</h1>${intro ? `<p class="intro">${intro}</p>` : ''}`;
}
let numSous = 0;
function sous(titre) { numSous++; sommaire[sommaire.length - 1].sous.push(titre); return `<h2>${numPartie}.${sommaire[sommaire.length - 1].sous.length} ${esc(titre)}</h2>`; }

function rubrique(r, A, figure = '') {
  const titreLien = id => { const x = A.rubriques.find(y => y.id === id); return x ? x.titre : null; };
  const liens = (r.liens || []).map(titreLien).filter(Boolean);
  return `<div class="rubrique">${sous(r.titre)}
    ${r.but ? `<p class="but">${fmt(r.but)}</p>` : ''}
    ${figure}
    ${(r.actions || []).length ? `<h4>Ce que vous pouvez faire</h4><ul>${r.actions.map(a => `<li>${fmt(a)}</li>`).join('')}</ul>` : ''}
    ${(r.pieges || []).length ? `<div class="attention"><h4>⚠ À savoir</h4><ul>${r.pieges.map(a => `<li>${fmt(a)}</li>`).join('')}</ul></div>` : ''}
    ${liens.length ? `<p class="voir">Voir aussi : ${liens.map(esc).join(' · ')}</p>` : ''}</div>`;
}
function parcours(p) {
  return `<div class="parcours">${sous(`${p.titre} — ${p.profil || ''}`)}
    <ol>${p.etapes.map(e => `<li><b>${esc(e.titre)}</b> — ${fmt(e.texte)}</li>`).join('')}</ol></div>`;
}

const FIG_CRM = {
  accueil: img('crm-tableau-de-bord.png', 'Le tableau de bord du bureau'), chantiers: img('crm-chantiers.png', 'La liste des chantiers'),
  'fiche-chantier': img('crm-fiche-chantier.png', 'La fiche d\'un chantier (vue d\'ensemble)'), achats: img('crm-consultations.png', 'Achats : les consultations de fournisseurs'),
  planning: img('crm-planning.png', 'Le planning de la semaine'),
};
const FIG_CMP = { 'compagnon-heures': img('compagnon-heures.png', 'Mes heures (téléphone)', 'tel'), 'compagnon-chantiers': img('compagnon-chantiers.png', 'Mes chantiers et mes étapes (téléphone)', 'tel') };
const FIG_ETU = { accueil: img('etudes-accueil.png', 'Accueil d\'Études : portefeuille des études et modèles'), etude: img('etudes-etude.png', 'La page d\'une étude avec le guide « Reste à faire »'),
  schema: img('etudes-calcul.png', 'Un schéma de principe hydraulique (saisie et résultats)') };
const FIG_DOE = { accueil: img('doe-accueil.png', 'Liste des dossiers des ouvrages exécutés') };

let corps = '';
// ---------- 1. Pour commencer
corps += partie('Pour commencer', 'Pipe-Fit réunit la gestion de l\'entreprise, le travail sur le terrain, le bureau d\'études et les dossiers des ouvrages exécutés. Ce mode d\'emploi décrit chaque écran ; dans le logiciel, le bouton <b>? Aide</b> (ou la touche F1) affiche à tout moment l\'aide de l\'écran ouvert.');
corps += `${sous('Les quatre outils')}
<table><thead><tr><th>Outil</th><th>Pour qui</th><th>À quoi il sert</th><th>Adresse (par défaut)</th></tr></thead><tbody>
<tr><td><b>Pipe-Fit CRM</b></td><td>Bureau : direction, chargés d'affaires, administration</td><td>Clients, devis, chantiers, achats, stock, planning, heures, situations et factures, réception, contrats d'entretien</td><td>http://serveur:3000</td></tr>
<tr><td><b>Appli des compagnons</b></td><td>Compagnons, chefs d'équipe (téléphone)</td><td>Pointage, planning, chantiers, rapports avec photos et signature, matériel, frais, réserves, mises en service, fonctionne sans réseau</td><td>même adresse que le CRM, installée sur le téléphone</td></tr>
<tr><td><b>Pipe-Fit Études</b></td><td>Bureau d'études, chargés d'affaires</td><td>Notes de calcul CVC et tuyauterie, lecture du CCTP / DPGF, schémas, matériel retenu, armoire / GTC, métré, contrôle avant envoi</td><td>http://serveur:3200</td></tr>
<tr><td><b>Pipe-Fit DOE</b></td><td>Chargés d'affaires, bureau d'études</td><td>Dossier des ouvrages exécutés : fiches techniques, PV, maintenance, génération du PDF</td><td>http://serveur:3100</td></tr>
</tbody></table>
<p>Les quatre outils partagent les mêmes comptes et les mêmes chantiers : une étude ou un DOE se rattache à un chantier du CRM, et ce qui est fait dans l'un se retrouve dans les autres.</p>`;
corps += `${sous('Qui fait quoi : les comptes et les rôles')}
<table><thead><tr><th>Rôle</th><th>Droits</th></tr></thead><tbody>
<tr><td><b>Administrateur</b></td><td>Tout, dont les comptes, les paramètres de la société, la numérotation, les imports et les suppressions sensibles.</td></tr>
<tr><td><b>Chargé d'affaires</b></td><td>Clients, devis, chantiers, achats, planning, heures, situations et factures (une facture émise n'est plus modifiable), analyses ; accès à Études et au DOE.</td></tr>
<tr><td><b>Opérateur (compagnon)</b></td><td>Appli téléphone : ses heures, son planning, ses chantiers et ceux de son équipe, rapports, matériel, frais. Pas de prix ni de montants, sauf réglage contraire.</td></tr>
</tbody></table>
<p>Études et le DOE sont réservés au bureau (administrateur et chargé d'affaires). Un compagnon ne voit que les chantiers où lui-même ou un membre de son équipe est prévu au planning (± 30 jours par défaut, réglable dans Paramètres → Appli des compagnons). L'administrateur peut masquer des écrans par rôle ou par personne (Paramètres → Affichage par accès).</p>`;
corps += `${sous('Se connecter, changer ou retrouver son mot de passe')}
<ul><li>On se connecte avec son <b>identifiant</b> et son <b>mot de passe</b> Pipe-Fit, les mêmes pour le CRM, Études et le DOE.</li>
<li>Le mot de passe compte <b>10 caractères au moins</b> ; une courte phrase est idéale. Chacun le change dans Paramètres → Mon compte.</li>
<li>Après 5 essais erronés, la connexion est retardée de plus en plus longtemps : attendre, puis réessayer.</li></ul>
<div class="encadre"><h4>Mot de passe oublié</h4><ol>
<li>Demander à un <b>administrateur</b> : il change le mot de passe dans Paramètres → Comptes.</li>
<li>S'il s'agit du seul administrateur : <b>sur le serveur</b> où Pipe-Fit est installé, menu Démarrer → Pipe-Fit CRM → <b>« Mot de passe oublié »</b> (clic droit → Exécuter en tant qu'administrateur), ou le fichier <i>reinit-mot-de-passe.cmd</i> du dossier C:\\Program Files\\PipeFitCRM. Taper l'identifiant puis deux fois le nouveau mot de passe (il ne s'affiche pas). « --creer-admin » recrée un compte administrateur s'il n'en reste aucun.</li>
<li>Conseil : créer <b>deux comptes administrateurs</b> pour ne jamais être bloqué.</li></ol>
<p>Le lien « Mot de passe oublié ? » de la page de connexion rappelle cette marche à suivre.</p></div>`;
corps += `${sous('Installer l\'appli sur le téléphone des compagnons')}
<p>C'est le même logiciel que le bureau, installé comme une appli sur l'écran d'accueil : aucune boutique d'applications, aucune mise à jour à faire sur les téléphones.</p>
<ul><li><b>Android</b> : ouvrir l'adresse de Pipe-Fit dans <b>Chrome</b>, se connecter, menu ⋮ → <b>Installer l'application</b>.</li>
<li><b>iPhone</b> (iOS 16.4 ou plus) : ouvrir l'adresse dans <b>Safari</b>, se connecter, bouton Partager → <b>Sur l'écran d'accueil</b>, puis ouvrir Pipe-Fit depuis la nouvelle icône.</li>
<li>Accepter les <b>notifications</b> au premier lancement (planning modifié, documents transmis, réserves, étapes à suivre).</li>
<li><b>Sans réseau</b>, tout ce qui est saisi est gardé sur le téléphone et envoyé au retour du réseau (bandeau « Hors ligne · n saisie(s) en attente »).</li></ul>`;
corps += `${sous('Se repérer dans le logiciel')}
<ul><li><b>? Aide</b> (en haut de l'écran) ou <b>F1</b> : aide de l'écran ouvert, recherche dans toute l'aide, et <b>parcours de démarrage</b> qui montrent les éléments à l'écran pas à pas (voir partie 2).</li>
<li><b>Recherche globale</b> (🔍 en haut, Ctrl+K ou « / ») : chantier, client, devis, facture, commande, PV, personne… Un numéro, même incomplet, passe en tête.</li>
<li><b>Temps réel</b> : ce qu'un collègue modifie apparaît aussitôt ; si vous êtes en train de saisir, un bandeau « Rafraîchir » s'affiche au lieu d'effacer votre saisie.</li>
<li><b>Travail à plusieurs dans Études</b> : si deux personnes modifient la même étude, les changements qui portent sur des parties différentes sont réunis ; sinon un dialogue propose de choisir élément par élément. Chaque étude garde ses <b>versions</b> (bouton 🕘 Versions) et une corbeille des calculs supprimés.</li>
<li>Sur téléphone, les actions secondaires sont regroupées derrière « ⋯ Plus d'actions ».</li></ul>`;
corps += `${sous('Le fil d\'une affaire')}
<div class="fil">${['Devis', 'Devis accepté → chantier', 'Étude (Études)', 'Achats : consultations, commandes, réception', 'Planning et pointage', 'Situations et factures', 'Mise en service, réserves, réception', 'DOE', 'Contrat d\'entretien'].map((x, i) => `<span><b>${i + 1}</b> ${esc(x)}</span>`).join('<i>→</i>')}</div>
<p>Le guide « Reste à faire » de chaque étude suit ce fil de bout en bout, en 7 phases (Étude, Achats, Chantier, Mise en service, Réception, DOE, Exploitation) : il dit ce qui reste à faire, qui doit le faire et ce qui bloque.</p>`;
corps += '</section>';

// ---------- 2. Démarrer selon son profil
corps += partie('Démarrer selon votre profil', 'Les parcours de démarrage existent aussi à l\'écran : bouton ? Aide → « Parcours ». Ils mettent en évidence chaque élément dans le logiciel.');
[...CRM.parcours.filter(p => p.id === 'conducteur'), ...ETU.parcours, ...DOE.parcours, ...CRM.parcours.filter(p => p.id === 'compagnon'), ...CRM.parcours.filter(p => p.id === 'admin')].forEach(p => { corps += parcours(p); });
corps += '</section>';

// ---------- 3. CRM
corps += partie('Pipe-Fit CRM (bureau)', 'Les écrans du bureau, dans l\'ordre du menu.');
CRM.rubriques.filter(r => !/^compagnon-/.test(r.id) && !['general', 'apps'].includes(r.id)).forEach(r => { corps += rubrique(r, CRM, FIG_CRM[r.id] || ''); });
const apps = CRM.rubriques.find(r => r.id === 'apps'); if (apps) corps += rubrique(apps, CRM);
corps += '</section>';
// ---------- 4. Appli des compagnons
corps += partie('L\'appli des compagnons (téléphone)', 'Ce que voit un compagnon sur son téléphone. Les écrans du bas : Heures, Chantiers, Planning, Stock et Menu.');
CRM.rubriques.filter(r => /^compagnon-/.test(r.id)).forEach(r => { corps += rubrique(r, CRM, FIG_CMP[r.id] || ''); });
corps += '</section>';
// ---------- 5. Études
corps += partie('Pipe-Fit Études (bureau d\'études)', 'Notes de calcul reliées entre elles, du dossier de consultation jusqu\'au chantier.');
ETU.rubriques.forEach(r => { corps += rubrique(r, ETU, FIG_ETU[r.id] || ''); });
corps += '</section>';
// ---------- 6. DOE
corps += partie('Pipe-Fit DOE (dossier des ouvrages exécutés)', 'Le DOE suit le plan de classement TECNITUB, sections 1 à 10 (la section 4 est « sans objet »).');
DOE.rubriques.forEach(r => { corps += rubrique(r, DOE, FIG_DOE[r.id] || ''); });
corps += '</section>';

// ---------- 7. Administration
corps += partie('Administration et exploitation', 'Pour l\'administrateur : réglages de départ, sauvegardes, mises à jour et dépannage. Le guide d\'installation détaillé (docs\\guide-installation.html du pack) complète ce chapitre.');
corps += `${sous('Premiers réglages')}<ol>
<li><b>Paramètres → Société</b> : raison sociale, SIRET, TVA, adresse, logo, couleurs, mentions des devis et factures.</li>
<li><b>Paramètres → Comptes</b> : un compte par personne, avec son adresse Microsoft 365 (expéditeur de ses e-mails) ; pour un compagnon, la personne du planning reliée au compte.</li>
<li><b>Paramètres → Équipe</b> : coût horaire, capacité, chef d'équipe de chacun (l'équipe détermine les chantiers visibles par les compagnons).</li>
<li><b>Paramètres → Appli des compagnons</b> : ce qu'ils voient (prix masqués par défaut) et la période de planning prise en compte.</li>
<li><b>Microsoft 365</b> : envoi des devis, factures, commandes et relances depuis les bonnes boîtes ; réception des factures et offres fournisseurs.</li></ol>`;
corps += `${sous('Sauvegardes')}<ol>
<li><b>Sauvegarde quotidienne automatique</b> (Paramètres → Pièces jointes et sauvegardes sur le réseau) : chaque soir, copie complète et vérifiée des bases CRM, Études et DOE dans le dossier choisi (NAS), gardée 30 jours. Bouton « 💾 Sauvegarder maintenant ».</li>
<li><b>Copie hors site</b> : le NAS réplique ce dossier vers un cloud ou un disque emporté chaque semaine.</li>
<li><b>Export lisible</b> une fois par mois (Paramètres → Exporter).</li>
<li><b>Clés de chiffrement</b> d'Études et du DOE (fichiers *-sessions.key à côté des bases) : en garder une copie à part, elles ne sont pas dans les sauvegardes de la base.</li></ol>
<div class="encadre"><h4>Restaurer</h4><p>Arrêter Pipe-Fit (tâches planifiées PipeFitCRM, PipeFitDOE, PipeFitEtudes), remettre la sauvegarde voulue à la place de pipefit.db (et des bases doe et etudes), redémarrer. Une fois par trimestre, faire l'essai sur un poste de test.</p></div>`;
corps += `${sous('Mettre à jour')}<ul>
<li>Lancer le nouveau <b>PipeFitCRM-Setup-x.y.z.exe</b> sur le serveur : les données et les réglages sont conservés ; les bases sont d'abord copiées dans C:\\ProgramData\\PipeFitCRM\\Sauvegardes-avant-mise-a-jour.</li>
<li>Le CRM, Études et le DOE se mettent à jour <b>ensemble</b> (même version), sinon la connexion à Études / DOE affiche « Pipe-Fit à mettre à jour ».</li>
<li>Version installée : Paramètres → Mon compte. Retour en arrière possible avec l'ancien Setup (voir le guide d'installation).</li></ul>`;
corps += `${sous('Où sont les données')}<ul>
<li>Données et pièces jointes : <b>C:\\ProgramData\\PipeFitCRM\\data</b> (raccourci « Données et sauvegarde » du menu Démarrer).</li>
<li>Journaux : C:\\ProgramData\\PipeFitCRM\\logs (serveur.log, etudes.log, doe.log).</li>
<li>Logiciel : C:\\Program Files\\PipeFitCRM.</li></ul>`;
corps += `${sous('Liste de mise en service (recette)')}<ul class="cases">${[
  'Le CRM s\'ouvre depuis tous les postes du bureau et en 4G sur https://… (cadenas valide)', 'L\'application DOE s\'ouvre et retrouve un chantier du CRM',
  'L\'application Études s\'ouvre ; une étude rattachée à un chantier apparaît sur sa fiche dans le CRM', 'Comptes créés pour tout le monde (dont deux administrateurs), adresses Microsoft 365 renseignées',
  'Un compagnon a installé l\'appli, pointé hors ligne, reçu une notification', 'Devis, facture, commande envoyés depuis les bonnes boîtes ; copies dans Outlook',
  'Une facture fournisseur envoyée à l\'adresse de dépôt arrive dans Factures reçues', 'Le planning apparaît dans Outlook et dans l\'agenda du téléphone',
  'Une sauvegarde a été faite ET restaurée sur un poste de test', 'La copie hors site des sauvegardes et des clés est en place'].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
corps += '</section>';

// ---------- Glossaire
corps += partie('Glossaire');
corps += `<dl class="glossaire">${[
  ['AF', 'Analyse fonctionnelle : description du fonctionnement de la régulation (séquences de marche, arrêt, défaut).'], ['BACS', 'Décret sur l\'automatisation et le contrôle des bâtiments (GTB obligatoire au-delà de certaines puissances).'],
  ['CCTP', 'Cahier des clauses techniques particulières : ce que le marché exige techniquement.'], ['CTA', 'Centrale de traitement d\'air.'],
  ['DOE', 'Dossier des ouvrages exécutés, remis au client à la réception.'], ['DPGF', 'Décomposition du prix global et forfaitaire : bordereau de prix du marché.'],
  ['GTB / GTC', 'Gestion technique du bâtiment / centralisée : supervision des équipements, points de mesure, alarmes, comptages.'], ['Métré', 'Quantités de matériel et heures de main-d\'œuvre tirées de l\'étude.'],
  ['MES', 'Mise en service.'], ['PV', 'Procès-verbal (épreuve, mise en service, réception…).'], ['Réserve', 'Défaut relevé à la réception, à lever avant la levée des réserves.'],
  ['Situation', 'Facture d\'avancement de travaux.'], ['Spool', 'Tronçon de tuyauterie préfabriqué en atelier.']].map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl></section>`;

const date = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const logo = path.join(RACINE, 'doe/public/logo-tecnitub.png');
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Pipe-Fit — Mode d'emploi</title><style>
@page { size: A4; margin: 18mm 16mm 20mm 16mm; }
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 10.2pt; line-height: 1.45; color: #1d2433; margin: 0; }
.couverture { height: 255mm; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; page-break-after: always; border-left: 8mm solid #1f3a64; padding-left: 14mm; }
.couverture img { width: 85mm; margin-bottom: 18mm; }
.couverture h1 { font-size: 34pt; margin: 0 0 4mm; color: #1f3a64; border: 0; padding: 0; }
.couverture .st { font-size: 15pt; color: #444; margin: 0 0 18mm; }
.couverture .ver { font-size: 11pt; color: #666; }
.sommaire { page-break-after: always; }
.sommaire h1 { font-size: 20pt; color: #1f3a64; }
.sommaire ol { padding-left: 6mm; } .sommaire > ol > li { font-weight: 600; margin: 3mm 0 1mm; font-size: 11.5pt; }
.sommaire ol ol { font-weight: 400; font-size: 9.5pt; columns: 2; column-gap: 8mm; margin-top: 1mm; } .sommaire ol ol li { margin: .4mm 0; }
.partie { page-break-before: always; }
h1 { font-size: 22pt; color: #1f3a64; border-bottom: 1.2mm solid #1f3a64; padding-bottom: 2mm; margin: 0 0 4mm; }
h1 .num { display: inline-block; background: #1f3a64; color: #fff; width: 12mm; text-align: center; margin-right: 4mm; border-radius: 1.5mm; }
.intro { font-size: 11pt; color: #444; margin-bottom: 6mm; }
h2 { font-size: 13.5pt; color: #1f3a64; margin: 7mm 0 2mm; page-break-after: avoid; }
h4 { font-size: 10pt; margin: 3mm 0 1mm; color: #333; page-break-after: avoid; }
.rubrique, .parcours { page-break-inside: auto; }
.but { font-size: 10.5pt; margin: 1mm 0 2mm; }
ul, ol { margin: 1mm 0 2mm; padding-left: 6mm; } li { margin: .8mm 0; }
li, p { orphans: 3; widows: 3; }
.attention { background: #fff6e5; border-left: 1.2mm solid #e09a1a; padding: 1.5mm 4mm 1mm; margin: 2mm 0; page-break-inside: avoid; }
.attention h4 { color: #8a5a00; margin-top: 1mm; }
.encadre { background: #eef3fa; border-left: 1.2mm solid #1f3a64; padding: 1.5mm 4mm 1mm; margin: 3mm 0; page-break-inside: avoid; }
.voir { font-size: 9pt; color: #667; margin: 1mm 0 3mm; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 3mm; font-size: 9.4pt; page-break-inside: avoid; }
th { background: #1f3a64; color: #fff; text-align: left; padding: 1.6mm 2mm; } td { border-bottom: .3mm solid #d5dbe5; padding: 1.6mm 2mm; vertical-align: top; }
figure { margin: 3mm 0 4mm; page-break-inside: avoid; text-align: center; }
figure img { max-width: 100%; max-height: 105mm; border: .3mm solid #c9d1de; border-radius: 1mm; box-shadow: 0 .6mm 2mm rgba(0,0,0,.12); }
figure.tel img { max-height: 120mm; }
figcaption { font-size: 8.6pt; color: #667; margin-top: 1.2mm; font-style: italic; }
.fil { display: flex; flex-wrap: wrap; align-items: center; gap: 1.5mm; margin: 3mm 0; } .fil span { background: #eef3fa; border: .3mm solid #b8c6dc; border-radius: 1.5mm; padding: 1.2mm 2.2mm; font-size: 9pt; }
.fil span b { color: #1f3a64; margin-right: 1mm; } .fil i { color: #1f3a64; font-style: normal; font-weight: 700; }
ul.cases { list-style: none; padding-left: 0; } ul.cases li::before { content: '☐  '; font-size: 12pt; }
.glossaire dt { font-weight: 700; color: #1f3a64; margin-top: 2mm; } .glossaire dd { margin: 0 0 1mm 0; }
</style></head><body>
<div class="couverture"><img src="file://${logo}"><h1>Pipe-Fit</h1><p class="st">Mode d'emploi<br>CRM · Appli des compagnons · Études · DOE</p><p class="ver">Version ${esc(VERSION)} — ${esc(date)}<br>Les captures d'écran montrent les données de démonstration.</p></div>
<div class="sommaire"><h1>Sommaire</h1><ol>${sommaire.map(s => `<li>${esc(s.titre)}${s.sous.length ? `<ol>${s.sous.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</li>`).join('')}</ol></div>
${corps}</body></html>`;
fs.writeFileSync(path.join(ICI, 'mode-emploi.html'), html);

(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto(`file://${path.join(ICI, 'mode-emploi.html')}`, { waitUntil: 'load' });
  const sortie = path.join(ICI, `Pipe-Fit-Mode-d-emploi-${VERSION}.pdf`);
  await p.pdf({ path: sortie, format: 'A4', printBackground: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `<div style="width:100%;font-size:7.5pt;color:#888;padding:0 16mm;display:flex;justify-content:space-between;font-family:Arial"><span>Pipe-Fit — Mode d'emploi · version ${esc(VERSION)}</span><span>page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: '18mm', bottom: '20mm', left: '16mm', right: '16mm' } });
  console.log(sortie);
  await b.close();
})();
