# Mode d'emploi imprimable (PDF)

Mode d'emploi global de Pipe-Fit (CRM, appli des compagnons, Études, DOE), au format A4.

Le contenu des écrans vient de l'aide intégrée (`public/js/aide-contenu.js`, `etudes/public/js/aide-contenu.js`,
`doe/public/js/aide-contenu.js`) : mettre l'aide à jour suffit pour que le manuel suive. Les chapitres généraux
(connexion, rôles, téléphone, sauvegardes, mises à jour) sont rédigés dans `generer.js`.

Régénérer (Chromium via Playwright) :

```
node demo/build.js                      # démonstration (données fictives)
node docs/mode-emploi/captures.js       # captures d'écran → docs/mode-emploi/img/
node docs/mode-emploi/generer.js        # → docs/mode-emploi/Pipe-Fit-Mode-d-emploi-<version>.pdf
```
