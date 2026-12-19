// Tecniloc : services en plus de la location. Prestations réalisées par les techniciens TECNITUB (mesure, équilibrage,
// inspection, désembouage), compte professionnel, matériel d'occasion, contrat de chauffage provisoire saisonnier.
// Partagé par le serveur (validation des demandes), les pages du site et la démonstration.
// Prix « dès » : indicatifs HT, à ajuster ; le devis final dépend du site.
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Services = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PRESTATIONS = [
    { id: 'equilibrage-aeraulique', nom: 'Équilibrage aéraulique avec relevé des débits', court: 'Équilibrage aéraulique', picto: 'mesure', prix: 590, unite: 'la journée',
      resume: 'Mesure et réglage des débits d\'air bouche par bouche (VMC simple et double flux, CTA), relevé des débits théoriques et mesurés remis pour le DOE ou la réception.',
      pour: 'Installateurs, maîtres d\'œuvre, bureaux de contrôle, gestionnaires de bâtiments',
      deroule: ['Récupération des débits théoriques (plans, CCTP, note de calcul)', 'Mesure à chaque bouche au balomètre ou à l\'anémomètre, réglage des bouches et registres', 'Contrôle des pressions et de la vitesse sur les gaines principales', 'Relevé final avec écarts entre débits théoriques et mesurés'],
      livrables: ['Relevé d\'équilibrage bouche par bouche (débits théoriques, mesurés, écarts)', 'Références et certificats d\'étalonnage des appareils utilisés', 'Remarques et réserves éventuelles'],
      materiels: ['balometre', 'valise-aeraulique', 'cones'] },
    { id: 'equilibrage-hydraulique', nom: 'Équilibrage hydraulique et mesure de débits d\'eau', court: 'Équilibrage hydraulique', picto: 'mesure', prix: 650, unite: 'la journée',
      resume: 'Réglage des vannes d\'équilibrage toutes marques et mesure des débits par ultrasons sans couper le réseau : chauffage, eau glacée, eau chaude sanitaire.',
      pour: 'Installateurs, exploitants de chaufferies, syndics, collectivités',
      deroule: ['Repérage des vannes et des débits de consigne', 'Mesure et réglage vanne par vanne à la valise d\'équilibrage', 'Contrôle des débits par débitmètre à ultrasons non intrusif', 'Relevé final et réglages notés'],
      livrables: ['Relevé d\'équilibrage hydraulique vanne par vanne', 'Débits mesurés aux points demandés', 'Références et certificats d\'étalonnage des appareils utilisés'],
      materiels: ['rcc', 'ta-scope', 'debitmetre'] },
    { id: 'thermographie', nom: 'Thermographie et recherche de fuite', court: 'Thermographie', picto: 'camera-thermique', prix: 390, unite: 'la demi-journée',
      resume: 'Recherche de fuite sur canalisation encastrée ou plancher chauffant, ponts thermiques, défauts d\'isolation, points chauds dans les armoires électriques, avec rapport illustré.',
      pour: 'Particuliers, syndics, assureurs et experts, installateurs, industriels',
      deroule: ['Mise en température du réseau ou du bâtiment si nécessaire', 'Prises de vue thermiques et visibles, mesures de température', 'Localisation et marquage des anomalies', 'Analyse et rédaction du rapport'],
      livrables: ['Rapport avec images thermiques et photos, localisation des anomalies', 'Recommandations de réparation'],
      materiels: ['camera-thermique'] },
    { id: 'inspection-video', nom: 'Inspection vidéo de canalisations', court: 'Inspection vidéo', picto: 'camera', prix: 290, unite: 'la demi-journée',
      resume: 'Inspection par caméra du Ø 20 au Ø 400 : bouchon, racines, casse, contre-pente, branchement inconnu, avant achat ou après travaux.',
      pour: 'Particuliers, syndics, plombiers, collectivités, agences immobilières',
      deroule: ['Accès par regard, siphon ou ouverture existante', 'Passage de la caméra avec enregistrement vidéo et photos', 'Repérage de la position et de la profondeur des défauts', 'Compte rendu remis sur place ou par e-mail'],
      livrables: ['Vidéo de l\'inspection', 'Rapport avec photos et positions des défauts'],
      materiels: ['camera'] },
    { id: 'combustion', nom: 'Contrôle de combustion et réglage de chaudière', court: 'Contrôle de combustion', picto: 'mesure', prix: 150, unite: 'par appareil',
      resume: 'Analyse des fumées (O₂, CO, CO₂, rendement, tirage), réglage du brûleur et ticket de mesure : chaudières gaz et fioul, individuelles et collectives.',
      pour: 'Syndics, collectivités, gestionnaires de patrimoine, industriels',
      deroule: ['Mesure du tirage et du CO ambiant', 'Analyse des fumées à l\'analyseur homologué EN 50379', 'Réglage du brûleur si nécessaire et nouvelle mesure', 'Ticket de mesure et compte rendu'],
      livrables: ['Ticket de mesure imprimé et rapport PDF', 'Valeurs avant et après réglage'],
      materiels: ['analyseur', 'multigaz'] },
    { id: 'desembouage', nom: 'Désembouage de réseau de chauffage', court: 'Désembouage', picto: 'desembouage', prix: 690, unite: 'dès le logement',
      resume: 'Nettoyage du réseau par impulsions air / eau, avec ou sans additifs : radiateurs qui chauffent mal, plancher chauffant embouée, avant le remplacement d\'une chaudière.',
      pour: 'Particuliers, syndics, installateurs, bailleurs',
      deroule: ['Contrôle du réseau et de l\'eau', 'Désembouage circuit par circuit par impulsions air / eau', 'Rinçage, ajout d\'un inhibiteur si demandé', 'Remise en eau et purge'],
      livrables: ['Compte rendu d\'intervention', 'Photos de l\'eau avant et après'],
      materiels: ['desembouage'] },
  ];

  const COMPTE_PRO = {
    remises: [0.05, 0.10, 0.15],
    avantages: ['Remise sur toutes les locations, appliquée automatiquement quand vous réservez connecté à votre espace pro', 'Facture mensuelle unique, paiement à 30 jours', 'Numéro de bon de commande sur chaque réservation', 'Copie des certificats d\'étalonnage envoyée avec les appareils de mesure', 'Réservation prioritaire des appareils étalonnés et des chaufferies', 'Un interlocuteur à l\'agence'],
    activites: ['Plomberie, chauffage, climatisation', 'Tuyauterie industrielle, chaudronnerie', 'Bureau de contrôle, diagnostic', 'Maintenance, exploitation', 'Bâtiment, gros œuvre', 'Collectivité, bailleur, syndic', 'Industrie', 'Autre'],
    volumes: ['Occasionnel (quelques locations par an)', 'Régulier (une à quatre par mois)', 'Fréquent (chaque semaine)'],
  };

  const SAISONNIER = {
    periode: 'd\'octobre à avril',
    avantages: ['Chaufferie réservée pour toute la saison, livrable sous 24 h sur appel', 'Raccordements préparés à l\'avance sur vos sites (piquages, emplacement, alimentation)', 'Astreinte de nos techniciens pendant la saison de chauffe', 'Prix fixé à l\'avance : abonnement saisonnier puis location à la journée en cas d\'utilisation'],
    typesSite: ['Logements collectifs', 'École, crèche', 'EHPAD, établissement de santé', 'Bureaux, commerces', 'Gymnase, équipement public', 'Site industriel', 'Autre'],
  };

  const OCCASION = { etats: ['Comme neuf', 'Très bon état', 'Bon état', 'État d\'usage'],
    garantie: 'Matériel révisé et contrôlé par notre atelier, garantie 3 mois pièces et main-d\'œuvre.' };

  const TYPES = {
    prestation: 'Prestation avec technicien',
    'compte-pro': 'Ouverture de compte pro',
    occasion: 'Matériel d\'occasion',
    saisonnier: 'Contrat chauffage saisonnier',
    'longue-duree': 'Location longue durée',
  };
  const STATUTS = { nouvelle: 'Nouvelle', contacte: 'Client contacté', devis: 'Devis envoyé', acceptee: 'Acceptée', sansSuite: 'Sans suite' };
  const STATUTS_ANNONCE = { vente: 'En vente', reservee: 'Réservée', vendue: 'Vendue' };

  const prestation = id => PRESTATIONS.find(p => p.id === id);
  return { PRESTATIONS, COMPTE_PRO, SAISONNIER, OCCASION, TYPES, STATUTS, STATUTS_ANNONCE, prestation };
});
