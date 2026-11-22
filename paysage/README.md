# Paysage CRM

CRM pour une activité de **paysagiste** : taille de haies, entretien de jardins, aménagement paysager et **location de matériel**.
Une seule application pour le **téléphone** et l'**ordinateur**, qui fonctionne **sans connexion** (les données restent sur l'appareil).

## Ce que fait l'application

| Écran | Contenu |
|---|---|
| **Accueil** | Encaissé du mois, reste à encaisser et retards, devis en attente, matériel dehors, retours de location prévus |
| **Contacts** | Registre des clients particuliers et professionnels : appel, SMS, e-mail et itinéraire en un geste ; solde dû ; historique des devis, factures et locations |
| **Devis** | Lignes depuis la bibliothèque de prix (ou libres), titres de section, remises, TVA par taux, **crédit d'impôt estimé pour le client**, signature « bon pour accord » au doigt, envoi par SMS/e-mail, transformation en facture ; **photos de la zone devisée** prises avec le téléphone, zone entourée au doigt (points ou tracé libre, numérotée, légendée) et jointes au devis en annexe |
| **Factures** | Brouillon puis émission avec **numérotation continue** (F-2026-0001…), verrouillage après émission, avoirs, échéance, mentions légales, **QR code de virement** imprimé sur la facture, export CSV |
| **Encaisser** | Écran conçu pour le téléphone : montant, puis **carte sans contact** (ouvre votre appli Tap to Pay / SumUp / Stripe… avec le montant), **lien de paiement + QR code** à faire scanner ou à envoyer par SMS, **QR virement** (lu par les applis bancaires), chèque, espèces avec rendu de monnaie, **CESU préfinancé** ; reçu et confirmation par SMS ; journal de caisse par moyen de paiement |
| **Location** | Parc de matériel (tarifs journée / demi-journée / week-end / semaine, caution), réservations avec **contrôle des conflits**, départ, retour (jours de retard), état du matériel, contrat signé au doigt, facturation |
| **Bibliothèque** | Onglet **Prestations** (taille de haie, entretien, déchets verts, élagage, aménagement, plantation, fournitures…, import / export CSV, case « SAP »), onglet **Main-d'œuvre** (postes avec taux de vente horaire et coût chargé : heures et marge de main-d'œuvre affichées sous les totaux du devis) et onglet **Matériel de location** |
| **Attestations CESU** | Attestation fiscale annuelle par client (art. D. 7233-1 du code du travail, crédit d'impôt art. 199 sexdecies du CGI) : sommes payées dans l'année pour la seule part services à la personne, heures, intervenants, part en CESU préfinancé ; toutes les attestations d'un coup |
| **Réglages** | Entreprise, SIRET, n° de déclaration SAP, franchise de TVA (293 B), mentions, IBAN, liens de paiement, logo, sauvegarde / restauration, remise à zéro |

Au premier lancement, des **données d'exemple** (fictives) permettent de tout essayer. « Réglages › Repartir de zéro » les efface
en gardant la bibliothèque de prix et le parc de matériel.

## Utiliser l'application

- **Un seul fichier** : `node paysage/build.js` produit `dist/paysage-crm.html`, à ouvrir dans Chrome, Edge ou Safari. Rien à installer.
- **Sur le réseau local** : `npm run start:paysage` puis ouvrir `http://ADRESSE-DU-PC:3200` depuis le téléphone.
- **Installée comme une appli** (icône sur l'écran d'accueil, hors ligne) : publier le dossier `paysage/` sur un hébergement HTTPS
  (GitHub Pages, Netlify, serveur de l'entreprise), l'ouvrir sur le téléphone puis « Ajouter à l'écran d'accueil ».

Les données sont enregistrées dans le navigateur de chaque appareil. Pour passer de l'ordinateur au téléphone (ou sauvegarder),
utilisez **Réglages › Exporter une sauvegarde** puis **Importer une sauvegarde** sur l'autre appareil.

## Encaisser avec le téléphone

1. Facture émise → **Encaisser**.
2. Choisir le moyen de paiement :
   - **Carte sans contact** : renseignez dans les réglages l'adresse d'ouverture fournie par votre prestataire (Tap to Pay sur iPhone/Android via votre banque, SumUp, Stripe, Viva Wallet…) avec `{montant}` ; le bouton ouvre l'appli avec le montant.
   - **Lien / QR de paiement** : votre lien de paiement (avec `{montant}`, `{ref}`) est affiché en QR code ou envoyé par SMS.
   - **QR virement** : QR code SEPA (norme EPC) avec IBAN, montant et numéro de facture.
3. **Enregistrer l'encaissement** → reçu, SMS de confirmation, mise à jour du solde et des attestations fiscales.

## Fichiers

```
paysage/index.html      page de l'application
paysage/style.css       mise en page (téléphone, ordinateur, impression A4)
paysage/js/calc.js      calculs purs : TVA, numérotation, locations, attestation fiscale, QR virement (testés)
paysage/js/app.js       stockage sur l'appareil, navigation, fenêtres, signature
paysage/js/photos.js    photos jointes au devis et délimitation de la zone
paysage/js/docs.js      documents A4 : devis, facture, avoir, reçu, contrat de location, attestation
paysage/js/vues.js      accueil, contacts, devis, factures, bibliothèque de prix
paysage/js/vues2.js     encaissement, location de matériel, attestations CESU, réglages
paysage/js/demo.js      données d'exemple
paysage/js/qrcode.js    génération de QR codes (Kazuhiko Arase, licence MIT)
paysage/sw.js           fonctionnement hors ligne
paysage/build.js        version « un seul fichier »
paysage/serve.js        serveur local
```

Tests : `node --test test/paysage.test.js` (inclus dans `npm test`).

Les taux de TVA de la bibliothèque (10 % pour l'entretien de jardin en services à la personne, 20 % pour la création paysagère
et la location) et l'éligibilité au crédit d'impôt sont des valeurs de départ, à valider avec votre expert-comptable.
