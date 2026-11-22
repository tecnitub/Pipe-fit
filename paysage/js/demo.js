// Paysage CRM : données d'exemple (entreprise, bibliothèque de prix, parc de matériel, clients, devis, factures, locations).
// Toutes les personnes et sociétés sont fictives ; les numéros en 06 39 98 sont réservés à la fiction.
(function (root) {
  'use strict';

  function reglagesDefaut() {
    return {
      nom: '', forme: 'EI', adresse: '', cp: '', ville: '', tel: '', email: '', site: '',
      siret: '', ape: '8130Z', tvaIntra: '', rcs: '', assurance: '',
      sapNumero: '', sapDate: '', dirigeant: '', intervenants: '',
      franchise: false, delaiPaiement: 0, validiteDevis: 30,
      iban: '', bic: '', titulaire: '',
      lienPaiement: '', appEncaissement: '',
      mentionsDevis: 'Devis gratuit. Acompte de 30 % à la commande pour les travaux d\'aménagement. Les végétaux sont garantis un an sous réserve d\'arrosage.',
      mentionsFacture: 'Pas d\'escompte pour paiement anticipé.',
      penalites: 'Pour les clients professionnels : pénalités de retard au taux de 3 fois le taux d\'intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 €.',
      conditionsLocation: 'Le matériel est remis en bon état de marche, nettoyé et avec le plein. Le locataire le restitue dans le même état à la date prévue ; toute journée de retard est facturée au tarif journalier. Le locataire est responsable du matériel pendant la location (vol, casse, mauvaise utilisation). La caution est restituée au retour, après vérification. Équipements de protection obligatoires.',
      logo: '',
    };
  }

  const P = (categorie, designation, unite, pu, tva, sap, description = '') => ({ categorie, designation, description, unite, pu, tva, sap });

  const PRIX = [
    P('Taille de haie', 'Taille de haie — main-d\'œuvre', 'h', 38, 10, true, 'Taille manuelle et mécanique, finitions, ramassage'),
    P('Taille de haie', 'Taille de haie hauteur < 2 m (2 faces + dessus)', 'ml', 5.5, 10, true),
    P('Taille de haie', 'Taille de haie hauteur 2 à 3 m (2 faces + dessus)', 'ml', 8.5, 10, true),
    P('Taille de haie', 'Taille de haie > 3 m sur échafaudage', 'ml', 13, 10, true),
    P('Taille de haie', 'Réduction de haie (hauteur ou épaisseur)', 'ml', 11, 10, true),
    P('Taille de haie', 'Taille d\'arbustes et rosiers', 'h', 38, 10, true),
    P('Entretien du jardin', 'Tonte de pelouse avec ramassage', 'h', 36, 10, true),
    P('Entretien du jardin', 'Tonte de pelouse (surface)', 'm²', 0.12, 10, true),
    P('Entretien du jardin', 'Débroussaillage', 'h', 40, 10, true),
    P('Entretien du jardin', 'Désherbage manuel des massifs et allées', 'h', 36, 10, true),
    P('Entretien du jardin', 'Ramassage des feuilles', 'h', 34, 10, true),
    P('Entretien du jardin', 'Scarification et regarnissage de pelouse', 'm²', 0.55, 10, true),
    P('Entretien du jardin', 'Contrat d\'entretien mensuel (forfait 4 h)', 'mois', 144, 10, true, '4 heures par mois : tonte, taille, désherbage'),
    P('Déchets verts', 'Évacuation des déchets verts en déchetterie', 'm³', 35, 10, true),
    P('Déchets verts', 'Broyage des branches sur place (paillage)', 'h', 55, 10, true),
    P('Élagage', 'Élagage d\'arbre hauteur < 10 m', 'u', 220, 20, false),
    P('Élagage', 'Abattage d\'arbre avec démontage', 'u', 380, 20, false),
    P('Élagage', 'Dessouchage à la rogneuse', 'u', 120, 20, false),
    P('Aménagement paysager', 'Étude et plan d\'aménagement', 'forfait', 350, 20, false),
    P('Aménagement paysager', 'Création de massif (préparation, paillage, bordure)', 'm²', 45, 20, false),
    P('Aménagement paysager', 'Engazonnement par semis', 'm²', 6.5, 20, false),
    P('Aménagement paysager', 'Pose de gazon en rouleau', 'm²', 14, 20, false),
    P('Aménagement paysager', 'Pose de bordures acier', 'ml', 28, 20, false),
    P('Aménagement paysager', 'Terrasse en dalles sur plots', 'm²', 95, 20, false),
    P('Aménagement paysager', 'Allée en gravier stabilisé', 'm²', 42, 20, false),
    P('Aménagement paysager', 'Clôture panneaux rigides H 1,50 m', 'ml', 68, 20, false),
    P('Aménagement paysager', 'Arrosage automatique (par zone)', 'u', 420, 20, false),
    P('Plantation', 'Plantation d\'arbuste (trou, amendement, paillage)', 'u', 12, 20, false),
    P('Plantation', 'Plantation d\'arbre tige', 'u', 65, 20, false),
    P('Fournitures', 'Photinia Red Robin 60/80 cm, pot 5 L', 'u', 16.9, 10, false),
    P('Fournitures', 'Laurier-palme 80/100 cm, pot 10 L', 'u', 24.5, 10, false),
    P('Fournitures', 'Terre végétale criblée', 'm³', 58, 20, false),
    P('Fournitures', 'Paillage BRF / écorces', 'm³', 48, 20, false),
    P('Déplacement', 'Frais de déplacement', 'forfait', 15, 10, true),
  ];

  // Main d'œuvre : coût horaire chargé (pour la marge) et taux de vente HT
  const MO = [
    ['Jardinier — entretien chez particulier', 'Services à la personne', 22, 36, 10, true],
    ['Ouvrier paysagiste', 'Aménagement', 24, 40, 20, false],
    ['Chef d\'équipe paysagiste', 'Aménagement', 30, 48, 20, false],
    ['Élagueur grimpeur', 'Élagage', 32, 58, 20, false],
    ['Conducteur d\'engins (mini-pelle)', 'Terrassement', 28, 52, 20, false],
    ['Apprenti paysagiste', 'Aménagement', 14, 28, 20, false],
  ];
  function mainOeuvre() {
    let n = 0;
    return MO.map(([intitule, domaine, cout, taux, tva, sap]) => ({ id: 'mo' + Date.now().toString(36) + (++n), intitule, domaine, nom: '', cout, taux, tva, sap }));
  }

  const M = (nom, ref, categorie, tarifJour, tarifDemi, tarifWeekend, tarifSemaine, caution) => ({ nom, ref, categorie, tarifJour, tarifDemi, tarifWeekend, tarifSemaine, caution, tva: 20, actif: true, notes: '' });

  const MATERIEL = [
    M('Taille-haie thermique 60 cm', 'TH-01', 'Taille', 35, 22, 55, 150, 300),
    M('Taille-haie sur perche', 'TH-02', 'Taille', 40, 25, 60, 170, 400),
    M('Tondeuse autotractée 53 cm', 'TO-01', 'Tonte', 45, 28, 70, 190, 400),
    M('Débroussailleuse thermique', 'DB-01', 'Débroussaillage', 35, 22, 55, 150, 300),
    M('Broyeur de végétaux thermique', 'BR-01', 'Déchets verts', 90, 60, 140, 380, 800),
    M('Scarificateur thermique', 'SC-01', 'Tonte', 50, 32, 80, 210, 400),
    M('Tarière thermique 1 personne', 'TA-01', 'Plantation', 45, 28, 70, 190, 400),
    M('Mini-pelle 1,5 t', 'MP-01', 'Terrassement', 180, 120, 290, 750, 1500),
    M('Remorque 750 kg', 'RE-01', 'Transport', 30, 20, 45, 120, 300),
  ];

  function donnees() {
    let n = 0; const id = p => p + (++n).toString(36) + 'x';
    const auj = new Date(); auj.setHours(12, 0, 0, 0);
    const j = d => { const x = new Date(auj); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
    const annee = j(0).slice(0, 4);

    const settings = Object.assign(reglagesDefaut(), {
      nom: 'Les Jardins de la Vallée (exemple)', forme: 'SARL', adresse: '4 chemin des Saules', cp: '49100', ville: 'Angers',
      tel: '06 39 98 00 01', email: 'contact@jardins-vallee.example', siret: '123 456 789 00012', tvaIntra: 'FR12123456789',
      rcs: 'RCS Angers 123 456 789', assurance: 'RC pro n° 0000000 (exemple)', sapNumero: 'SAP123456789', sapDate: annee - 3 + '-03-01',
      dirigeant: 'Paul Martin', intervenants: 'Paul Martin, Léa Garnier',
      iban: 'FR76 3000 6000 0112 3456 7890 189', bic: 'AGRIFRPP', titulaire: 'Les Jardins de la Vallée',
    });

    const prix = PRIX.map(p => ({ id: id('p'), ...p }));
    const materiel = MATERIEL.map(m => ({ id: id('m'), ...m }));
    const pr = d => prix.find(p => p.designation === d);
    const L = (d, qte, extra = {}) => { const p = pr(d); return { designation: p.designation, description: p.description, qte, unite: p.unite, pu: p.pu, tva: p.tva, sap: p.sap, remise: 0, ...extra }; };

    const C = (o) => ({ id: id('c'), type: 'particulier', civilite: '', prenom: '', nom: '', societe: '', tel: '', tel2: '', email: '', adresse: '', cp: '49100', ville: 'Angers', sap: true, notes: '', cree: j(-200), ...o });
    const contacts = [
      C({ civilite: 'Mme', prenom: 'Martine', nom: 'Durand', tel: '06 39 98 10 01', email: 'martine.durand@example.fr', adresse: '12 rue des Lilas', notes: 'Haie de thuyas 40 ml côté rue. Portail code 1234. Préfère être appelée le matin.' }),
      C({ civilite: 'M.', prenom: 'Jean-Pierre', nom: 'Lefèvre', tel: '06 39 98 10 02', email: 'jp.lefevre@example.fr', adresse: '3 allée des Châtaigniers', cp: '49130', ville: 'Les Ponts-de-Cé', notes: 'Contrat d\'entretien mensuel. Paie par CESU préfinancé (comité d\'entreprise).' }),
      C({ civilite: 'M. et Mme', prenom: '', nom: 'Moreau', tel: '06 39 98 10 03', email: 'famille.moreau@example.fr', adresse: '27 route de Nantes', cp: '49070', ville: 'Beaucouzé', sap: false, notes: 'Projet d\'aménagement complet du jardin arrière (terrasse + massifs).' }),
      C({ civilite: 'Mme', prenom: 'Sophie', nom: 'Bernard', tel: '06 39 98 10 04', email: 'sophie.bernard@example.fr', adresse: '8 impasse du Verger' }),
      C({ civilite: 'M.', prenom: 'Hervé', nom: 'Petit', tel: '06 39 98 10 05', adresse: '51 avenue Pasteur', notes: 'Loue souvent le broyeur au printemps.' }),
      C({ type: 'professionnel', societe: 'Résidence Les Tilleuls (syndic)', prenom: 'Claire', nom: 'Robin', tel: '06 39 98 10 06', email: 'gestion@tilleuls.example', adresse: '2 place du Marché', sap: false, notes: 'Entretien des espaces verts de la copropriété. Paiement à 30 jours.' }),
    ];
    const [durand, lefevre, moreau, bernard, petit, tilleuls] = contacts;

    const compteurs = {};
    const numD = d => window.Calc.prochainNumero(compteurs, 'D', d);
    const numF = d => window.Calc.prochainNumero(compteurs, 'F', d);
    const numL = d => window.Calc.prochainNumero(compteurs, 'L', d);

    const devis = [];
    const factures = [];
    const paiements = [];
    const locations = [];
    const D = o => { const d = { id: id('d'), numero: numD(o.date), validite: 30, objet: '', adresseChantier: '', notes: '', statut: 'brouillon', signature: '', lignes: [], ...o }; devis.push(d); return d; };
    const F = o => { const f = { id: id('f'), numero: numF(o.date), echeance: o.date, objet: '', notes: '', lignes: [], franchise: false, ...o }; factures.push(f); return f; };
    const ttc = f => window.Calc.totaux(f.lignes).ttc;
    const Pay = (f, date, montant, mode, reference = '') => paiements.push({ id: id('r'), factureId: f.id, date, montant: montant == null ? ttc(f) : montant, mode, reference });

    // Durand : taille de haie au printemps et à l'automne, payées
    const d1 = D({ contactId: durand.id, date: j(-60), objet: 'Taille de haie de thuyas', statut: 'accepté', adresseChantier: '12 rue des Lilas, Angers',
      lignes: [L('Taille de haie hauteur 2 à 3 m (2 faces + dessus)', 40), L('Évacuation des déchets verts en déchetterie', 3), L('Frais de déplacement', 1)] });
    const f1 = F({ contactId: durand.id, date: j(-45), echeance: j(-45), objet: 'Taille de haie de thuyas', devisId: d1.id, lignes: d1.lignes.map(l => ({ ...l })) });
    d1.factureId = f1.id;
    Pay(f1, j(-44), null, 'CB sans contact (téléphone)', 'Tap to Pay');
    const f1b = F({ contactId: durand.id, date: j(-150), echeance: j(-150), objet: 'Taille de printemps', lignes: [L('Taille de haie — main-d\'œuvre', 6), L('Évacuation des déchets verts en déchetterie', 2), L('Frais de déplacement', 1)] });
    Pay(f1b, j(-150), null, 'Virement', 'QR virement');

    // Lefèvre : contrat mensuel payé en CESU préfinancé + chèque
    for (const m of [-120, -90, -60, -30]) {
      const f = F({ contactId: lefevre.id, date: j(m), echeance: j(m), objet: 'Entretien mensuel du jardin', lignes: [L('Contrat d\'entretien mensuel (forfait 4 h)', 1, { unite: 'mois' }), L('Tonte de pelouse avec ramassage', 1)] });
      Pay(f, j(m + 2), 100, 'CESU préfinancé', 'Titres CESU');
      Pay(f, j(m + 2), window.Calc.r2(ttc(f) - 100), 'Chèque', 'Chq n° 00' + (100 - m));
    }

    // Moreau : aménagement en cours (devis envoyé, non signé)
    D({ contactId: moreau.id, date: j(-9), objet: 'Aménagement du jardin arrière', statut: 'envoyé', adresseChantier: '27 route de Nantes, Beaucouzé',
      lignes: [{ type: 'titre', designation: 'Terrasse' }, L('Terrasse en dalles sur plots', 24), { type: 'titre', designation: 'Massifs et pelouse' },
        L('Création de massif (préparation, paillage, bordure)', 18), L('Plantation d\'arbuste (trou, amendement, paillage)', 25), L('Photinia Red Robin 60/80 cm, pot 5 L', 25),
        L('Pose de gazon en rouleau', 60), L('Pose de bordures acier', 22)] });

    // Bernard : devis brouillon de taille + facture en retard
    D({ contactId: bernard.id, date: j(-2), objet: 'Taille de haie et désherbage', lignes: [L('Taille de haie hauteur < 2 m (2 faces + dessus)', 30), L('Désherbage manuel des massifs et allées', 3), L('Frais de déplacement', 1)] });
    const f3 = F({ contactId: bernard.id, date: j(-40), echeance: j(-25), objet: 'Ramassage des feuilles et tonte', lignes: [L('Ramassage des feuilles', 4), L('Tonte de pelouse avec ramassage', 2), L('Évacuation des déchets verts en déchetterie', 1)] });

    // Syndic : facture partiellement payée
    const f4 = F({ contactId: tilleuls.id, date: j(-20), echeance: j(10), objet: 'Entretien des espaces verts — octobre', lignes: [L('Tonte de pelouse (surface)', 2400), L('Taille d\'arbustes et rosiers', 8, { sap: false }), L('Évacuation des déchets verts en déchetterie', 4, { sap: false })] });
    Pay(f4, j(-5), 300, 'Virement', 'Acompte');
    f4.lignes.forEach(l => { l.sap = false; });
    void f3;

    // Locations de matériel
    const mat = r => materiel.find(m => m.ref === r);
    const l1 = { id: id('l'), numero: numL(j(-12)), contactId: petit.id, lignes: [{ materielId: mat('BR-01').id, qte: 1 }], debut: j(-12), fin: j(-11), formule: 'weekend',
      caution: 800, cautionMode: 'Chèque', cautionStatut: 'restituée', statut: 'rendue', etatDepart: 'Bon état, plein fait', etatRetour: 'RAS, nettoyé', notes: '', retourLe: j(-11) };
    const fl1 = F({ contactId: petit.id, date: j(-11), echeance: j(-11), objet: 'Location ' + l1.numero, locationId: l1.id, lignes: window.Calc.lignesLocation(l1, materiel) });
    l1.factureId = fl1.id; l1.statut = 'facturée';
    Pay(fl1, j(-11), null, 'CB sans contact (téléphone)', 'Tap to Pay');
    locations.push(l1);
    locations.push({ id: id('l'), numero: numL(j(-1)), contactId: bernard.id, lignes: [{ materielId: mat('TH-01').id, qte: 1 }, { materielId: mat('RE-01').id, qte: 1 }], debut: j(-1), fin: j(1), formule: 'jour',
      caution: 600, cautionMode: 'Empreinte CB', cautionStatut: 'déposée', statut: 'en cours', etatDepart: 'Lame affûtée, plein fait', etatRetour: '', notes: '' });
    locations.push({ id: id('l'), numero: numL(j(0)), contactId: moreau.id, lignes: [{ materielId: mat('MP-01').id, qte: 1 }], debut: j(3), fin: j(4), formule: 'jour',
      caution: 1500, cautionMode: 'Chèque', cautionStatut: 'à recevoir', statut: 'réservée', etatDepart: '', etatRetour: '', notes: 'Livraison sur chantier le matin.' });

    return { version: 1, demo: true, settings, compteurs, contacts, prix, materiel, mainOeuvre: mainOeuvre(), devis, factures, paiements, locations };
  }

  function vide() {
    let n = 0; const id = p => p + Date.now().toString(36) + (++n);
    return { version: 1, demo: false, settings: reglagesDefaut(), compteurs: {}, contacts: [], prix: PRIX.map(p => ({ id: id('p'), ...p })),
      materiel: MATERIEL.map(m => ({ id: id('m'), ...m })), mainOeuvre: mainOeuvre(), devis: [], factures: [], paiements: [], locations: [] };
  }

  root.Demo = { donnees, vide, reglagesDefaut, mainOeuvre };
})(typeof window !== 'undefined' ? window : globalThis);
