// Pictogrammes du matériel (dessins au trait, couleur du texte courant). Pictos.html(id) renvoie un <svg>.
(function () {
  'use strict';
  const T = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  const A = 'fill="#E0701B" stroke="none"'; // touche d'accent
  const tube = (x1, x2, y) => `<rect x="${x1}" y="${y - 7}" width="${x2 - x1}" height="14" rx="2" ${T}/>`;
  const D = {
    sertisseuse: `<path ${T} d="M40 62h40l10-14h22a8 8 0 0 1 0 16H96l-6 26H62l4-28H40z"/><path ${T} d="M112 48c10-10 22-10 28 0M112 64c10 10 22 10 28 0"/><circle cx="130" cy="56" r="5" ${A}/><rect x="60" y="82" width="34" height="10" rx="2" ${A}/>`,
    cintreuse: `<path ${T} d="M24 80h40a30 30 0 0 0 30-30V18"/><path ${T} d="M24 66h40a16 16 0 0 0 16-16V18"/><path ${T} d="M110 50a38 38 0 0 1-38 38"/><circle cx="66" cy="52" r="6" ${A}/><path ${T} d="M120 88h24M132 88V60"/>`,
    filiere: `${tube(14, 96, 50)}<path ${T} d="M74 43l-4 14M82 43l-4 14M90 43l-4 14"/><rect x="96" y="30" width="34" height="40" rx="6" ${T}/><path ${T} d="M130 50h18"/><circle cx="113" cy="50" r="7" ${A}/>`,
    'coupe-orbital': `${tube(10, 150, 54)}<circle cx="80" cy="54" r="26" ${T}/><circle cx="80" cy="54" r="34" ${T} stroke-dasharray="4 6"/><circle cx="80" cy="28" r="6" ${A}/>`,
    rainureuse: `${tube(10, 110, 60)}<circle cx="104" cy="40" r="12" ${T}/><circle cx="104" cy="80" r="12" ${T}/><rect x="118" y="24" width="30" height="72" rx="5" ${T}/><path ${T} d="M86 53v14"/><circle cx="104" cy="40" r="4" ${A}/>`,
    tig: `<path ${T} d="M30 30l60 30M90 60l12-6 10 20-12 6z"/><path ${T} d="M30 30c-8-4-14 2-10 10l66 34"/><path ${A} d="M112 82l8-4 4 10 10-2-8 8 6 8-10-2-4 10-2-10-10 2 6-8z"/>${tube(70, 150, 96)}`,
    orbital: `${tube(8, 152, 56)}<rect x="62" y="22" width="36" height="68" rx="8" ${T}/><path ${T} d="M80 22V8h34"/><circle cx="80" cy="56" r="8" ${A}/>`,
    mma: `<path ${T} d="M24 34h40l8 8-8 8H24z"/><path ${T} d="M72 42h40l18 30"/><path ${A} d="M128 70l8-4 3 10 10-1-8 7 6 8-10-3-3 10-2-10-10 1 7-7z"/><rect x="20" y="64" width="44" height="28" rx="4" ${T}/>`,
    nacelle: `<rect x="38" y="80" width="84" height="12" rx="3" ${T}/><circle cx="48" cy="94" r="4" ${A}/><circle cx="112" cy="94" r="4" ${A}/><path ${T} d="M46 80l68-20M46 60l68 20M46 60l68-20M46 40l68 20"/><rect x="34" y="28" width="92" height="10" rx="2" ${T}/><path ${T} d="M38 28V12h84v16M80 12v16"/>`,
    echafaudage: `<path ${T} d="M50 92V10M110 92V10M50 30h60M50 56h60M50 82h60M50 30l60 26M50 56l60 26"/><rect x="44" y="22" width="72" height="8" rx="2" ${A}/><circle cx="50" cy="94" r="3" ${T}/><circle cx="110" cy="94" r="3" ${T}/>`,
    'leve-gaine': `<path ${T} d="M74 92V10h12v82M60 92l20-14 20 14"/><path ${T} d="M86 24h40v8H86M86 40h40"/><rect x="96" y="12" width="40" height="12" rx="2" ${A}/><circle cx="60" cy="94" r="3" ${T}/><circle cx="100" cy="94" r="3" ${T}/>`,
    carotteuse: `<path ${T} d="M40 92h60M52 92V12h8v80"/><rect x="60" y="24" width="40" height="30" rx="5" ${T}/><path ${T} d="M74 54v14h12V54"/><rect x="72" y="68" width="16" height="24" rx="2" ${A}/>`,
    perforateur: `<path ${T} d="M30 40h70a10 10 0 0 1 10 10v4a10 10 0 0 1-10 10H70l-6 26H40l6-26H30z"/><path ${T} d="M110 52h36"/><path ${A} d="M140 46l12 6-12 6z"/><rect x="36" y="34" width="20" height="36" rx="4" ${T}/>`,
    'pompe-epreuve': `<rect x="20" y="58" width="80" height="34" rx="5" ${T}/><circle cx="118" cy="40" r="26" ${T}/><path ${T} d="M118 40l12-12"/><circle cx="118" cy="40" r="4" ${A}/><path ${T} d="M100 72h18V66M40 58V46h40v12"/>`,
    camera: `<rect x="16" y="20" width="64" height="46" rx="5" ${T}/><rect x="24" y="28" width="48" height="30" rx="2" ${A} opacity=".85"/><circle cx="114" cy="62" r="28" ${T}/><circle cx="114" cy="62" r="12" ${T}/><path ${T} d="M86 62H48v30h96"/>`,
    recuperation: `<rect x="34" y="30" width="92" height="60" rx="8" ${T}/><circle cx="62" cy="56" r="12" ${T}/><circle cx="98" cy="56" r="12" ${T}/><path ${T} d="M62 56l6-6M98 56l-6-6M60 30V18h40v12"/><rect x="52" y="76" width="56" height="6" rx="2" ${A}/>`,
    groupe: `<rect x="22" y="30" width="116" height="56" rx="6" ${T}/><path ${T} d="M22 44h116M40 30V18h80v12"/><circle cx="56" cy="66" r="12" ${T}/><rect x="86" y="56" width="36" height="8" rx="2" ${A}/><rect x="86" y="70" width="16" height="8" rx="2" ${T}/><circle cx="34" cy="90" r="4" ${T}/><circle cx="126" cy="90" r="4" ${T}/>`,
    pinces: `<path ${T} d="M30 30h40l8 10-8 10H30z"/><circle cx="50" cy="40" r="5" ${A}/><path ${T} d="M82 30h40l8 10-8 10H82z"/><circle cx="102" cy="40" r="5" ${A}/><path ${T} d="M30 62h40l8 10-8 10H30zM82 62h40l8 10-8 10H82z"/>`,
    chanfreineuse: `${tube(8, 80, 54)}<rect x="80" y="30" width="40" height="48" rx="6" ${T}/><path ${T} d="M120 54h26"/><path ${A} d="M80 40l-10 14 10 14z"/>`,
    mig: `<rect x="20" y="30" width="56" height="60" rx="5" ${T}/><circle cx="48" cy="56" r="14" ${T}/><circle cx="48" cy="56" r="4" ${A}/><path ${T} d="M76 50c30 0 40 10 50 30l10-6"/><path ${A} d="M136 72l8-3 2 9 9-1-7 6 5 7-9-2-3 9-2-9-9 1z"/>`,
    positionneur: `<path ${T} d="M30 92h100M60 92l10-40h20l10 40"/><path ${T} d="M48 52l64-24"/><rect x="46" y="18" width="68" height="14" rx="3" transform="rotate(-20 80 25)" ${A}/>`,
    polyfuseur: `<path ${T} d="M20 50h50l10-10h40a10 10 0 0 1 0 20H80L70 50"/><rect x="118" y="34" width="22" height="32" rx="4" ${A}/><path ${T} d="M30 50v30h20V50"/>`,
    electrofusion: `<rect x="20" y="28" width="60" height="50" rx="6" ${T}/><rect x="30" y="38" width="40" height="14" rx="2" ${A}/>${tube(96, 152, 64)}<rect x="110" y="52" width="28" height="24" rx="4" ${T}/><path ${T} d="M80 50c12 0 20 0 30 6"/>`,
    'bout-a-bout': `${tube(6, 70, 54)}${tube(90, 154, 54)}<path ${T} d="M60 30v48M100 30v48M40 84h80"/><rect x="74" y="34" width="12" height="40" rx="3" ${A}/>`,
    enregistreur: `<rect x="34" y="18" width="70" height="70" rx="8" ${T}/><path ${T} d="M44 64l12-14 10 8 14-20 14 10"/><path ${A} d="M44 74h50v4H44z"/><path ${T} d="M104 52h22v30"/><circle cx="126" cy="86" r="6" ${T}/>`,
    frigo: `<rect x="18" y="34" width="56" height="54" rx="5" ${T}/><path ${T} d="M28 48h36M28 58h36M28 68h36"/><path ${T} d="M74 48c30 0 30 10 44 10M74 62c30 0 30 10 44 10"/>${tube(110, 156, 64)}<rect x="116" y="50" width="12" height="28" rx="3" ${A}/><rect x="134" y="50" width="12" height="28" rx="3" ${A}/>`,
    desembouage: `<rect x="30" y="44" width="70" height="44" rx="6" ${T}/><circle cx="65" cy="66" r="12" ${T}/><path ${T} d="M65 66l8-6"/><path ${T} d="M100 56c20 0 30-20 44-20M100 76c20 0 30 10 44 10"/><path ${A} d="M140 30l10 6-10 6z"/>`,
    debitmetre: `${tube(8, 152, 70)}<rect x="40" y="52" width="16" height="10" rx="2" ${A}/><rect x="100" y="52" width="16" height="10" rx="2" ${A}/><rect x="58" y="14" width="44" height="30" rx="5" ${T}/><path ${T} d="M48 52V40h10M108 52V40h-6"/>`,
    mesure: `<rect x="44" y="12" width="48" height="78" rx="8" ${T}/><rect x="52" y="22" width="32" height="22" rx="3" ${A}/><circle cx="60" cy="60" r="4" ${T}/><circle cx="76" cy="60" r="4" ${T}/><path ${T} d="M92 70c24 0 30-30 50-30"/><circle cx="142" cy="40" r="6" ${T}/>`,
    cones: `<path ${T} d="M30 20h50l-12 44H42z"/><path ${T} d="M48 64v24h12V64"/><path ${T} d="M94 20h50l-14 44h-22z"/><rect x="112" y="64" width="12" height="24" rx="3" ${A}/>`,
    balometre: `<path ${T} d="M30 18h100l-30 36H60z"/><rect x="62" y="54" width="36" height="16" rx="3" ${A}/><path ${T} d="M80 70v24"/>`,
    'camera-thermique': `<rect x="26" y="20" width="80" height="50" rx="8" ${T}/><rect x="36" y="30" width="44" height="30" rx="3" ${A}/><circle cx="92" cy="45" r="7" ${T}/><path ${T} d="M56 70l-6 22h24l-6-22"/>`,
    manifold: `<rect x="26" y="50" width="108" height="20" rx="5" ${T}/><circle cx="56" cy="34" r="16" ${T}/><circle cx="104" cy="34" r="16" ${T}/><path ${T} d="M56 34l8-6M104 34l-8-6"/><path ${T} d="M50 70c0 14-20 14-20 24M110 70c0 14 20 14 20 24M80 70v24"/><circle cx="80" cy="60" r="4" ${A}/>`,
    detecteur: `<rect x="40" y="40" width="40" height="50" rx="8" ${T}/><rect x="48" y="50" width="24" height="12" rx="2" ${A}/><path ${T} d="M80 50c30-10 40-20 60-34"/><circle cx="140" cy="16" r="4" ${T}/>`,
    palan: `<path ${T} d="M20 14h120"/><rect x="60" y="18" width="40" height="30" rx="6" ${T}/><path ${T} d="M80 48v26a8 8 0 1 1-8 8"/><path ${A} d="M64 30h32v8H64z"/>`,
    portique: `<path ${T} d="M24 92l16-80h80l16 80M40 12h80"/><rect x="68" y="16" width="24" height="16" rx="3" ${A}/><path ${T} d="M80 32v30a6 6 0 1 1-6 6"/>`,
    rouleurs: `<rect x="20" y="40" width="120" height="20" rx="4" ${T}/><circle cx="40" cy="72" r="8" ${T}/><circle cx="64" cy="72" r="8" ${T}/><circle cx="96" cy="72" r="8" ${T}/><circle cx="120" cy="72" r="8" ${T}/><rect x="40" y="22" width="80" height="18" rx="3" ${A}/>`,
    palonnier: `<path ${T} d="M80 8v14M30 26h100"/><rect x="28" y="22" width="104" height="8" rx="2" ${A}/><path ${T} d="M40 30v20M120 30v20"/>${tube(16, 144, 64)}`,
    gerbeur: `<path ${T} d="M60 10v76M76 10v76M60 30h16"/><path ${T} d="M76 70h60M76 84h60"/><rect x="18" y="50" width="42" height="40" rx="6" ${T}/><rect x="90" y="40" width="40" height="26" rx="2" ${A}/><circle cx="34" cy="94" r="4" ${T}/>`,
    'monte-materiaux': `<path ${T} d="M50 94L110 10M60 94L120 10"/><path ${T} d="M50 94h30"/><rect x="88" y="30" width="30" height="18" rx="2" transform="rotate(-55 103 39)" ${A}/>`,
    'monte-escalier': `<path ${T} d="M10 92h30V74h30V56h30V38h30"/><path ${T} d="M76 66l30-40"/><rect x="88" y="8" width="34" height="26" rx="3" ${A}/><circle cx="76" cy="66" r="6" ${T}/>`,
    grue: `<path ${T} d="M40 90V24l80 10M40 90h80M60 90L40 60M120 34v16a6 6 0 1 1-6 6"/><path ${T} d="M40 60l30-20"/><rect x="58" y="44" width="12" height="20" rx="2" transform="rotate(-35 64 54)" ${A}/>`,
    cric: `<rect x="50" y="64" width="60" height="26" rx="4" ${T}/><rect x="64" y="34" width="32" height="30" rx="3" ${T}/><rect x="72" y="16" width="16" height="18" rx="2" ${A}/><path ${T} d="M110 74h34"/>`,
    chaufferie: `<rect x="14" y="34" width="132" height="56" rx="4" ${T}/><path ${T} d="M112 34V10h12v24"/><path ${T} d="M30 46v32M44 46v32M58 46v32"/><circle cx="96" cy="62" r="12" ${T}/><path ${A} d="M96 52c6 8 6 14 0 20-6-6-6-12 0-20z"/>`,
  };
  const CAT = { sertissage: 'sertisseuse', preparation: 'coupe-orbital', soudage: 'tig', assemblage: 'filiere', essais: 'pompe-epreuve', mesure: 'mesure', froid: 'manifold', manutention: 'palan', chaufferie: 'chaufferie' };
  window.Pictos = {
    html: (id, titre = '') => `<svg viewBox="0 0 160 100" role="img" aria-label="${titre.replace(/"/g, '&quot;')}">${D[id] || D[CAT[id]] || D.groupe}</svg>`,
    categorie: id => window.Pictos.html(CAT[id] || id),
  };
})();
