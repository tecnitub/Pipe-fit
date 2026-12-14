// Tecniloc : pages lisibles par les moteurs de recherche. Pour chaque adresse du site (/location/sertisseuse, /kits/…,
// /zones/…), le titre, la description, l'adresse canonique, les données structurées schema.org et le contenu HTML.
// Le serveur s'en sert pour envoyer des pages complètes (avant tout JavaScript) et pour le plan du site ;
// le site s'en sert pour les pages sans interaction (secteurs desservis, page introuvable).
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(require('./catalogue'), require('./besoins'), require('./zones'));
  else racine.Pages = fabrique(racine.Catalogue, racine.Besoins, racine.Zones);
})(typeof self !== 'undefined' ? self : this, function (C, B, Z) {
  'use strict';

  const E = Z.ENTREPRISE;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euros = C.euros;
  // Nom court pour les titres : sans le contenu du lot (« + 3 molettes ») ni les précisions entre virgules ou parenthèses
  const court = nom => { const c = nom.split(/ \+ |, | \(/)[0].trim(); return c.length > 52 ? c.slice(0, 52).replace(/\s+\S*$/, '') : c; };
  // Description limitée à ~160 caractères, coupée sur un mot
  const coupe = (s, n = 158) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`);
  const min = s => (/^.[A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  const livraison = id => C.LIVRAISONS.find(z => z.id === id);
  // Adresse absolue d'une image du site (photos/…, logo/…) ; les images intégrées (data:) sont laissées telles quelles
  const absolue = (base, src) => (/^(data:|https?:)/.test(src) ? src : `${base}/${String(src).replace(/^\//, '')}`);

  /* ---------- Adresses ---------- */
  const U = {
    accueil: '/', catalogue: '/location', materiel: id => `/location/${id}`, ficheProduit: id => `/location/${id}/fiche-produit`,
    categorie: id => `/categorie/${id}`, besoins: '/besoin', besoin: id => `/besoin/${id}`, kits: '/kits', kit: id => `/kits/${id}`,
    urgence: '/urgence-chauffage', zones: '/zones', zone: id => `/zones/${id}`, reservation: '/reservation', suivi: '/suivi',
    comment: '/comment-louer', conditions: '/conditions',
  };

  /* ---------- Données structurées (schema.org) ---------- */
  function entreprise(base) {
    return {
      '@type': 'LocalBusiness', '@id': `${base}/#entreprise`, name: E.nom, alternateName: `${E.nom} — location de matériel ${E.societe}`,
      description: 'Location de matériel pour la tuyauterie, le génie climatique et le levage : sertissage, coupe, soudage, essais, mesure, froid, manutention et chaufferies mobiles de secours.',
      url: `${base}/`, telephone: E.telIntl, logo: `${base}/logo/logo-tecniloc.png`, image: `${base}/logo/logo-tecniloc.png`, priceRange: '€€',
      parentOrganization: { '@type': 'Organization', name: E.societe },
      address: { '@type': 'PostalAddress', streetAddress: E.rue, postalCode: E.cp, addressLocality: E.ville, addressRegion: E.region, addressCountry: 'FR' },
      openingHoursSpecification: E.horaires.flatMap(h => h.plages.map(([o, f]) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.jours, opens: o, closes: f }))),
      areaServed: [...new Set(Z.SECTEURS.flatMap(s => s.communes))].map(n => ({ '@type': 'City', name: n })),
    };
  }
  const fil = (base, etapes) => ({ '@type': 'BreadcrumbList', itemListElement: etapes.map(([nom, url], i) => ({ '@type': 'ListItem', position: i + 1, name: nom, item: `${base}${url}` })) });
  function produit(base, m) {
    const images = [m.photo, ...(m.galerie || []).map(g => g.src)].filter(Boolean).map(s => absolue(base, s));
    return {
      '@type': 'Product', '@id': `${base}${U.materiel(m.id)}#produit`, name: `Location ${m.nom}`, description: m.resume, category: C.categorie(m.cat).nom,
      brand: { '@type': 'Brand', name: m.marque.split(',')[0].trim() }, ...(m.ref ? { mpn: m.ref } : {}), ...(images.length ? { image: images } : {}),
      offers: {
        '@type': 'Offer', url: `${base}${U.materiel(m.id)}`, priceCurrency: 'EUR', price: m.jour, availability: 'https://schema.org/InStock',
        businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut', seller: { '@id': `${base}/#entreprise` },
        priceSpecification: [
          { '@type': 'UnitPriceSpecification', price: m.jour, priceCurrency: 'EUR', unitCode: 'DAY', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'DAY' }, valueAddedTaxIncluded: false },
          { '@type': 'UnitPriceSpecification', price: m.semaine, priceCurrency: 'EUR', unitCode: 'WEE', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'WEE' }, valueAddedTaxIncluded: false },
        ],
      },
    };
  }
  const liste = (base, nom, items) => ({ '@type': 'ItemList', name: nom, itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.nom, url: `${base}${x.url}` })) });

  /* ---------- Morceaux de contenu ---------- */
  const filAriane = etapes => `<div class="fil">${etapes.map(([nom, url], i) => (i < etapes.length - 1 ? `<a href="${url}">${esc(nom)}</a>` : esc(nom))).join(' › ')}</div>`;
  const image = m => (m.photo ? `<span class="picto a-photo"><img src="${esc(m.photo)}" alt="${esc(m.nom)}"></span>` : '');
  const carte = m => `<a class="carte" href="${U.materiel(m.id)}">${image(m)}<span class="carte-corps"><h3>${esc(m.nom)}</h3><p>${esc(m.resume)}</p>
    <span class="carte-prix"><span>dès <strong class="num">${euros(m.jour)}</strong> HT / jour</span><span class="discret">${euros(m.semaine)} la semaine</span></span></span></a>`;
  const ul = items => `<ul class="liste-caracs">${items.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const liensSecteurs = () => `<ul class="liens-secteurs">${Z.SECTEURS.map(s => `<li><a href="${U.zone(s.id)}">Location de matériel ${esc(s.a)}</a> <span class="discret">${esc(s.distance)}</span></li>`).join('')}</ul>`;
  const contact = () => `<p>Agence : ${esc(E.rue)}, ${E.cp} ${esc(E.ville)} · <a href="tel:${E.telIntl}">${E.tel}</a> · ${esc(E.horairesTexte)}.</p>`;

  /* ---------- Pages ---------- */
  function accueil() {
    const vedettes = ['sertisseuse', 'cento', 'coupe-orbitale-222', 'frigo', 'pompe-epreuve', 'chaufferie-150'].map(C.materiel);
    return {
      titre: 'Location de matériel à Annonay (Davézieux) | Tecniloc',
      description: 'Tecniloc loue à la journée, au week-end ou à la semaine le matériel de l\'atelier TECNITUB : sertisseuses REMS, coupe orbitale, soudage, essais, mesure, levage, chaufferies mobiles. Retrait à Davézieux ou livraison sur chantier.',
      fil: [['Accueil', '/']],
      contenu: `<section class="hero"><div class="hero-int"><div><h1>Location de matériel pour la tuyauterie et le génie climatique</h1>
        <p>Sertissage, coupe, soudage, essais, mesure, levage et chaufferies mobiles : le parc de l'atelier TECNITUB à Davézieux, près d'Annonay, entretenu et contrôlé après chaque location. Disponibilités en direct, réservation en ligne, retrait à l'agence ou livraison sur chantier.</p></div></div></section>
        <section class="section"><h2>Que devez-vous faire ?</h2><ul class="liste-caracs">${B.BESOINS.map(b => `<li><a href="${U.besoin(b.id)}">${esc(b.titre)}</a> : ${esc(b.desc)}</li>`).join('')}</ul></section>
        <section class="section"><h2>Kits prêts pour le chantier</h2><ul class="liste-caracs">${B.KITS.map(k => `<li><a href="${U.kit(k.id)}">${esc(k.nom)}</a></li>`).join('')}</ul></section>
        <section class="section"><h2>Notre parc</h2><ul class="liste-caracs">${C.CATEGORIES.map(c => `<li><a href="${U.categorie(c.id)}">Location ${esc(min(c.nom))}</a> : ${esc(c.desc)}</li>`).join('')}</ul></section>
        <section class="section"><h2>Les plus demandés</h2><div class="cartes">${vedettes.map(carte).join('')}</div></section>
        <section class="section"><h2>Professionnels du contrôle et du diagnostic</h2><p>Appareils de mesure étalonnés pour vos rapports : débits d'eau et d'air, équilibrage, température, humidité, gaz, inspection vidéo des canalisations. Certificat d'étalonnage, numéro de série et date de validité indiqués sur le bon de location ; location à la semaine, −${C.REMISE_LONGUE.taux * 100} % dès 4 semaines. <a href="${U.besoin('rapport')}">Choisir un appareil de mesure</a>.</p></section>
        <section class="section"><h2>Secteurs desservis</h2>${liensSecteurs()}<p><a href="${U.urgence}">Chauffage en panne ? Chaufferie mobile de secours</a></p>${contact()}</section>`,
    };
  }
  function catalogue(base, cat) {
    const c = cat && C.categorie(cat);
    if (cat && !c) return null;
    const ms = C.MATERIELS.filter(m => !c || m.cat === c.id);
    return {
      titre: c ? `Location ${min(c.nom)} | Tecniloc` : 'Matériel en location : tuyauterie, génie climatique | Tecniloc',
      description: c ? `Location ${min(c.nom)} à Davézieux (Annonay) : ${ms.length} matériels, de ${euros(Math.min(...ms.map(m => m.jour)))} à ${euros(Math.max(...ms.map(m => m.jour)))} HT par jour. ${c.desc} Retrait à l'agence ou livraison sur chantier.`
        : `${C.MATERIELS.length} matériels à louer à la journée, au week-end ou à la semaine : sertissage, coupe, soudage, essais, mesure, froid, levage, chaufferies mobiles. Agence à Davézieux, livraison sur chantier.`,
      fil: c ? [['Accueil', '/'], ['Matériel', U.catalogue], [c.nom, U.categorie(c.id)]] : [['Accueil', '/'], ['Matériel', U.catalogue]],
      jsonld: [liste(base, c ? c.nom : 'Matériel en location', ms.map(m => ({ nom: m.nom, url: U.materiel(m.id) })))],
      contenu: `<div class="conteneur">${filAriane(c ? [['Accueil', '/'], ['Matériel', U.catalogue], [c.nom, '']] : [['Accueil', '/'], ['Matériel', '']])}
        <h1>${c ? `Location ${esc(min(c.nom))}` : 'Tout le matériel en location'}</h1>${c ? `<p>${esc(c.desc)}</p>` : ''}
        <nav class="filtres-cats" aria-label="Catégories"><a href="${U.catalogue}">Tout</a>${C.CATEGORIES.map(x => `<a href="${U.categorie(x.id)}">${esc(x.nom)}</a>`).join('')}</nav>
        <div class="cartes">${ms.map(carte).join('')}</div></div>`,
    };
  }
  function materiel(base, id) {
    const m = C.materiel(id);
    if (!m) return null;
    const cat = C.categorie(m.cat);
    const kits = B.KITS.filter(k => k.lignes.some(l => l.materiel === m.id));
    const lies = C.MATERIELS.filter(x => x.accessoireDe === m.id), parent = m.accessoireDe && C.materiel(m.accessoireDe);
    return {
      titre: `Location ${min(court(m.nom))} | Tecniloc`,
      description: `${m.resume} Location ${euros(m.jour)} HT / jour, ${euros(m.semaine)} HT / semaine. Retrait à Davézieux (Annonay) ou livraison sur chantier.`,
      image: m.photo, fil: [['Accueil', '/'], [cat.nom, U.categorie(cat.id)], [m.nom, U.materiel(m.id)]],
      jsonld: [produit(base, m)],
      contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], [cat.nom, U.categorie(cat.id)], [m.nom, '']])}
        <div class="fiche"><div>
          ${m.photo ? `<div class="fiche-visuel">${image(m)}</div>` : ''}
          <h1>${esc(m.nom)}</h1><p>${esc(m.resume)}</p>
          <div class="tarifs"><div class="tarif"><small>Jour</small><strong class="num">${euros(m.jour)}</strong><small>HT</small></div>
            <div class="tarif"><small>Week-end</small><strong class="num">${euros(m.weekend)}</strong><small>ven. soir → lun. matin</small></div>
            <div class="tarif"><small>Semaine</small><strong class="num">${euros(m.semaine)}</strong><small>7 jours</small></div></div>
          <p class="discret">Dès 4 semaines : −${C.REMISE_LONGUE.taux * 100} %. Caution : ${euros(m.caution)} (non encaissée). ${m.parc} unité${m.parc > 1 ? 's' : ''} dans notre parc. Marque : ${esc(m.marque)}${m.ref ? `, référence ${esc(m.ref)}` : ''}.</p>
          ${m.note ? `<p>${esc(m.note)}</p>` : ''}${m.caces ? `<p>${esc(m.caces)}</p>` : ''}
          ${parent ? `<p>S'utilise avec : <a href="${U.materiel(parent.id)}">${esc(parent.nom)}</a>.</p>` : ''}
          <h2>Plage d'utilisation</h2>${ul(m.plage.map(esc))}
          <h2>Caractéristiques</h2>${ul(m.caracs.map(esc))}
          <h2>Fourni avec</h2>${ul(m.inclus.length ? m.inclus.map(esc) : ['Matériel seul'])}
          ${m.etalonnage ? `<h2>Étalonnage et traçabilité</h2>${ul(C.etalonnageLignes(m).map(esc))}` : ''}
          ${lies.length ? `<h2>Accessoires à louer avec</h2>${ul(lies.map(x => `<a href="${U.materiel(x.id)}">${esc(x.nom)}</a> — ${euros(x.jour)} HT / jour`))}` : ''}
          ${m.conso.length ? `<h2>Consommables et options</h2>${ul(m.conso.map(c => `${esc(c.nom)}${c.ref ? ` (réf. ${esc(c.ref)})` : ''} : ${c.prix ? `${euros(c.prix)} HT / ${esc(c.unite)}` : esc(c.unite)}`))}` : ''}
          ${kits.length ? `<h2>Existe en kit</h2>${ul(kits.map(k => `<a href="${U.kit(k.id)}">${esc(k.nom)}</a>`))}` : ''}
          <p><a href="${U.ficheProduit(m.id)}">Fiche produit à imprimer</a>${m.fiche ? ` · <a href="${esc(m.fiche)}">Fiche technique du fabricant</a>` : ''}</p>
        </div></div></div>`,
    };
  }
  function besoin(base, id) {
    if (!id) {
      return { titre: 'Quel matériel louer ? Recherche par travail | Tecniloc',
        description: 'Couper un tube, sertir, souder du PE, fileter, geler une conduite, éprouver un réseau, mesurer des débits, lever une charge, chauffer en secours : indiquez diamètre, matière, pression d\'essai, procédé de soudage ou poids de la charge, nous vous indiquons le matériel adapté.',
        fil: [['Accueil', '/'], ['Trouver le bon matériel', U.besoins]],
        contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Trouver le bon matériel', '']])}<h1>Que devez-vous faire ?</h1>
          ${ul(B.BESOINS.map(b => `<a href="${U.besoin(b.id)}">${esc(b.titre)}</a> : ${esc(b.desc)}`))}</div>` };
    }
    const b = B.besoin(id);
    if (!b) return null;
    const sols = b.solutions.map(s => ({ ...s, m: C.materiel(s.materiel) })).filter(s => s.m);
    const kits = B.KITS.filter(k => k.besoin === b.id);
    return {
      titre: `${b.titre} : matériel à louer | Tecniloc`,
      description: `${b.desc} ${sols.length} matériel${sols.length > 1 ? 's' : ''} en location à Davézieux (Annonay), dès ${euros(Math.min(...sols.map(s => s.m.jour)))} HT par jour.`,
      fil: [['Accueil', '/'], ['Trouver le bon matériel', U.besoins], [b.titre, U.besoin(b.id)]],
      jsonld: [liste(base, b.titre, sols.map(s => ({ nom: s.m.nom, url: U.materiel(s.m.id) })))],
      contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Trouver le bon matériel', U.besoins], [b.titre, '']])}<h1>${esc(b.titre)}</h1><p>${esc(b.desc)}</p>
        ${b.urgence ? `<p><a href="${U.urgence}">Chaudière en panne : demande d'urgence</a></p>` : ''}
        <div class="solutions">${sols.map(s => `<div class="solution"><div><h3><a href="${U.materiel(s.m.id)}">${esc(s.m.nom)}</a></h3>
          <div class="discret">${esc(B.limites(s))}</div>
          ${s.avec ? `<div class="avec">À louer avec : ${s.avec.map(a => `<a href="${U.materiel(a.materiel)}">${esc(C.materiel(a.materiel).nom)}</a> (${esc(B.limites(a))})`).join(', ')}</div>` : ''}</div>
          <div class="solution-prix"><span>dès <strong class="num">${euros(s.m.jour)}</strong> HT / jour</span></div></div>`).join('')}</div>
        ${kits.length ? `<h2>Kits pour ce travail</h2>${ul(kits.map(k => `<a href="${U.kit(k.id)}">${esc(k.nom)}</a> : ${esc(k.desc)}`))}` : ''}</div>`,
    };
  }
  function kit(base, id) {
    if (!id) {
      return { titre: 'Kits de location pour le chantier | Tecniloc',
        description: `${B.KITS.length} kits de matériel réservés en une fois aux mêmes dates : sertissage cuivre et multicouche, tuyauterie inox DN 200 et DN 300, vanne sans vidange, épreuve avec PV, mesures RE2020, intervention frigorifique.`,
        fil: [['Accueil', '/'], ['Kits chantier', U.kits]], jsonld: [liste(base, 'Kits chantier', B.KITS.map(k => ({ nom: k.nom, url: U.kit(k.id) })))],
        contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Kits chantier', '']])}<h1>Kits prêts pour le chantier</h1>
          ${ul(B.KITS.map(k => { const p = B.prixKit(k); return `<a href="${U.kit(k.id)}">${esc(k.nom)}</a> : ${esc(k.desc)} ${euros(p.jour)} HT / jour.`; }))}</div>` };
    }
    const k = B.kit(id);
    if (!k) return null;
    const ms = k.lignes.map(l => C.materiel(l.materiel)), p = B.prixKit(k);
    return {
      titre: `Kit ${min(k.nom)} en location | Tecniloc`,
      description: `${k.desc} ${ms.length > 1 ? `${ms.length} matériels réservés ensemble` : 'Location'} : ${euros(p.jour)} HT / jour, ${euros(p.semaine)} HT / semaine. Retrait à Davézieux ou livraison sur chantier.`,
      image: (ms.find(m => m.photo) || {}).photo, fil: [['Accueil', '/'], ['Kits chantier', U.kits], [k.nom, U.kit(k.id)]],
      jsonld: [{ '@type': 'Product', name: `Kit de location ${k.nom}`, description: k.desc, isRelatedTo: ms.map(m => ({ '@id': `${base}${U.materiel(m.id)}#produit` })),
        offers: { '@type': 'Offer', url: `${base}${U.kit(k.id)}`, priceCurrency: 'EUR', price: p.jour, businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut', seller: { '@id': `${base}/#entreprise` },
          priceSpecification: { '@type': 'UnitPriceSpecification', price: p.jour, priceCurrency: 'EUR', unitCode: 'DAY', valueAddedTaxIncluded: false } } }],
      contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Kits chantier', U.kits], [k.nom, '']])}<h1>${esc(k.nom)}</h1><p>${esc(k.desc)}</p>
        <p>Kit : ${euros(p.jour)} HT / jour, ${euros(p.semaine)} HT / semaine, caution ${euros(p.caution)}.</p>
        <h2>Contenu du kit</h2>${ul(ms.map(m => `<a href="${U.materiel(m.id)}">${esc(m.nom)}</a> : ${esc(m.resume)} ${euros(m.jour)} HT / jour.`))}</div>`,
    };
  }
  function urgence(base) {
    const ch = C.MATERIELS.filter(m => m.cat === 'chaufferie');
    return {
      titre: 'Urgence chauffage : chaufferie mobile de secours | Tecniloc',
      description: `Chaudière en panne ? Chaufferie mobile de secours de 50 à 1 000 kW, livrée, raccordée et mise en service par nos techniciens en Ardèche, Loire, Drôme, Isère et Rhône. Appelez le ${E.tel}.`,
      fil: [['Accueil', '/'], ['Urgence chauffage', U.urgence]],
      jsonld: [{ '@type': 'Service', name: 'Location de chaufferie mobile de secours', serviceType: 'Chauffage de secours', provider: { '@id': `${base}/#entreprise` },
        areaServed: Z.SECTEURS.map(s => ({ '@type': 'AdministrativeArea', name: s.nom })), offers: ch.map(m => ({ '@type': 'Offer', name: m.nom, price: m.jour, priceCurrency: 'EUR', url: `${base}${U.materiel(m.id)}` })) }],
      contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Urgence chauffage', '']])}<section class="urgence-tete"><div><h1>Chauffage en panne ?</h1>
        <p>Chaufferie mobile de secours de 50 à 1 000 kW, livrée, raccordée sur votre réseau et mise en service par nos techniciens. Pour les logements collectifs, écoles, EHPAD, bureaux et sites industriels.</p></div>
        <a class="btn btn-urgence btn-large" href="tel:${E.telIntl}">Appeler l'agence : ${E.tel}</a></section>
        ${ul(ch.map(m => `<a href="${U.materiel(m.id)}">${esc(m.nom)}</a> : ${euros(m.jour)} HT / jour`))}</div>`,
    };
  }
  function zone(base, id) {
    if (!id) {
      return { titre: 'Secteurs desservis et livraison sur chantier | Tecniloc',
        description: 'Retrait à l\'agence de Davézieux ou livraison sur chantier : Annonay et Nord-Ardèche, vallée du Rhône, Saint-Étienne, Valence et Drôme, Lyon sud et Nord-Isère.',
        fil: [['Accueil', '/'], ['Secteurs desservis', U.zones]],
        contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Secteurs desservis', '']])}<h1>Secteurs desservis</h1>
          <p>Le matériel se retire à l'agence de Davézieux, à l'entrée d'Annonay, ou se fait livrer sur chantier. Prix de la livraison, aller et retour compris :</p>
          ${ul(C.LIVRAISONS.filter(z => z.prix).map(z => `${esc(z.nom)} : ${euros(z.prix)} HT`))}${liensSecteurs()}${contact()}</div>` };
    }
    const s = Z.secteur(id);
    if (!s) return null;
    const z = livraison(s.zone), ms = s.vedettes.map(C.materiel).filter(Boolean);
    const autres = Z.SECTEURS.filter(x => x.id !== s.id);
    return {
      titre: `Location de matériel ${s.a} | Tecniloc`,
      description: `Location de matériel ${s.a} et environs (${s.communes.slice(0, 4).join(', ')}…) : sertisseuses, coupe, soudage, essais, mesure, levage, chaufferies. Livraison sur chantier ${euros(z.prix)} HT aller-retour.`,
      fil: [['Accueil', '/'], ['Secteurs desservis', U.zones], [`Location de matériel ${s.a}`, U.zone(s.id)]],
      jsonld: [{ '@type': 'Service', name: `Location de matériel ${s.a}`, serviceType: 'Location de matériel', provider: { '@id': `${base}/#entreprise` },
        areaServed: s.communes.map(n => ({ '@type': 'City', name: n })), offers: { '@type': 'Offer', name: `Livraison sur chantier (${z.nom})`, price: z.prix, priceCurrency: 'EUR' } }],
      contenu: `<div class="conteneur">${filAriane([['Accueil', '/'], ['Secteurs desservis', U.zones], [s.court, '']])}
        <h1>Location de matériel ${esc(s.a)}</h1><p class="chapeau">${esc(s.nom.charAt(0).toUpperCase() + s.nom.slice(1))}, ${esc(s.distance)}.</p>
        <p>${esc(s.intro)}</p>${ul(s.atouts.map(esc))}
        <h2>Livraison sur chantier</h2><p>${esc(z.nom)} : <strong>${euros(z.prix)} HT</strong>, aller et retour compris. Supplément porte-engin pour les engins lourds (gerbeur, chaufferies) : ${euros(C.PORTE_ENGIN)} HT. Retrait à l'agence de Davézieux sans frais.</p>
        <h2>Communes desservies</h2><p class="communes">${s.communes.map(esc).join(' · ')}, et les communes voisines.</p>
        <h2>Matériel souvent loué ${esc(s.a)}</h2><div class="cartes">${ms.map(carte).join('')}</div>
        <h2>Chauffage en panne ?</h2><p><a href="${U.urgence}">Chaufferie mobile de secours de 50 à 1 000 kW</a>, livrée et mise en service par nos techniciens.</p>
        <h2>Autres secteurs</h2>${ul(autres.map(x => `<a href="${U.zone(x.id)}">Location de matériel ${esc(x.a)}</a>`))}${contact()}</div>`,
    };
  }
  const simple = (titre, description, h1, fil2, texte) => ({ titre, description, fil: fil2, contenu: `<div class="conteneur">${filAriane(fil2.map(([n, u], i) => [n, i < fil2.length - 1 ? u : '']))}<h1>${h1}</h1>${texte || ''}</div>` });

  // Page correspondant à une adresse : null si l'adresse n'existe pas
  function page(chemin, base = '') {
    const seg = String(chemin || '/').split('?')[0].split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch (e) { return s; } });
    const [a, b2, c2] = seg;
    let p = null, index = true;
    if (!a) p = accueil(base);
    else if (a === 'location' && !b2) p = catalogue(base);
    else if (a === 'location' && b2 && !c2) p = materiel(base, b2);
    else if (a === 'location' && b2 && c2 === 'fiche-produit' && C.materiel(b2)) {
      const m = C.materiel(b2);
      p = { titre: `Fiche produit ${m.nom} | Tecniloc`, description: m.resume, canonique: U.materiel(m.id), fil: [], contenu: materiel(base, b2).contenu };
    } else if (a === 'categorie' && b2 && !c2) p = catalogue(base, b2);
    else if (a === 'besoin' && !c2) p = besoin(base, b2);
    else if (a === 'kits' && !c2) p = kit(base, b2);
    else if (a === 'urgence-chauffage' && !b2) p = urgence(base);
    else if (a === 'zones' && !c2) p = zone(base, b2);
    else if (a === 'comment-louer' && !b2) p = simple('Comment louer : tarifs, livraison, caution, assurance | Tecniloc', 'Tarifs jour, week-end et semaine, livraison sur chantier, caution non encaissée, garantie casse-vol, prolongation et annulation : comment louer du matériel chez Tecniloc.', 'Comment louer', [['Accueil', '/'], ['Comment louer', U.comment]]);
    else if (a === 'conditions' && !b2) p = simple('Conditions générales de location | Tecniloc', 'Conditions générales de location de matériel Tecniloc (TECNITUB SARL).', 'Conditions générales de location', [['Accueil', '/'], ['Conditions générales', U.conditions]]);
    else if ((a === 'reservation' || a === 'suivi') && !b2) { index = false; p = simple(a === 'suivi' ? 'Suivre ma réservation | Tecniloc' : 'Ma réservation | Tecniloc', 'Réservation de matériel Tecniloc.', a === 'suivi' ? 'Suivre ou annuler une réservation' : 'Ma réservation', [['Accueil', '/']]); }
    else if (a === 'confirmation' && b2 && !c2) { index = false; p = simple('Demande envoyée | Tecniloc', 'Demande de réservation envoyée.', 'Demande de réservation envoyée', [['Accueil', '/']]); }
    if (!p) return null;
    if (a === 'location' && c2) index = false; // fiche produit imprimable : même contenu que la page du matériel
    const canonique = p.canonique || (seg.length ? `/${seg.map(encodeURIComponent).join('/')}` : '/');
    const jsonld = [entreprise(base), ...(p.fil && p.fil.length > 1 ? [fil(base, p.fil)] : []), ...(p.jsonld || [])];
    return { ...p, description: coupe(p.description), index, canonique, jsonld: { '@context': 'https://schema.org', '@graph': jsonld } };
  }
  function introuvable() {
    return { titre: 'Page introuvable | Tecniloc', description: 'Cette page n\'existe pas ou plus.', index: false, canonique: null,
      contenu: `<div class="conteneur vide-etat"><h1>Page introuvable</h1><p>Cette adresse n'existe pas ou plus.</p><p><a class="btn btn-primaire" href="${U.catalogue}">Voir tout le matériel</a> <a class="btn btn-lien" href="/">Accueil</a></p></div>` };
  }

  // Adresses à déclarer dans le plan du site (sitemap.xml)
  function adresses() {
    return ['/', U.catalogue, ...C.CATEGORIES.map(c => U.categorie(c.id)), ...C.MATERIELS.map(m => U.materiel(m.id)), U.besoins, ...B.BESOINS.map(b => U.besoin(b.id)),
      U.kits, ...B.KITS.map(k => U.kit(k.id)), U.urgence, U.zones, ...Z.SECTEURS.map(s => U.zone(s.id)), U.comment, U.conditions];
  }

  return { U, page, introuvable, adresses, absolue, zone };
});
