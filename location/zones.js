// Tecniloc : secteurs desservis (pages « Location de matériel à … » et zone desservie dans les données structurées).
// Zones de livraison et prix : catalogue.js (LIVRAISONS). Distances depuis l'agence de Davézieux, par la route, approximatives :
// à vérifier et à compléter (communes, exemples de chantiers réels) avant la mise en ligne.
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Zones = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ENTREPRISE = {
    nom: 'Tecniloc', societe: 'TECNITUB SARL', rue: '251 rue du Ruisseau d\'Aumas, Z.A. Le Mas', cp: '07430', ville: 'Davézieux',
    departement: 'Ardèche', region: 'Auvergne-Rhône-Alpes', tel: '04 75 32 42 31', telIntl: '+33475324231',
    horaires: [{ jours: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], plages: [['07:30', '12:00'], ['13:30', '17:30']] }, { jours: ['Saturday'], plages: [['08:00', '12:00']] }],
    horairesTexte: 'Lundi au vendredi 7 h 30 – 12 h / 13 h 30 – 17 h 30, samedi 8 h – 12 h',
  };

  // Un secteur : zone de livraison (prix dans catalogue.js), communes, texte propre au secteur et matériel mis en avant
  const SECTEURS = [
    { id: 'annonay', a: 'à Annonay', zone: 'z1', nom: 'Annonay et le Nord-Ardèche', court: 'Annonay', distance: 'à moins de 20 km de l\'agence',
      communes: ['Annonay', 'Davézieux', 'Boulieu-lès-Annonay', 'Saint-Marcel-lès-Annonay', 'Roiffieux', 'Peaugres', 'Quintenas', 'Ardoix', 'Villevocance', 'Vanosc', 'Saint-Clair', 'Bourg-Argental', 'Andance', 'Serrières', 'Sarras'],
      intro: 'L\'agence Tecniloc est à Davézieux, dans la zone du Mas, à l\'entrée d\'Annonay. Les artisans et les entreprises du bassin annonéen viennent chercher leur matériel le matin dès 7 h 30 et le rendent le soir, ou se le font livrer sur chantier.',
      atouts: ['Retrait à l\'agence sans frais, dès 7 h 30', 'Livraison sur chantier dans tout le bassin d\'Annonay', 'Conseil par les techniciens de l\'atelier TECNITUB'],
      vedettes: ['sertisseuse', 'cento', 'frigo', 'pompe-epreuve', 'palan', 'chaufferie-150'] },
    { id: 'vallee-du-rhone', a: 'dans la vallée du Rhône', zone: 'z2', nom: 'la vallée du Rhône, de Vienne à Tournon', court: 'la vallée du Rhône', distance: 'entre 20 et 50 km de l\'agence',
      communes: ['Saint-Vallier', 'Saint-Rambert-d\'Albon', 'Roussillon', 'Le Péage-de-Roussillon', 'Salaise-sur-Sanne', 'Chanas', 'Condrieu', 'Vienne', 'Tournon-sur-Rhône', 'Tain-l\'Hermitage', 'Beaurepaire'],
      intro: 'Des deux côtés du Rhône, entre Vienne et Tournon, nous livrons le matériel de tuyauterie, d\'essais et de levage sur les chantiers de logements, d\'équipements publics et sur les sites industriels de la vallée.',
      atouts: ['Livraison et reprise sur chantier, aller et retour compris', 'Machines de coupe orbitale et de soudage pour les tuyauteries industrielles', 'Chaufferies mobiles livrées et mises en service par nos techniciens'],
      vedettes: ['coupe-orbitale-222', 'orbital', 'tig', 'rainureuse', 'enregistreur-pression', 'chaufferie-300'] },
    { id: 'saint-etienne', a: 'à Saint-Étienne', zone: 'z2', nom: 'Saint-Étienne et le Pilat', court: 'Saint-Étienne', distance: 'entre 20 et 50 km de l\'agence',
      communes: ['Saint-Étienne', 'Saint-Chamond', 'Firminy', 'Le Chambon-Feugerolles', 'La Ricamarie', 'Villars', 'La Talaudière', 'Saint-Genest-Malifaux', 'Pélussin', 'Bourg-Argental'],
      intro: 'Par le col de la République, Saint-Étienne et le Pilat sont à moins d\'une heure de l\'agence. Les chauffagistes et les entreprises de maintenance y louent nos sertisseuses, nos appareils de mesure et, en hiver, nos chaufferies mobiles de secours.',
      atouts: ['Livraison sur chantier dans l\'agglomération stéphanoise', 'Appareils de mesure et de mise en service des réseaux de chauffage', 'Chaufferie de secours pour les copropriétés et bâtiments publics'],
      vedettes: ['sertisseuse', 'pinces-th', 'analyseur', 'debitmetre', 'desembouage', 'chaufferie-150'] },
    { id: 'valence', a: 'à Valence', zone: 'z3', nom: 'Valence, Romans et la Drôme', court: 'Valence', distance: 'entre 50 et 100 km de l\'agence',
      communes: ['Valence', 'Bourg-lès-Valence', 'Guilherand-Granges', 'Portes-lès-Valence', 'Romans-sur-Isère', 'Bourg-de-Péage', 'Saint-Marcel-lès-Valence', 'Livron-sur-Drôme', 'Crest'],
      intro: 'Pour les chantiers de l\'agglomération valentinoise et de la Drôme des collines, nous livrons notamment le matériel qu\'on trouve rarement en location : coupe orbitale jusqu\'au DN 300, soudage orbital, matériel de mesure aéraulique.',
      atouts: ['Livraison et reprise sur chantier', 'Matériel spécialisé pour la tuyauterie inox et acier jusqu\'au DN 300', 'Kits complets réservés en une fois'],
      vedettes: ['coupe-orbitale-322', 'coupe-orbitale-222', 'chanfreineuse', 'valise-aeraulique', 'balometre', 'chaufferie-600'] },
    { id: 'lyon-sud', a: 'au sud de Lyon', zone: 'z3', nom: 'Lyon sud, Givors et le Nord-Isère', court: 'Lyon sud', distance: 'entre 50 et 100 km de l\'agence',
      communes: ['Givors', 'Grigny', 'Vernaison', 'Saint-Fons', 'Vénissieux', 'Feyzin', 'Saint-Priest', 'Villefontaine', 'Bourgoin-Jallieu'],
      intro: 'Au sud de Lyon et dans le Nord-Isère, les entreprises de génie climatique nous confient leurs besoins en matériel spécialisé : congélation de tubes, récupération de fluides frigorigènes, mesure des débits, chaufferies de secours de forte puissance.',
      atouts: ['Livraison et reprise sur chantier', 'Matériel frigorifique et de mesure prêt à l\'emploi', 'Chaufferies mobiles jusqu\'à 1 000 kW'],
      vedettes: ['frigo', 'manifold', 'recuperation', 'debitmetre', 'portique', 'chaufferie-1000'] },
  ];

  const secteur = id => SECTEURS.find(s => s.id === id) || null;
  return { ENTREPRISE, SECTEURS, secteur };
});
