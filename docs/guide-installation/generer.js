// Guide d'installation pas à pas de Pipe-Fit, pour débutants, à imprimer : HTML A4 → PDF (Chromium).
// Contenu d'après docs/INSTALLATION.md, l'installateur (installer/), deploy/windows/configurer-serveur.ps1 et les écrans réels.
// Captures : node docs/guide-installation/captures.js (serveur lancé sur une base temporaire vide).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const RACINE = path.join(__dirname, '..', '..'), ICI = __dirname, IMG = path.join(ICI, 'img');
const VERSION = JSON.parse(fs.readFileSync(path.join(RACINE, 'package.json'), 'utf8')).version;
const SETUP = `PipeFitCRM-Setup-${VERSION}.exe`, PACK = `PipeFit-Pack-${VERSION}.zip`;

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const img = (f, legende, cls = '') => fs.existsSync(path.join(IMG, f + '.png')) ? `<figure class="${cls}"><img src="file://${path.join(IMG, f + '.png')}"><figcaption>${esc(legende)}</figcaption></figure>` : '';
const verif = (...l) => `<div class="verif"><h4>✅ Vérification : c'est réussi si…</h4><ul class="cases">${l.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
const attention = (t, ...l) => `<div class="attention"><h4>⚠ ${t}</h4>${l.length > 1 ? `<ul>${l.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${l[0]}</p>`}</div>`;
const astuce = (t, txt) => `<div class="astuce"><h4>💡 ${t}</h4><p>${txt}</p></div>`;
const noter = (...l) => `<div class="noter"><h4>✎ À noter</h4><table>${l.map(x => `<tr><td>${x}</td><td class="ligne"></td></tr>`).join('')}</table></div>`;
const etapes = (...l) => `<ol class="etapes">${l.map(x => `<li>${x}</li>`).join('')}</ol>`;
const k = t => `<kbd>${t}</kbd>`;
const code = t => `<pre>${esc(t)}</pre>`;
const temps = (duree, qui) => `<p class="meta">⏱ ${duree} · 👤 ${qui}</p>`;

let num = -1; const sommaire = [];
function partie(titre, intro = '') {
  num++; sommaire.push({ n: num, titre, sous: [] });
  return `<section class="partie"><h1 id="p${num}"><span class="num">${num}</span>${esc(titre)}</h1>${intro ? `<p class="intro">${intro}</p>` : ''}`;
}
function sous(titre) { const s = sommaire[sommaire.length - 1]; s.sous.push(titre); return `<h2>${num}.${s.sous.length} ${esc(titre)}</h2>`; }

let c = '';

// ---------------------------------------------------------------- 0
c += partie('Comment utiliser ce guide', 'Ce guide vous accompagne, sans connaissance informatique particulière, de la boîte vide jusqu\'à un Pipe-Fit qui fonctionne pour tout le bureau et pour les compagnons. Suivez les étapes <b>dans l\'ordre</b> : chacune s\'appuie sur la précédente.');
c += `${sous('Les conventions')}
<table><tbody>
<tr><td style="width:34mm"><b>« Suivant »</b></td><td>Un mot entre guillemets en gras est le nom exact d'un bouton ou d'un menu à cliquer.</td></tr>
<tr><td><b>Paramètres → Société</b></td><td>La flèche indique un chemin : ouvrir le menu « Paramètres », puis la rubrique « Société ».</td></tr>
<tr><td>${k('Entrée')} ${k('Ctrl')}+${k('C')}</td><td>Touches du clavier.</td></tr>
<tr><td><code>D:\\PipeFit</code></td><td>Texte à taper exactement (ou à adapter quand c'est un exemple).</td></tr>
<tr><td>✅ Vérification</td><td>À la fin de chaque étape : cochez les cases. Si une case ne se coche pas, ne passez pas à la suite, voyez le chapitre « Dépannage ».</td></tr>
<tr><td>✎ À noter</td><td>Des lignes vides pour écrire vos valeurs (nom du serveur, adresses…). <b>N'écrivez jamais de mot de passe sur ce papier</b> : notez seulement <i>où</i> il est rangé (coffre-fort de mots de passe, enveloppe au coffre…).</td></tr>
</tbody></table>
${sous('Le plan en un coup d\'œil')}
<div class="fil">
<span><b>1</b>Préparer</span><i>›</i><span><b>2</b>Installer sur le serveur</span><i>›</i><span><b>3</b>Compte administrateur</span><i>›</i><span><b>4</b>Accès depuis les postes</span><i>›</i>
<span><b>5</b>Dossiers et NAS</span><i>›</i><span><b>6</b>HTTPS et accès extérieur</span><i>›</i><span><b>7</b>Société</span><i>›</i><span><b>8</b>Équipe et comptes</span><i>›</i>
<span><b>9</b>Appli compagnons</span><i>›</i><span><b>10</b>Microsoft 365</span><i>›</i><span><b>11</b>Sauvegardes</span><i>›</i><span><b>12</b>Études et DOE</span><i>›</i><span><b>13</b>Assistant (option)</span><i>›</i><span><b>14</b>Recette</span>
</div>
<p>Comptez <b>une demi-journée</b> pour les étapes 1 à 9 et une heure de plus pour Microsoft 365. Les étapes 5, 6 et 10 sont plus techniques : faites-les de préférence <b>avec votre prestataire informatique</b>, ce guide sous les yeux.</p>
${sous('Quelques mots de vocabulaire')}
<dl class="glossaire">
<dt>Serveur</dt><dd>L'ordinateur, allumé en permanence, sur lequel Pipe-Fit est installé. Les autres postes n'installent rien : ils ouvrent Pipe-Fit dans leur navigateur (Edge, Chrome…), comme un site Internet.</dd>
<dt>Navigateur</dt><dd>Le logiciel qui affiche les sites Internet : Microsoft Edge, Google Chrome, Safari sur iPhone.</dd>
<dt>Adresse (URL)</dt><dd>Ce qu'on tape en haut du navigateur, par exemple <code>http://SERVEUR-PF:3000</code>. Le nombre après les deux-points est le <b>port</b> : 3000 pour le CRM, 3100 pour le DOE, 3200 pour les Études.</dd>
<dt>NAS</dt><dd>Un boîtier de stockage en réseau (Synology, QNAP…) où l'on range des fichiers partagés et des sauvegardes.</dd>
<dt>HTTPS / certificat</dt><dd>Le cadenas du navigateur : la connexion est chiffrée. Obligatoire pour l'appli des téléphones et pour l'accès depuis l'extérieur du bureau.</dd>
<dt>PowerShell</dt><dd>La fenêtre de commandes de Windows (texte blanc sur fond bleu ou noir), utilisée pour lancer les scripts de configuration fournis.</dd>
<dt>Administrateur</dt><dd>Deux sens : l'administrateur <b>Windows</b> du serveur (droits pour installer), et le compte administrateur <b>Pipe-Fit</b> (droits sur tous les réglages du logiciel).</dd>
</dl>`;

// ---------------------------------------------------------------- 1
c += partie('Préparer avant de commencer', 'Rassemblez tout ce qui suit avant le jour de l\'installation : c\'est ce qui fait gagner le plus de temps.');
c += `${sous('Le serveur : quel ordinateur choisir ?')}
<ul>
<li>Un PC ou un serveur sous <b>Windows 10, Windows 11 ou Windows Server 2019 et plus récent</b>, en 64 bits.</li>
<li><b>8 Go de mémoire</b> au moins, <b>100 Go d'espace libre</b>, de préférence un disque SSD.</li>
<li>Il doit rester <b>allumé jour et nuit</b> : désactivez la mise en veille (Paramètres Windows → Système → Alimentation → Mise en veille : « Jamais »).</li>
<li>Branché sur le réseau du bureau par un <b>câble</b> (pas en Wi-Fi), et si possible sur un <b>onduleur</b> (batterie qui protège des coupures de courant).</li>
<li>Ce peut être un PC du bureau qui sert aussi à autre chose, mais il ne doit jamais être éteint le soir.</li>
</ul>
${astuce('Comment savoir si Windows est en 64 bits ?', 'Touche Windows, tapez « Informations système », ouvrez-le : la ligne « Type du système » doit indiquer « PC à base de x64 ».')}
${sous('La liste de ce qu\'il faut réunir')}
<table><thead><tr><th>Élément</th><th>Exemple</th><th>Qui le fournit</th><th style="width:10mm">✓</th></tr></thead><tbody>
<tr><td>Le pack Pipe-Fit (fichier .zip)</td><td><code>${PACK}</code></td><td>Envoyé avec ce guide</td><td>☐</td></tr>
<tr><td>Un compte <b>administrateur Windows</b> du serveur</td><td>le mot de passe administrateur du PC</td><td>Informatique</td><td>☐</td></tr>
<tr><td>La liste des utilisateurs</td><td>nom, rôle (bureau / compagnon), e-mail, téléphone</td><td>Gérant</td><td>☐</td></tr>
<tr><td>Les informations de la société</td><td>raison sociale, adresse, SIRET, TVA, logo (image PNG ou JPG)</td><td>Gérant / comptabilité</td><td>☐</td></tr>
<tr><td>Un NAS ou un second disque <i>(conseillé)</i></td><td><code>\\\\NAS\\PipeFit</code></td><td>Informatique</td><td>☐</td></tr>
<tr><td>Un nom de domaine <i>(pour les téléphones et l'accès extérieur)</i></td><td><code>crm.votre-domaine.fr</code></td><td>Gérant / hébergeur du site</td><td>☐</td></tr>
<tr><td>L'accès à la box Internet ou au pare-feu</td><td>identifiant de l'interface de la box</td><td>Informatique / opérateur</td><td>☐</td></tr>
<tr><td>Un compte <b>administrateur global Microsoft 365</b> <i>(pour les e-mails)</i></td><td>admin@votre-domaine.fr</td><td>Informatique</td><td>☐</td></tr>
</tbody></table>
${sous('Récupérer et décompresser le pack')}
${temps('5 minutes', 'vous, sur le serveur')}
${etapes(
  'Copiez le fichier <code>' + PACK + '</code> sur le serveur, par exemple dans le dossier <b>Téléchargements</b> (clé USB, e-mail ou téléchargement).',
  'Ouvrez l\'Explorateur de fichiers (icône dossier jaune dans la barre des tâches) et créez un dossier <code>C:\\Installation</code> : clic droit dans le disque C: → « <b>Nouveau</b> » → « <b>Dossier</b> », nommez-le <code>Installation</code>.',
  'Faites un <b>clic droit</b> sur le fichier .zip → « <b>Extraire tout…</b> ». Dans la fenêtre, cliquez sur « <b>Parcourir…</b> », choisissez <code>C:\\Installation</code>, puis « <b>Extraire</b> ».',
  'Un dossier <code>C:\\Installation\\PipeFit-Pack-' + VERSION + '</code> apparaît. Il contient notamment le fichier <code>' + SETUP + '</code> et un dossier <code>deploy</code>.'
)}
${attention('Gardez ce dossier', 'Ne supprimez jamais le dossier du pack après l\'installation : il contient les scripts de configuration, et il servira à revenir en arrière si une future mise à jour posait problème.')}
${verif('Le dossier <code>C:\\Installation\\PipeFit-Pack-' + VERSION + '</code> existe et contient <code>' + SETUP + '</code>.')}
${noter('Nom du serveur (touche Windows, tapez « Informations système », ligne « Nom du système »)', 'Adresse IP locale du serveur (voir étape 4)', 'Emplacement du mot de passe administrateur Windows')}`;

// ---------------------------------------------------------------- 2
c += partie('Installer Pipe-Fit sur le serveur', 'Un seul programme installe tout : le CRM, l\'application DOE, l\'application Études, et le moteur nécessaire (Node.js). Il n\'y a rien d\'autre à installer.');
c += `${temps('5 minutes', 'vous, sur le serveur, avec le mot de passe administrateur Windows')}
${sous('Lancer l\'installateur')}
${etapes(
  'Dans <code>C:\\Installation\\PipeFit-Pack-' + VERSION + '</code>, <b>double-cliquez</b> sur <code>' + SETUP + '</code>.',
  'Si un écran bleu « <b>Windows a protégé votre ordinateur</b> » s\'affiche : cliquez sur « <b>Informations complémentaires</b> », puis sur « <b>Exécuter quand même</b> ». C\'est normal pour un logiciel installé hors de la boutique Microsoft.',
  'Windows demande « Voulez-vous autoriser cette application à apporter des modifications ? » : cliquez sur « <b>Oui</b> » (saisissez le mot de passe administrateur si on vous le demande).'
)}
${sous('Les pages de l\'assistant d\'installation')}
<table><thead><tr><th style="width:38mm">Page</th><th>Ce que vous voyez</th><th style="width:42mm">Ce que vous faites</th></tr></thead><tbody>
<tr><td><b>1. Bienvenue</b></td><td>« Installation de Pipe-Fit CRM » : l'assistant explique que ce poste servira de serveur pour toute l'équipe.</td><td>Cliquez sur « <b>Suivant</b> ».</td></tr>
<tr><td><b>2. Dossier d'installation</b></td><td>Le dossier proposé est <code>C:\\Program Files\\PipeFitCRM</code>.</td><td><b>Ne changez rien</b>, cliquez sur « <b>Installer</b> ».</td></tr>
<tr><td><b>3. Installation</b></td><td>Une barre de progression défile pendant une à deux minutes.</td><td>Attendez. Ne fermez pas la fenêtre.</td></tr>
<tr><td><b>4. Fin</b></td><td>« Pipe-Fit CRM est installé » et l'adresse à donner aux collègues : <code>http://NOM-DU-SERVEUR:3000</code>.</td><td><b>Notez cette adresse</b>, laissez cochée « Ouvrir Pipe-Fit CRM maintenant », cliquez sur « <b>Terminer</b> ».</td></tr>
</tbody></table>
${sous('Ce que l\'installateur a fait pour vous')}
<ul>
<li>Il a copié le programme dans <code>C:\\Program Files\\PipeFitCRM</code>.</li>
<li>Il a créé trois <b>tâches planifiées</b> qui démarrent Pipe-Fit avec Windows, même quand personne n'est connecté : <b>PipeFitCRM</b> (port 3000), <b>PipeFitDOE</b> (port 3100) et <b>PipeFitEtudes</b> (port 3200).</li>
<li>Il a ouvert le <b>pare-feu Windows</b> sur ces trois ports pour les réseaux privés et de domaine.</li>
<li>Il a placé une icône « Pipe-Fit CRM » sur le bureau et, dans le menu Démarrer, un dossier <b>Pipe-Fit CRM</b> avec : CRM, DOE, Études, Données et sauvegarde, Mode d'emploi, Mot de passe oublié, Désinstaller.</li>
<li>Les <b>données</b> seront rangées à part, dans <code>C:\\ProgramData\\PipeFitCRM\\data</code> (la base <code>pipefit.db</code>). Les mises à jour ne touchent jamais ce dossier.</li>
</ul>
${astuce('Le dossier ProgramData est invisible ?', 'C\'est un dossier caché. Dans l\'Explorateur, tapez directement <code>C:\\ProgramData\\PipeFitCRM</code> dans la barre d\'adresse en haut et appuyez sur Entrée, ou utilisez le raccourci « Données et sauvegarde » du menu Démarrer.')}
${verif('Le navigateur s\'est ouvert tout seul sur <code>http://localhost:3000</code> et affiche « <b>Bienvenue dans Pipe-Fit CRM</b> » (étape suivante).', 'Le menu Démarrer contient le dossier « Pipe-Fit CRM ».')}
${noter('Adresse affichée en fin d\'installation : http://__________________:3000')}`;

// ---------------------------------------------------------------- 3
c += partie('Créer le compte administrateur', 'La première ouverture de Pipe-Fit demande de créer le compte qui aura tous les droits. Pour des raisons de sécurité, cet écran ne s\'affiche que <b>sur le serveur lui-même</b> (adresse localhost).');
c += `${temps('5 minutes', 'le futur administrateur de Pipe-Fit (gérant ou responsable informatique)')}
<div class="deux"><div>
${etapes(
  'Si le navigateur ne s\'est pas ouvert : sur le serveur, double-cliquez sur l\'icône « <b>Pipe-Fit CRM</b> » du bureau (ou tapez <code>http://localhost:3000</code> dans Edge).',
  '<b>Identifiant</b> : laissez <code>admin</code> ou mettez votre prénom (ex. <code>jean</code>). C\'est ce que vous taperez pour vous connecter. Pas d\'espace, pas d\'accent.',
  '<b>Nom affiché</b> : votre nom complet (ex. « Jean Martin »). Il apparaît en haut de l\'écran et sur les documents.',
  '<b>Mot de passe</b> : <b>10 caractères au moins</b>. Le plus simple et le plus sûr : une petite phrase, par exemple <code>Chantier-du-lundi-2027</code>. Il ne doit pas contenir l\'identifiant.',
  '<b>Confirmer le mot de passe</b> : retapez-le à l\'identique.',
  '<b>Ne cochez pas</b> « Charger des données de démonstration » : vous voulez une base vide pour travailler pour de vrai.',
  'Cliquez sur « <b>Commencer</b> ». Pipe-Fit s\'ouvre sur le tableau de bord, vide.'
)}</div><div>${img('setup', 'Écran de première configuration')}</div></div>
${attention('Ne perdez pas ce mot de passe', 'Rangez-le tout de suite dans un endroit sûr (gestionnaire de mots de passe, enveloppe au coffre).', 'Créez dès l\'étape 8 un <b>second compte administrateur</b> pour une autre personne : si l\'un oublie son mot de passe, l\'autre peut le changer.', 'En dernier recours, le raccourci « Mot de passe oublié » du menu Démarrer du serveur permet de le réinitialiser (voir le chapitre Dépannage).')}
${astuce('Les données de démonstration', 'Si vous voulez d\'abord découvrir le logiciel, faites-le sur la version de démonstration fournie à part, pas sur le serveur : des données de démonstration mélangées à vos vrais chantiers seraient fastidieuses à supprimer.')}
${verif('Vous êtes connecté et voyez les menus « Tableau de bord », « Contacts », « Devis », « Chantiers »… et « <b>Paramètres</b> ».', 'Après « <b>Déconnexion</b> » (en haut à droite), vous arrivez à vous reconnecter avec l\'identifiant et le mot de passe choisis.')}
${noter('Identifiant administrateur', 'Emplacement du mot de passe administrateur Pipe-Fit')}`;

// ---------------------------------------------------------------- 4
c += partie('Ouvrir Pipe-Fit depuis les autres postes du bureau', 'Les autres ordinateurs n\'installent rien : ils ouvrent simplement l\'adresse du serveur dans leur navigateur.');
c += `${temps('10 minutes', 'vous, sur un autre PC du bureau')}
${sous('Trouver le nom et l\'adresse du serveur')}
${etapes(
  'Sur le serveur, touche Windows, tapez <code>cmd</code> et ouvrez « <b>Invite de commandes</b> ».',
  'Tapez <code>hostname</code> puis ' + k('Entrée') + ' : le nom du serveur s\'affiche (ex. <code>SERVEUR-PF</code>).',
  'Tapez <code>ipconfig</code> puis ' + k('Entrée') + ' : notez la ligne « <b>Adresse IPv4</b> » (ex. <code>192.168.1.20</code>).'
)}
${astuce('Une adresse qui ne change pas', 'Demandez à votre prestataire de <b>réserver cette adresse IP</b> pour le serveur dans la box ou le serveur DHCP (« bail statique » ou « réservation DHCP »). Sinon elle peut changer après une coupure et les postes ne trouveraient plus Pipe-Fit.')}
${sous('Tester depuis un autre poste')}
${etapes(
  'Sur un autre PC du bureau, ouvrez Edge ou Chrome.',
  'Dans la barre d\'adresse, tapez <code>http://SERVEUR-PF:3000</code> (avec le nom de <i>votre</i> serveur), puis ' + k('Entrée') + '.',
  'Si cela ne répond pas, essayez avec l\'adresse IP : <code>http://192.168.1.20:3000</code>.',
  'La page de connexion de Pipe-Fit s\'affiche : connectez-vous avec le compte administrateur.',
  'Ajoutez la page aux <b>favoris</b> (étoile ☆ à droite de la barre d\'adresse), ou créez un raccourci sur le bureau de chaque poste.'
)}
<div class="deux"><div>
${sous('Si la page ne s\'affiche pas')}
<ol>
<li><b>Le réseau du serveur doit être « Privé »</b> : sur le serveur, Paramètres Windows → Réseau et Internet → Ethernet → cliquez sur le réseau → « Type de profil réseau » : <b>Privé</b>. En « Public », le pare-feu bloque les autres postes.</li>
<li>Vérifiez que le serveur est allumé et que <code>http://localhost:3000</code> fonctionne <i>sur le serveur</i>.</li>
<li>Un antivirus avec son propre pare-feu (Bitdefender, ESET, Kaspersky…) peut bloquer : demandez à votre prestataire d'autoriser les ports <b>3000, 3100 et 3200</b>.</li>
</ol></div><div>${img('connexion', 'Page de connexion (avec l\'aide « Mot de passe oublié ? » dépliée)')}</div></div>
${verif('Depuis un autre poste, <code>http://NOM-DU-SERVEUR:3000</code> affiche la page de connexion.', 'Après redémarrage du serveur (sans ouvrir de session Windows), la page répond toujours au bout de deux minutes.')}
${noter('Nom du serveur', 'Adresse IP du serveur (réservée dans la box : ☐ oui)', 'Adresse à mettre en favori sur les postes : http://__________________:3000')}`;

// ---------------------------------------------------------------- 5
c += partie('Ranger les documents, pièces jointes et sauvegardes', 'Pipe-Fit range les plans, fiches techniques, photos et sauvegardes dans des dossiers que vous pouvez ouvrir avec l\'Explorateur. Par défaut tout est sur le disque du serveur ; il est <b>fortement conseillé</b> de placer au moins les sauvegardes sur un autre disque ou sur un NAS.');
c += `${temps('20 à 40 minutes', 'vous avec le prestataire informatique')}
${sous('Choisir où ranger')}
<table><thead><tr><th>Dossier</th><th>Ce qu'il contient</th><th>Conseil</th></tr></thead><tbody>
<tr><td><b>Documents</b></td><td>Un dossier par chantier (Plan, Fiche technique, PPSPS, Photo…), synchronisé <b>dans les deux sens</b> avec Pipe-Fit : un fichier déposé dans l'appli apparaît dans le dossier, et inversement.</td><td><code>D:\\PipeFit\\Documents</code> (second disque) ou <code>\\\\NAS\\PipeFit\\Documents</code></td></tr>
<tr><td><b>Pièces jointes</b></td><td>Copie de sécurité, en sens unique, de toutes les pièces jointes (offres, factures fournisseurs, photos des rapports, justificatifs de frais…).</td><td>par défaut dans <code>Documents\\Pièces jointes</code></td></tr>
<tr><td><b>Sauvegardes</b></td><td>Une copie complète de la base chaque soir, gardée 30 jours.</td><td><b>Sur un autre appareil</b> que le serveur : <code>\\\\NAS\\PipeFit\\Sauvegardes</code></td></tr>
</tbody></table>
${sous('Si vous utilisez un NAS : préparer un compte de service')}
<p>Pipe-Fit tourne en arrière-plan sous le compte Windows « SYSTEM », qui <b>n'a pas le droit d'écrire sur un NAS</b>. Il faut donc un compte dédié :</p>
${etapes(
  'Sur le NAS (ou dans l\'annuaire de l\'entreprise), créez un utilisateur, par exemple <code>svc-pipefit</code>, avec un mot de passe long qui n\'expire jamais.',
  'Créez sur le NAS un dossier partagé <code>PipeFit</code> et donnez à <code>svc-pipefit</code> le droit <b>Lecture / Écriture</b>.',
  'Sur le serveur, créez un compte Windows local du même nom et du même mot de passe (Paramètres → Comptes → Autres utilisateurs → Ajouter), et ajoutez-le au groupe <b>Administrateurs</b> (il doit pouvoir lancer des tâches planifiées). Dans un domaine Active Directory, utilisez simplement le compte du domaine (<code>ENTREPRISE\\svc-pipefit</code>).',
  'Vérifiez : connecté avec ce compte sur le serveur, ouvrez <code>\\\\NAS\\PipeFit</code> dans l\'Explorateur et créez puis supprimez un dossier test.'
)}
${sous('Lancer le script de configuration du serveur')}
${etapes(
  'Sur le serveur, ouvrez le menu Démarrer, tapez <code>PowerShell</code>, faites un <b>clic droit</b> sur « Windows PowerShell » → « <b>Exécuter en tant qu\'administrateur</b> » → « Oui ».',
  'Dans la fenêtre bleue, tapez (puis ' + k('Entrée') + ' après chaque ligne) :' + code(`cd C:\\Installation\\PipeFit-Pack-${VERSION}\nSet-ExecutionPolicy -Scope Process Bypass\n.\\deploy\\windows\\configurer-serveur.ps1`),
  'Si PowerShell demande de confirmer le changement de stratégie d\'exécution, tapez <code>O</code> (Oui) puis ' + k('Entrée') + '.',
  'Le script pose ses questions une par une. Entre crochets <code>[ ]</code> s\'affiche la valeur proposée : appuyez simplement sur ' + k('Entrée') + ' pour l\'accepter, ou tapez une autre valeur.'
)}
<table><thead><tr><th style="width:52mm">Question du script</th><th>Que répondre</th></tr></thead><tbody>
<tr><td>Dossier des documents</td><td>Le chemin choisi plus haut, en entier : <code>D:\\PipeFit\\Documents</code> ou <code>\\\\NAS\\PipeFit\\Documents</code>. ${k('Entrée')} seul = sur le serveur.</td></tr>
<tr><td>Dossier des pièces jointes</td><td>${k('Entrée')} pour accepter <code>…\\Documents\\Pièces jointes</code>.</td></tr>
<tr><td>Dossier des sauvegardes</td><td><code>\\\\NAS\\PipeFit\\Sauvegardes</code> (ou <code>E:\\Sauvegardes-PipeFit</code> sur un disque externe toujours branché).</td></tr>
<tr><td>Partager … sur le réseau sous le nom \\\\SERVEUR\\PipeFit ? [O/n]</td><td>Posée seulement si les documents sont <b>sur le serveur</b> : ${k('Entrée')} (= Oui). Le dossier devient accessible depuis les postes par <code>\\\\NOM-DU-SERVEUR\\PipeFit</code>.</td></tr>
<tr><td>Groupe ou utilisateurs du bureau autorisés</td><td>${k('Entrée')} pour « Utilisateurs authentifiés » (toute personne connectée au réseau de l'entreprise), ou le groupe du bureau donné par le prestataire.</td></tr>
<tr><td>Fichier .pfx du certificat</td><td>${k('Entrée')} (vide) pour passer : le HTTPS se règle à l'étape 6.</td></tr>
<tr><td>Compte Windows ayant les droits d'écriture</td><td>Avec un NAS : <code>.\\svc-pipefit</code> (compte local) ou <code>ENTREPRISE\\svc-pipefit</code>, puis son mot de passe dans la fenêtre qui s'ouvre. Sans NAS : ${k('Entrée')} (vide = SYSTEM).</td></tr>
</tbody></table>
<p>À la fin, le script affiche des lignes vertes « <b>OK</b> », écrit les réglages dans <code>C:\\ProgramData\\PipeFitCRM\\config.cmd</code> et redémarre Pipe-Fit. Une ligne <span style="color:#b00">rouge</span> indique un problème : lisez-la, corrigez (chemin mal tapé, droits du NAS) et relancez le script, il reprend les valeurs déjà données.</p>
${img('param-repertoire-des-documents-sur-l', 'Paramètres → Répertoire des documents sur le serveur : le chemin réglé par le script')}
${verif('Dans Pipe-Fit, <b>Paramètres → Répertoire des documents sur le serveur</b> affiche le bon chemin et « Dernier passage … · Déjà à jour », sans message rouge.', 'Dans <b>Paramètres → Pièces jointes et sauvegardes sur le réseau</b>, cliquez sur « <b>💾 Sauvegarder maintenant</b> » : un fichier <code>pipefit-….db</code> apparaît dans le dossier des sauvegardes.', 'Depuis un poste du bureau, le dossier des documents s\'ouvre dans l\'Explorateur.')}
${noter('Dossier des documents', 'Dossier des sauvegardes', 'Compte de service (nom seulement)', 'Partage pour les postes : \\\\__________________\\PipeFit')}`;

// ---------------------------------------------------------------- 6
c += partie('HTTPS et accès depuis l\'extérieur', 'Indispensable pour l\'appli des compagnons sur téléphone (installation, photos, notifications) et pour ouvrir Pipe-Fit hors du bureau. Si personne n\'utilise Pipe-Fit hors du bureau et que les compagnons n\'ont pas l\'appli, vous pouvez sauter ce chapitre pour l\'instant.');
c += `${temps('1 heure', 'le prestataire informatique')}
${attention('Ne jamais faire', 'Ne redirigez <b>jamais</b> le port 3000 de la box vers le serveur : Pipe-Fit serait accessible sur Internet sans chiffrement, mots de passe compris. Seuls les ports 443 (et 80) sont à ouvrir, une fois le certificat en place.')}
${sous('Ce qu\'il faut obtenir')}
<ol>
<li><b>Un nom</b> : par exemple <code>crm.votre-domaine.fr</code> (et, si vous voulez y accéder de l'extérieur, <code>doe.votre-domaine.fr</code> et <code>etudes.votre-domaine.fr</code>). Il se crée chez l'hébergeur de votre nom de domaine (OVH, Gandi, Ionos…) : un enregistrement de type <b>A</b> qui pointe vers l'<b>adresse IP publique</b> du bureau (celle de la box, visible sur un site comme « quelle est mon IP »).</li>
<li><b>Un certificat</b> pour ce nom, au format <code>.pfx</code> avec son mot de passe, émis par une autorité reconnue (Let's Encrypt, ou l'autorité de votre prestataire). <b>Un certificat « auto-signé » ne fonctionne pas</b> avec les téléphones.</li>
<li><b>L'ouverture de la box</b> : rediriger les ports <b>443</b> et <b>80</b> vers l'adresse IP locale du serveur (menu « NAT / PAT » ou « Redirection de ports » de la box).</li>
</ol>
${sous('Installer le certificat dans Pipe-Fit')}
${etapes(
  'Copiez le fichier <code>.pfx</code> sur le serveur, par exemple dans <code>C:\\Installation</code>.',
  'Relancez le script de configuration en PowerShell administrateur (voir étape 5). Acceptez les réponses déjà données avec ' + k('Entrée') + '.',
  'À la question « Fichier .pfx du certificat », tapez le chemin complet, par exemple <code>C:\\Installation\\crm.pfx</code>, puis le mot de passe du certificat (il ne s\'affiche pas pendant la frappe, c\'est normal).',
  'Le script copie le certificat dans <code>data\\tls\\certificat.pfx</code>, passe Pipe-Fit sur le port <b>443</b>, ouvre le pare-feu et redémarre. Le port 80 renvoie automatiquement vers HTTPS.'
)}
${astuce('Le certificat arrive à échéance', 'Quand le prestataire renouvelle le certificat, il suffit de remplacer le fichier dans <code>C:\\ProgramData\\PipeFitCRM\\data\\tls</code> (même nom) : Pipe-Fit le recharge sans redémarrer. L\'échéance est affichée dans Paramètres → Sécurité.')}
${sous('Au bureau : le même nom doit fonctionner')}
<p>Certaines box ne savent pas « revenir » vers le bureau quand on tape l'adresse publique depuis l'intérieur. Si <code>https://crm.votre-domaine.fr</code> marche en 4G mais pas au bureau, le prestataire ajoute ce nom dans le DNS interne (serveur de domaine ou box) vers l'adresse locale du serveur.</p>
${sous('Sans ouvrir de port')}
<p>Alternative possible : un VPN de l'entreprise installé sur les téléphones, ou un tunnel (Cloudflare Tunnel, Tailscale) mis en place par le prestataire.</p>
${img('param-securite', 'Paramètres → Sécurité : ici sans certificat (message rouge). Une fois le certificat installé : HTTPS actif et date d\'échéance.')}
${verif('<b>Paramètres → Sécurité</b> n\'affiche plus le message rouge « Connexion non chiffrée » mais l\'échéance du certificat.', 'Depuis un téléphone <b>en 4G (Wi-Fi coupé)</b>, <code>https://crm.votre-domaine.fr</code> s\'ouvre avec le cadenas.', 'Au bureau, la même adresse s\'ouvre aussi.')}
${noter('Adresse du CRM : https://', 'Adresse IP publique du bureau', 'Échéance du certificat', 'Qui renouvelle le certificat')}`;

// ---------------------------------------------------------------- 7
c += partie('Renseigner la société', 'Ces informations apparaissent sur les devis, factures, commandes et e-mails.');
c += `${temps('15 minutes', 'administrateur Pipe-Fit')}
${sous('Paramètres → Société')}
${etapes(
  'Cliquez sur le menu « <b>Paramètres</b> » (en haut, à droite des autres menus).',
  'Descendez jusqu\'à la rubrique <b>Société</b> et remplissez : <b>Société</b> (raison sociale), <b>Adresse</b>, <b>SIRET</b>, <b>TVA %</b> (ex. 20), <b>Délai de paiement</b> (jours), <b>Durée hebdomadaire de travail</b> (ex. 35), le seuil des heures supplémentaires et le <b>montant du panier repas</b>.',
  'Les deux champs « Adresse de l\'application DOE / Études » : <b>laissez-les vides</b> si tout est sur le même serveur. Ne les remplissez qu\'avec un HTTPS par application (ex. <code>https://doe.votre-domaine.fr</code>).',
  'Cliquez sur « <b>Enregistrer</b> » en bas de la carte.'
)}
${img('param-societe', 'Paramètres → Société')}
${sous('Mise en page des documents')}
${etapes(
  'Toujours dans Paramètres, rubrique <b>Documents</b>, cliquez sur « <b>Mise en page des documents</b> ».',
  'Ajoutez le <b>logo</b> (image PNG ou JPG), la couleur de l\'entreprise, les coordonnées, le <b>RIB</b> et les mentions légales (assurance décennale, conditions de paiement…).',
  'Vérifiez l\'aperçu d\'un devis et d\'une facture, puis enregistrez.'
)}
${sous('Numérotation')}
<p>La carte <b>Numérotation des factures, avoirs et situations</b> fixe le format et le prochain numéro. Si vous reprenez une numérotation existante (ancien logiciel), indiquez le <b>prochain numéro</b> à utiliser <b>avant la première facture</b> : une facture émise ne peut plus être renumérotée.</p>
${verif('Un devis de test imprimé (ou en PDF) montre le logo, l\'adresse, le SIRET et les mentions.')}`;

// ---------------------------------------------------------------- 8
c += partie('Créer l\'équipe et les comptes', 'Deux notions différentes : la <b>personne</b> (fiche de l\'équipe : pointage, planning, coût horaire) et le <b>compte</b> (identifiant et mot de passe pour se connecter). Un compagnon a les deux, reliés entre eux. Créez d\'abord les personnes, puis les comptes.');
c += `${temps('5 minutes par personne', 'administrateur Pipe-Fit')}
${sous('Les trois rôles')}
<table><thead><tr><th>Rôle du compte</th><th>Pour qui</th><th>Ce qu'il peut faire</th></tr></thead><tbody>
<tr><td><b>Administrateur</b></td><td>Gérant, responsable informatique (2 personnes)</td><td>Tout, dont les comptes et les réglages.</td></tr>
<tr><td><b>Chargé d'affaires</b></td><td>Bureau : devis, achats, facturation, planning, études</td><td>Tout le travail courant ; accès aux applications Études et DOE.</td></tr>
<tr><td><b>Opérateur</b></td><td>Compagnons, chefs d'équipe</td><td>L'appli téléphone : ses heures, son planning, ses chantiers et ceux de son équipe, rapports, matériel, frais. Pas de prix.</td></tr>
</tbody></table>
${sous('1. Ajouter chaque personne (Paramètres → Équipe)')}
<div class="deux"><div>
${etapes(
  'Paramètres, tout en bas : rubrique <b>Équipe</b> → « <b>+ Personne</b> ».',
  '<b>Nom</b> : prénom et nom.',
  '<b>Rôle</b> : « Opérateur » pour un compagnon, « Chargé d\'affaires » pour le bureau.',
  '<b>Statut</b> : Salarié ou Intérimaire (et son agence d\'intérim).',
  '<b>Équipe habituelle de</b> : pour un compagnon, choisissez son <b>chef d\'équipe</b>. Il verra les chantiers de son équipe et le chef pourra pointer pour lui.',
  '<b>Coût horaire chargé</b> (pour la rentabilité des chantiers) et <b>Capacité hebdomadaire</b> (ex. 35 h pour le planning). Le salaire et le matricule servent à la préparation de paie (facultatif).',
  '<b>E-mail</b> et <b>téléphone professionnels</b> : utilisés dans la signature des e-mails.',
  '« <b>Enregistrer</b> ». Recommencez pour chaque personne.'
)}</div><div>${img('nouvelle-personne', 'Nouvelle personne (Paramètres → Équipe)')}</div></div>
${sous('2. Créer les comptes (Paramètres → Comptes utilisateurs)')}
${etapes(
  'Rubrique <b>Comptes utilisateurs</b> → « <b>+ Compte</b> ».',
  '<b>Identifiant de connexion</b> : court, sans accent ni espace, par exemple <code>pmartin</code>. Gardez la même règle pour tout le monde.',
  '<b>Nom affiché</b> et <b>Rôle</b> (voir tableau).',
  '<b>Fiche de la personne</b> : choisissez la personne créée juste avant. <b>Indispensable pour les compagnons</b> : sans ce lien, l\'appli ne sait pas quelles heures et quel planning afficher.',
  '<b>Adresse Microsoft 365</b> : l\'adresse e-mail professionnelle de la personne (les e-mails qu\'elle envoie depuis Pipe-Fit partiront de cette boîte).',
  '<b>Mot de passe</b> provisoire (10 caractères au moins), à communiquer de vive voix. La personne le change ensuite dans <b>Paramètres → Mon compte</b>.',
  '« <b>Enregistrer</b> ».'
)}
${img('nouveau-compte', 'Nouveau compte (Paramètres → Comptes utilisateurs)')}
${attention('Deux administrateurs', 'Créez tout de suite un <b>second compte administrateur</b> pour une autre personne de confiance.')}
${sous('3. Ce que voient les compagnons')}
<p>La carte <b>Appli des compagnons : ce qu'ils voient</b> règle ce qui part sur leur téléphone : nom du client, contact sur site, matériel prévu, documents… Les factures, achats, taux horaires et salaires ne leur sont <b>jamais</b> envoyés ; les prix seulement si vous cochez « Prix et montants ». En cas de doute, cliquez sur « <b>Réglage par défaut</b> ».</p>
${img('param-appli-des-compagnons-ce-qu-ils', 'Paramètres → Appli des compagnons : ce qu\'ils voient')}
<p>La carte <b>Affichage par accès</b> permet de masquer des menus selon le rôle (par exemple cacher « Analyse » aux chargés d'affaires). Ce réglage n'est pas nécessaire pour démarrer.</p>
${verif('Chaque utilisateur se connecte depuis son poste avec son identifiant.', 'Un compagnon test connecté ne voit que ses heures, son planning et ses chantiers, sans prix.')}
<div class="noter"><h4>✎ Liste des comptes créés (sans les mots de passe)</h4><table class="grille"><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th>Relié à la fiche ✓</th></tr>${'<tr><td></td><td></td><td></td><td></td></tr>'.repeat(10)}</table></div>`;

// ---------------------------------------------------------------- 9
c += partie('Installer l\'appli sur les téléphones des compagnons', 'L\'appli des compagnons est le même Pipe-Fit, installé comme une appli sur l\'écran d\'accueil. Pas de boutique d\'applications, pas de mise à jour à faire sur les téléphones.');
c += `${temps('5 minutes par téléphone', 'le compagnon accompagné d\'une personne du bureau')}
${attention('Prérequis', 'Le <b>HTTPS</b> (chapitre 6) doit fonctionner : sans cadenas, le téléphone refuse l\'installation et les notifications. Le compte du compagnon doit être relié à sa fiche (chapitre 8).')}
${sous('Sur Android')}
${etapes(
  'Ouvrez <b>Chrome</b> (pas un autre navigateur) et tapez l\'adresse <code>https://crm.votre-domaine.fr</code>.',
  'Connectez-vous avec l\'identifiant et le mot de passe du compagnon.',
  'Touchez le menu <b>⋮</b> (trois points en haut à droite) → « <b>Installer l\'application</b> » (ou « Ajouter à l\'écran d\'accueil ») → « Installer ».',
  'Une icône Pipe-Fit apparaît sur l\'écran d\'accueil : désormais, ouvrez Pipe-Fit par cette icône.'
)}
${sous('Sur iPhone (iOS 16.4 ou plus récent)')}
${etapes(
  'Ouvrez <b>Safari</b> (obligatoire sur iPhone) et tapez l\'adresse <code>https://crm.votre-domaine.fr</code>.',
  'Connectez-vous.',
  'Touchez le bouton <b>Partager</b> (carré avec une flèche vers le haut, en bas de l\'écran) → faites défiler → « <b>Sur l\'écran d\'accueil</b> » → « Ajouter ».',
  '<b>Fermez Safari</b> et ouvrez Pipe-Fit depuis la nouvelle icône (sur iPhone, les notifications ne marchent que depuis l\'icône).'
)}
${sous('Activer les notifications')}
${etapes(
  'Dans l\'appli, touchez la cloche <b>🔔</b> → « <b>Activer les notifications</b> » et acceptez la demande du téléphone.',
  'Touchez « <b>Envoyer une notification d\'essai</b> » : elle doit arriver dans les secondes qui suivent.',
  'Si le téléphone a refusé : Réglages du téléphone → Notifications → Pipe-Fit → Autoriser.'
)}
${img('appli-telephone', 'Paramètres → bouton « Appli téléphone » : le rappel de ces étapes et l\'adresse à ouvrir')}
${astuce('Hors réseau', 'Sur un chantier sans réseau, l\'appli continue de fonctionner : les pointages et rapports sont gardés sur le téléphone (bandeau « Hors ligne · n saisie(s) en attente ») et envoyés automatiquement au retour du réseau.')}
${astuce('Le planning dans l\'agenda du téléphone', 'Chaque personne peut ajouter son planning à l\'agenda de son téléphone : Paramètres → <b>Mon planning dans mon agenda</b>.')}
${verif('L\'icône Pipe-Fit est sur l\'écran d\'accueil et s\'ouvre sans barre d\'adresse.', 'La notification d\'essai arrive.', 'Test hors ligne : mode avion, pointer une heure, couper le mode avion : le pointage apparaît au bureau (menu Pointage).', 'Une modification du planning du compagnon au bureau lui envoie une notification.')}
<div class="noter"><h4>✎ Téléphones installés</h4><table class="grille"><tr><th>Compagnon</th><th>Android / iPhone</th><th>Appli installée ✓</th><th>Notification d'essai ✓</th></tr>${'<tr><td></td><td></td><td></td><td></td></tr>'.repeat(8)}</table></div>`;

// ---------------------------------------------------------------- 10
c += partie('Les e-mails avec Microsoft 365', 'Pour que les devis, factures, commandes et demandes de prix partent directement de Pipe-Fit depuis vos boîtes Outlook, et que les factures et offres des fournisseurs arrivent toutes seules. Si vous n\'utilisez pas Microsoft 365, Pipe-Fit prépare les e-mails en brouillon et vous pouvez sauter ce chapitre.');
c += `${temps('1 heure', 'le prestataire informatique avec le compte administrateur global Microsoft 365')}
${sous('Étape A : autoriser Pipe-Fit dans Microsoft 365 (méthode par script, conseillée)')}
${etapes(
  'Sur le serveur (ou un PC Windows), ouvrez <b>PowerShell en administrateur</b> (voir chapitre 5).',
  'Installez les modules Microsoft (une seule fois, répondez <code>O</code> ou <code>T</code> aux questions) :' + code('Install-Module Microsoft.Graph.Applications, Microsoft.Graph.Authentication, ExchangeOnlineManagement -Scope CurrentUser'),
  'Lancez le script en remplaçant le domaine et les adresses des utilisateurs du bureau :' + code(`cd C:\\Installation\\PipeFit-Pack-${VERSION}\nSet-ExecutionPolicy -Scope Process Bypass\n.\\deploy\\microsoft365\\configurer-microsoft365.ps1 -Domaine votre-domaine.fr -Utilisateurs claire@votre-domaine.fr, paul@votre-domaine.fr`),
  'Une fenêtre Microsoft s\'ouvre (une ou deux fois) : connectez-vous avec le compte <b>administrateur global</b> et acceptez les autorisations.',
  'Le script crée l\'application « Pipe-Fit CRM », les boîtes partagées <b>offres@, factures@, commercial@, comptabilite@, achats@</b>, et affiche à la fin <b>trois valeurs</b> : <b>ID de l\'annuaire</b>, <b>ID d\'application</b>, <b>secret</b>. Copiez-les immédiatement (sélection à la souris puis ' + k('Ctrl') + '+' + k('C') + ') : <b>le secret ne sera plus jamais réaffiché</b>.'
)}
${sous('Étape A bis : la même chose à la main (si le script n\'est pas possible)')}
<ol>
<li>Sur <code>portal.azure.com</code> : <b>Microsoft Entra ID</b> → <b>Inscriptions d'applications</b> → « Nouvelle inscription », nom « Pipe-Fit CRM », « Inscrire ».</li>
<li>Notez l'<b>ID d'application (client)</b> et l'<b>ID de l'annuaire (locataire)</b> affichés sur la page « Vue d'ensemble ».</li>
<li><b>Autorisations d'API</b> → « Ajouter une autorisation » → Microsoft Graph → <b>Autorisations d'application</b> : cocher <b>Mail.Send</b>, <b>Mail.ReadWrite</b>, <b>Calendars.ReadWrite</b> → « Ajouter ».</li>
<li>Cliquer sur « <b>Accorder un consentement d'administrateur</b> » : les trois lignes passent en vert « Accordé ».</li>
<li><b>Certificats et secrets</b> → « Nouveau secret client », durée 24 mois → copier la <b>Valeur</b> (pas l'ID) tout de suite.</li>
<li>Dans le centre d'administration Exchange, créer les boîtes partagées (factures@, offres@…) et y donner accès aux utilisateurs concernés.</li>
</ol>
${sous('Étape B : connecter Pipe-Fit')}
<div class="deux"><div>
${etapes(
  'Pipe-Fit → <b>Paramètres</b> → rubrique Documents → « <b>E-mails et Microsoft 365</b> ».',
  'Carte <b>Connexion Microsoft 365</b> : collez l\'<b>ID de l\'annuaire</b>, l\'<b>ID d\'application</b> et le <b>Secret client</b>.',
  'Cochez « <b>Activer l\'envoi par Microsoft 365</b> » → « <b>Enregistrer la connexion</b> ».',
  'Cliquez sur « <b>Tester (e-mail à moi-même)</b> » : un e-mail doit arriver dans votre boîte Outlook (l\'adresse Microsoft 365 de votre compte doit être renseignée, chapitre 8).'
)}</div><div>${img('m365-connexion', 'Carte « Connexion Microsoft 365 »')}</div></div>
${attention('« Envoi refusé » au premier essai ?', 'Microsoft met parfois jusqu\'à <b>une heure</b> à appliquer les autorisations. Patientez, puis refaites le test.')}
${sous('Étape C : depuis quelle boîte part chaque document')}
<p>Même écran, carte <b>Adresses d'envoi par type de document</b>. « Expéditeur » vide = l'e-mail part de la boîte de la personne qui envoie. Réglage conseillé :</p>
<table><thead><tr><th>Documents</th><th>Expéditeur</th><th>Répondre à</th></tr></thead><tbody>
<tr><td>Devis</td><td>vide (le chargé d'affaires) ou <code>commercial@</code></td><td>vide</td></tr>
<tr><td>Factures, situations, avoirs et relances</td><td><code>comptabilite@</code></td><td><code>comptabilite@</code></td></tr>
<tr><td>Commandes fournisseurs</td><td><code>achats@</code></td><td><code>achats@</code></td></tr>
<tr><td>Demandes de prix (consultations)</td><td><code>achats@</code></td><td>vide = la boîte des offres</td></tr>
<tr><td>Attachements, bons d'intervention, PV…</td><td>vide</td><td>vide</td></tr>
</tbody></table>
<p>Cliquez sur « <b>Enregistrer les adresses</b> ». Avec une boîte partagée, l'e-mail envoyé se retrouve dans les « Éléments envoyés » de cette boîte : toute l'équipe qui y a accès le voit dans Outlook.</p>
${sous('Étape D : recevoir les factures et les offres des fournisseurs')}
${etapes(
  'Menu <b>Achats</b> → <b>Factures reçues</b> → en bas, rubrique <b>Configuration</b>.',
  '<b>Adresse de la boîte</b> : <code>factures@votre-domaine.fr</code>, cochez « <b>Relever cette boîte automatiquement</b> ». Chaque PDF reçu devient une facture à traiter ; l\'e-mail est rangé dans le dossier « Factures traitées ».',
  '<b>Adresse de la boîte des offres</b> : <code>offres@votre-domaine.fr</code>, cochez « Relever cette boîte automatiquement ». Les réponses des fournisseurs aux demandes de prix s\'y rangent dans la bonne consultation (grâce au n° CS-… dans l\'objet).',
  'Enregistrez, puis communiquez <code>factures@</code> à vos fournisseurs.'
)}
${sous('Étape E : le planning dans Outlook')}
<p>Paramètres → <b>Planning dans Outlook (Microsoft 365)</b> : cochez « Envoyer le planning dans les calendriers Outlook », « <b>Enregistrer</b> », puis « Synchroniser maintenant ». Chaque journée planifiée apparaît dans le calendrier de la personne.</p>
${img('param-planning-dans-outlook-microsof', 'Paramètres → Planning dans Outlook (Microsoft 365)')}
${verif('Le test envoie bien un e-mail dans votre boîte.', 'Un devis de test part de la bonne boîte et apparaît dans ses « Éléments envoyés ».', 'Un PDF envoyé à <code>factures@</code> apparaît dans Achats → Factures reçues sous 2 minutes.', 'Le planning apparaît dans le calendrier Outlook d\'une personne planifiée.')}
${noter('ID de l\'annuaire (pas secret)', 'ID d\'application (pas secret)', 'Emplacement du secret client (NE PAS l\'écrire ici)', 'Date d\'expiration du secret (24 mois) — à renouveler avant !')}`;

// ---------------------------------------------------------------- 11
c += partie('Sauvegardes : à ne pas négliger', 'Un serveur peut tomber en panne, être volé ou chiffré par un virus. Sans sauvegarde à l\'extérieur, tout est perdu. Mettez en place les <b>trois niveaux</b>.');
c += `${temps('30 minutes, puis 15 minutes par trimestre', 'administrateur et prestataire')}
${sous('Niveau 1 : la sauvegarde automatique de chaque soir')}
${etapes(
  'Paramètres → <b>Pièces jointes et sauvegardes sur le réseau</b>.',
  'Vérifiez le <b>Dossier des sauvegardes de la base</b> (idéalement sur le NAS, réglé au chapitre 5), l\'heure (<b>21 h</b> par défaut) et la durée de conservation (<b>30 jours</b>).',
  'La case « Sauvegarder la base automatiquement » doit être cochée. « <b>Enregistrer</b> ».',
  'Cliquez sur « <b>💾 Sauvegarder maintenant</b> » pour faire une première sauvegarde et vérifiez qu\'elle apparaît.'
)}
${img('param-pieces-jointes-et-sauvegardes-', 'Paramètres → Pièces jointes et sauvegardes sur le réseau')}
<p>Chaque sauvegarde contient tout : données, comptes, pièces jointes, réglages, ainsi que les bases des applications DOE et Études.</p>
${sous('Niveau 2 : une copie hors du bureau')}
<p>Demandez au prestataire de faire répliquer le dossier des sauvegardes du NAS vers un autre lieu : sauvegarde cloud du NAS (Synology Hyper Backup, QNAP HBS…) ou, au minimum, une copie chaque semaine sur un disque externe <b>emporté hors du bureau</b>.</p>
${sous('Niveau 3 : un export lisible chaque mois')}
<p>Paramètres → rubrique <b>Données</b> → « <b>Exporter (JSON)</b> » : un fichier à archiver une fois par mois.</p>
${sous('Restaurer une sauvegarde (en cas de problème)')}
${etapes(
  'Arrêter Pipe-Fit : PowerShell en administrateur, tapez <code>Stop-ScheduledTask PipeFitCRM, PipeFitDOE, PipeFitEtudes</code>.',
  'Dans <code>C:\\ProgramData\\PipeFitCRM\\data</code>, renommez <code>pipefit.db</code> en <code>pipefit-ancien.db</code> (ne supprimez rien).',
  'Copiez la sauvegarde voulue (<code>pipefit-AAAA-MM-JJ….db</code>) dans ce dossier et renommez-la <code>pipefit.db</code>. Faites de même pour <code>doe\\doe.db</code> et <code>etudes\\etudes.db</code> si besoin.',
  'Redémarrez Pipe-Fit : <code>Start-ScheduledTask PipeFitCRM, PipeFitDOE, PipeFitEtudes</code> (ou redémarrez le serveur).'
)}
${attention('Testez vraiment', 'Une sauvegarde qui n\'a jamais été restaurée n\'est pas une sauvegarde. Une fois par trimestre, le prestataire restaure la dernière sauvegarde sur un PC de test (installation Pipe-Fit à part) et vous ouvrez quelques devis et factures.')}
${verif('Une sauvegarde du jour est présente dans le dossier des sauvegardes.', 'Une copie existe hors du bureau.', 'Un test de restauration a été fait (date : ______________).')}
${noter('Dossier des sauvegardes', 'Copie hors site : où ? qui ?', 'Date du dernier test de restauration')}`;

// ---------------------------------------------------------------- 12
c += partie('Les applications Études et DOE', 'Elles ont été installées en même temps que le CRM et utilisent <b>les mêmes comptes</b>. Elles sont réservées au bureau (administrateurs et chargés d\'affaires).');
c += `${temps('5 minutes', 'administrateur')}
<table><thead><tr><th>Application</th><th>Adresse au bureau</th><th>Raccourci sur le serveur</th></tr></thead><tbody>
<tr><td><b>Pipe-Fit CRM</b></td><td><code>http://NOM-DU-SERVEUR:3000</code></td><td>Menu Démarrer → Pipe-Fit CRM</td></tr>
<tr><td><b>Pipe-Fit Études</b></td><td><code>http://NOM-DU-SERVEUR:3200</code></td><td>Menu Démarrer → Pipe-Fit Études</td></tr>
<tr><td><b>Pipe-Fit DOE</b></td><td><code>http://NOM-DU-SERVEUR:3100</code></td><td>Menu Démarrer → Pipe-Fit DOE</td></tr>
</tbody></table>
${etapes(
  'Depuis un poste, ouvrez l\'adresse des Études et connectez-vous avec <b>le même identifiant et le même mot de passe</b> que le CRM.',
  'Faites de même pour le DOE.',
  'Ajoutez les deux adresses aux favoris des postes du bureau d\'études et des chargés d\'affaires.',
  'Les liens du CRM vers ces applications (fiche chantier) fonctionnent sans réglage si tout est sur le même serveur. Avec des adresses HTTPS séparées, renseignez-les dans Paramètres → Société (chapitre 7).'
)}
${verif('Les Études et le DOE s\'ouvrent avec le compte du CRM.', 'Une étude enregistrée sur un chantier apparaît sur la vue d\'ensemble de ce chantier dans le CRM.')}`;

// ---------------------------------------------------------------- 13
c += partie('L\'assistant (facultatif)', 'L\'assistant prépare des commandes ou demandes de prix en brouillon à partir d\'une phrase écrite ou dictée. Rien ne part sans validation. Il utilise un service payant d\'intelligence artificielle (Anthropic), facturé à l\'usage.');
c += `${temps('15 minutes', 'gérant (moyen de paiement) et administrateur')}
${etapes(
  'Sur <code>console.anthropic.com</code>, créez un compte pour l\'entreprise, ajoutez un moyen de paiement, puis menu « API Keys » → « <b>Create Key</b> ». Copiez la clé (elle commence par <code>sk-ant-</code>) : elle ne sera plus réaffichée.',
  'Pipe-Fit → Paramètres → <b>Assistant</b> : collez la clé dans « Clé API Anthropic ».',
  'Choisissez le <b>modèle du bureau</b> et celui des <b>compagnons</b> (un modèle moins cher suffit pour les demandes de matériel).',
  'Fixez un <b>plafond de dépense par mois</b> (ex. 150 $) : au-delà, l\'assistant se met en pause et les administrateurs sont prévenus.',
  'Cochez « <b>Activer l\'assistant</b> » et, si souhaité, « Ouvrir l\'assistant aux compagnons » avec les actions permises. « <b>Enregistrer</b> ».'
)}
${img('param-assistant', 'Paramètres → Assistant')}
${verif('Le bouton ✨ en bas à droite répond à « Commande chez … pour le chantier … : 10 … » en préparant un brouillon.')}
${noter('Plafond mensuel choisi', 'Emplacement de la clé API (NE PAS l\'écrire ici)')}`;

// ---------------------------------------------------------------- 14
c += partie('La recette : tout vérifier avant de démarrer', 'Cochez chaque ligne. Quand tout est coché, Pipe-Fit est prêt pour l\'équipe.');
c += `<ul class="cases grand">
<li>Le CRM s'ouvre depuis tous les postes du bureau.</li>
<li>Le CRM s'ouvre en 4G sur <code>https://…</code> avec le cadenas.</li>
<li>Le serveur a redémarré une fois, et Pipe-Fit est revenu tout seul.</li>
<li>Deux comptes administrateurs existent.</li>
<li>Tous les comptes sont créés, reliés à leur fiche, avec leur adresse Microsoft 365.</li>
<li>Logo, coordonnées et mentions apparaissent sur un devis et une facture de test.</li>
<li>Un compagnon a installé l'appli, pointé hors ligne et reçu une notification.</li>
<li>Le test Microsoft 365 a réussi ; devis, facture et commande partent des bonnes boîtes.</li>
<li>Une facture envoyée à <code>factures@</code> arrive dans Factures reçues.</li>
<li>Une offre transférée à <code>offres@</code> se range dans sa consultation.</li>
<li>Le planning apparaît dans Outlook et dans l'agenda du téléphone.</li>
<li>Un plan déposé dans l'appli apparaît dans le dossier réseau du chantier, et inversement.</li>
<li>Les pièces jointes sont recopiées dans le dossier « Pièces jointes ».</li>
<li>Une sauvegarde existe, une copie hors site est en place, une restauration a été testée.</li>
<li>Les applications Études et DOE s'ouvrent avec les comptes du CRM.</li>
<li>Ce guide, complété, est rangé avec les documents informatiques de l'entreprise.</li>
</ul>
${astuce('Démarrer en douceur', 'Commencez par un ou deux chantiers et une petite équipe pendant deux à trois semaines (« pilote »), puis étendez à tout le monde. Recueillez les remarques au fur et à mesure.')}`;

// ---------------------------------------------------------------- 15
c += partie('Mettre à jour Pipe-Fit', 'Une nouvelle version arrive sous forme d\'un nouveau pack. Les données ne sont jamais touchées : seule l\'application est remplacée.');
c += `${temps('15 minutes', 'administrateur, à un moment calme (midi, fin de journée)')}
${etapes(
  'Prévenez l\'équipe : Pipe-Fit sera indisponible 2 à 5 minutes. Les téléphones gardent leurs saisies et les envoient ensuite.',
  'Par prudence : Paramètres → Pièces jointes et sauvegardes → « <b>💾 Sauvegarder maintenant</b> ».',
  'Décompressez le nouveau pack à côté de l\'ancien (ex. <code>C:\\Installation\\PipeFit-Pack-x.y.z</code>). <b>Gardez l\'ancien pack</b>.',
  'PowerShell en administrateur :' + code('cd C:\\Installation\\PipeFit-Pack-x.y.z\nSet-ExecutionPolicy -Scope Process Bypass\n.\\deploy\\windows\\mettre-a-jour.ps1'),
  'Le script affiche la version installée et la nouvelle, demande confirmation (<code>O</code>), copie les bases par sécurité, installe et redémarre. Il termine par des ✓ verts quand les trois applications répondent.',
  'Sur les postes : touche ' + k('F5') + ' pour actualiser. La version s\'affiche dans Paramètres → Mon compte.'
)}
<p><i>Plus simple encore</i> : double-cliquer sur le nouveau <code>PipeFitCRM-Setup-x.y.z.exe</code> fait la même chose (la page d'accueil indique « MISE À JOUR »).</p>
${sous('Revenir en arrière')}
<p>Si la nouvelle version pose problème, <b>le jour même</b> (ce qui a été saisi depuis la mise à jour serait perdu), dans le dossier du nouveau pack :</p>
${code('.\\deploy\\windows\\mettre-a-jour.ps1 -Revenir -Setup \'C:\\Installation\\PipeFit-Pack-ANCIENNE\\PipeFitCRM-Setup-ANCIENNE.exe\'')}
<div class="noter"><h4>✎ Historique des mises à jour</h4><table class="grille"><tr><th>Date</th><th>Ancienne version</th><th>Nouvelle version</th><th>Par</th><th>Remarques</th></tr>${'<tr><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(6)}</table></div>`;

// ---------------------------------------------------------------- 16
c += partie('Dépannage', 'Les problèmes les plus courants et quoi vérifier, dans l\'ordre.');
c += `${sous('Mot de passe oublié')}
<ol>
<li><b>Un utilisateur</b> : un administrateur ouvre Paramètres → Comptes utilisateurs, clique sur le compte, tape un nouveau mot de passe, « Enregistrer ».</li>
<li><b>Le seul administrateur</b> : sur le <b>serveur</b>, menu Démarrer → dossier Pipe-Fit CRM → <b>clic droit</b> sur « <b>Mot de passe oublié</b> » → Plus → « <b>Exécuter en tant qu'administrateur</b> ». La fenêtre liste les comptes : tapez l'identifiant, puis deux fois le nouveau mot de passe (il ne s'affiche pas pendant la frappe). Toutes les sessions de ce compte sont fermées.</li>
</ol>
${sous('Tableau des symptômes')}
<table><thead><tr><th style="width:55mm">Symptôme</th><th>À vérifier</th></tr></thead><tbody>
<tr><td>Les postes n'accèdent pas au serveur</td><td>Serveur allumé ; <code>http://localhost:3000</code> marche sur le serveur ; réseau Windows du serveur en « <b>Privé</b> » ; antivirus ; nom ou IP du serveur.</td></tr>
<tr><td>Plus rien ne répond après une coupure de courant</td><td>Attendre 2 minutes après le démarrage. Sinon : Planificateur de tâches Windows → tâches PipeFitCRM, PipeFitDOE, PipeFitEtudes → clic droit « Exécuter ». Journal : <code>C:\\ProgramData\\PipeFitCRM\\logs\\serveur.log</code>.</td></tr>
<tr><td>« Trop de tentatives » à la connexion</td><td>Après plusieurs erreurs de mot de passe, attendre 15 minutes, puis réessayer avec le bon mot de passe.</td></tr>
<tr><td>Le téléphone refuse d'installer l'appli</td><td>Adresse en <code>https://</code> avec cadenas (pas de certificat auto-signé) ; Chrome sur Android, Safari sur iPhone.</td></tr>
<tr><td>Pas de notifications</td><td>Appli ouverte par l'icône (iPhone) ; notifications autorisées dans les réglages du téléphone ; compte relié à la fiche ; le serveur doit pouvoir joindre Internet en HTTPS.</td></tr>
<tr><td>« Envoi refusé par Microsoft 365 »</td><td>Autorisation Mail.Send accordée avec consentement ; boîte dans le groupe Pipe-Fit CRM ; attendre une heure après un changement.</td></tr>
<tr><td>« Boîte aux lettres introuvable »</td><td>Adresse exacte de la boîte partagée ; la boîte existe bien dans Microsoft 365.</td></tr>
<tr><td>Le secret Microsoft 365 a expiré (après 24 mois)</td><td>Relancer <code>configurer-microsoft365.ps1</code> (ou créer un nouveau secret dans le portail) et le coller dans Paramètres → E-mails et Microsoft 365.</td></tr>
<tr><td>Répertoire des documents « inaccessible »</td><td>NAS allumé ; compte de service avec droit d'écriture ; chemin complet (<code>\\\\NAS\\…</code>, pas une lettre de lecteur réseau comme <code>Z:</code>).</td></tr>
<tr><td>Sauvegarde « impossible »</td><td>Mêmes vérifications pour le dossier des sauvegardes ; place disponible sur le disque ou le NAS.</td></tr>
<tr><td>« Clé API Anthropic refusée »</td><td>Clé recopiée en entier ; compte Anthropic approvisionné.</td></tr>
</tbody></table>
${sous('Où trouver les informations utiles')}
<ul>
<li><b>Journaux</b> : <code>C:\\ProgramData\\PipeFitCRM\\logs\\</code> (<code>serveur.log</code>, <code>doe.log</code>, <code>etudes.log</code>) — à transmettre au support en cas de problème.</li>
<li><b>Historique des modifications</b> : Paramètres, tout en bas (connexions, envois, sauvegardes, réglages).</li>
<li><b>Réglages du serveur</b> : <code>C:\\ProgramData\\PipeFitCRM\\config.cmd</code>.</li>
<li><b>Aide intégrée</b> : bouton « <b>? Aide</b> » en haut de chaque écran, et le <b>Mode d'emploi</b> imprimable.</li>
</ul>
${noter('Contact du prestataire informatique', 'Contact du support Pipe-Fit')}`;

const logo = path.join(RACINE, 'doe/public/logo-tecnitub.png');
const logoTag = fs.existsSync(logo) ? `<img src="file://${logo}">` : '';
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Pipe-Fit — Guide d'installation</title><style>
@page { size: A4; margin: 18mm 16mm 20mm 16mm; }
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 10.4pt; line-height: 1.5; color: #1d2433; margin: 0; }
.couverture { height: 255mm; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; page-break-after: always; border-left: 8mm solid #1f3a64; padding-left: 14mm; }
.couverture img { width: 70mm; margin-bottom: 14mm; }
.couverture h1 { font-size: 32pt; margin: 0 0 4mm; color: #1f3a64; border: 0; padding: 0; }
.couverture .st { font-size: 15pt; color: #444; margin: 0 0 12mm; }
.couverture .ver { font-size: 11pt; color: #666; }
.couverture .cible { background: #eef3fa; border-left: 1.2mm solid #1f3a64; padding: 3mm 5mm; font-size: 10.5pt; max-width: 140mm; margin-bottom: 12mm; }
.sommaire { page-break-after: always; }
.sommaire h1 { font-size: 20pt; color: #1f3a64; }
.sommaire ol { padding-left: 6mm; } .sommaire > ol > li { font-weight: 600; margin: 2.4mm 0 .6mm; font-size: 11.5pt; }
.sommaire ol ol { font-weight: 400; font-size: 9.3pt; columns: 2; column-gap: 8mm; margin-top: .6mm; } .sommaire ol ol li { margin: .3mm 0; }
.partie { page-break-before: always; }
h1 { font-size: 21pt; color: #1f3a64; border-bottom: 1.2mm solid #1f3a64; padding-bottom: 2mm; margin: 0 0 4mm; }
h1 .num { display: inline-block; background: #1f3a64; color: #fff; min-width: 12mm; text-align: center; margin-right: 4mm; border-radius: 1.5mm; padding: 0 1.5mm; }
.intro { font-size: 11pt; color: #333; margin-bottom: 4mm; }
.meta { font-size: 9.5pt; color: #556; background: #f3f5f8; display: inline-block; padding: 1mm 3mm; border-radius: 1.5mm; margin: 0 0 2mm; }
h2 { font-size: 13.5pt; color: #1f3a64; margin: 6mm 0 2mm; page-break-after: avoid; }
h4 { font-size: 10.2pt; margin: 1mm 0 1mm; page-break-after: avoid; }
ul, ol { margin: 1mm 0 2mm; padding-left: 6mm; } li { margin: 1mm 0; }
li, p { orphans: 3; widows: 3; }
ol.etapes { list-style: none; counter-reset: e; padding-left: 0; }
ol.etapes > li { counter-increment: e; position: relative; padding-left: 10mm; margin: 2mm 0; page-break-inside: avoid; }
ol.etapes > li::before { content: counter(e); position: absolute; left: 0; top: -.2mm; width: 6.5mm; height: 6.5mm; border-radius: 50%; background: #1f3a64; color: #fff; font-weight: 700; font-size: 9.5pt; text-align: center; line-height: 6.5mm; }
.attention { background: #fff6e5; border-left: 1.2mm solid #e09a1a; padding: 2mm 4mm 1mm; margin: 3mm 0; page-break-inside: avoid; } .attention h4 { color: #8a5a00; } .attention p { margin: 0 0 1mm; }
.astuce { background: #eef7ee; border-left: 1.2mm solid #3a8a3a; padding: 2mm 4mm 1mm; margin: 3mm 0; page-break-inside: avoid; } .astuce h4 { color: #276227; } .astuce p { margin: 0 0 1mm; }
.verif { background: #eef3fa; border: .4mm solid #1f3a64; border-radius: 1.5mm; padding: 2mm 4mm 1mm; margin: 4mm 0; page-break-inside: avoid; } .verif h4 { color: #1f3a64; }
.noter { border: .4mm dashed #8a94a6; border-radius: 1.5mm; padding: 2mm 4mm 2mm; margin: 4mm 0; page-break-inside: avoid; } .noter h4 { color: #444; }
.noter table { margin: 0; page-break-inside: avoid; } .noter td { border: 0; padding: 2.2mm 1mm 0; font-size: 9.4pt; } .noter td.ligne { border-bottom: .3mm solid #999; width: 45%; }
.noter table.grille th { background: #e4e8ef; color: #333; } .noter table.grille td { border: .3mm solid #c3c9d4; height: 8mm; padding: 0 2mm; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 3mm; font-size: 9.4pt; page-break-inside: avoid; }
th { background: #1f3a64; color: #fff; text-align: left; padding: 1.6mm 2mm; } td { border-bottom: .3mm solid #d5dbe5; padding: 1.6mm 2mm; vertical-align: top; }
code, pre, kbd { font-family: Consolas, 'Courier New', monospace; font-size: 9pt; }
code { background: #f1f3f6; padding: .1mm 1mm; border-radius: .8mm; }
pre { background: #1d2433; color: #f2f4f8; padding: 2.5mm 4mm; border-radius: 1.5mm; white-space: pre-wrap; margin: 1.5mm 0; page-break-inside: avoid; }
kbd { border: .3mm solid #9aa3b2; border-bottom-width: .7mm; border-radius: 1mm; padding: 0 1.2mm; background: #fafbfc; }
figure { margin: 3mm 0 4mm; page-break-inside: avoid; text-align: center; }
figure img { max-width: 100%; max-height: 95mm; border: .3mm solid #c9d1de; border-radius: 1mm; box-shadow: 0 .6mm 2mm rgba(0,0,0,.12); }
figcaption { font-size: 8.6pt; color: #667; margin-top: 1.2mm; font-style: italic; }
.deux { display: grid; grid-template-columns: 1.15fr 1fr; gap: 6mm; align-items: start; } .deux figure img { max-height: 120mm; }
.fil { display: flex; flex-wrap: wrap; align-items: center; gap: 1.5mm; margin: 3mm 0; } .fil span { background: #eef3fa; border: .3mm solid #b8c6dc; border-radius: 1.5mm; padding: 1.2mm 2.2mm; font-size: 9pt; }
.fil span b { color: #fff; background: #1f3a64; border-radius: 50%; display: inline-block; width: 4.6mm; text-align: center; margin-right: 1.2mm; font-size: 8pt; } .fil i { color: #1f3a64; font-style: normal; font-weight: 700; }
ul.cases { list-style: none; padding-left: 0; } ul.cases li { padding-left: 7mm; text-indent: -7mm; } ul.cases li::before { content: '☐ '; font-size: 12.5pt; color: #1f3a64; }
ul.cases.grand li { margin: 2.6mm 0; font-size: 10.6pt; }
.glossaire dt { font-weight: 700; color: #1f3a64; margin-top: 2mm; } .glossaire dd { margin: 0 0 1mm 0; }
</style></head><body>
<div class="couverture">${logoTag}<h1>Pipe-Fit</h1><p class="st">Guide d'installation et de paramétrage<br>pas à pas</p>
<div class="cible">Pour les débutants : chaque manipulation est décrite clic par clic, avec une vérification à la fin de chaque étape et des cases pour noter vos réglages.</div>
<p class="ver">Version ${esc(VERSION)} — serveur Windows</p></div>
<div class="sommaire"><h1>Sommaire</h1><ol start="0">${sommaire.map(s => `<li>${esc(s.titre)}${s.sous.length ? `<ol>${s.sous.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</li>`).join('')}</ol></div>
${c}</body></html>`;
fs.writeFileSync(path.join(ICI, 'guide-installation.html'), html);

(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto(`file://${path.join(ICI, 'guide-installation.html')}`, { waitUntil: 'load' });
  const sortie = path.join(ICI, `Pipe-Fit-Guide-installation-${VERSION}.pdf`);
  await p.pdf({ path: sortie, format: 'A4', printBackground: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `<div style="width:100%;font-size:7.5pt;color:#888;padding:0 16mm;display:flex;justify-content:space-between;font-family:Arial"><span>Pipe-Fit — Guide d'installation · version ${esc(VERSION)}</span><span>page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: '18mm', bottom: '20mm', left: '16mm', right: '16mm' } });
  console.log(sortie);
  await b.close();
})();
