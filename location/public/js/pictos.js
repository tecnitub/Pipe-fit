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
  };
  const CAT = { tuyauterie: 'cintreuse', soudage: 'tig', acces: 'nacelle', percage: 'carotteuse', mesure: 'pompe-epreuve', energie: 'groupe' };
  window.Pictos = {
    html: (id, titre = '') => `<svg viewBox="0 0 160 100" role="img" aria-label="${titre.replace(/"/g, '&quot;')}">${D[id] || D[CAT[id]] || D.groupe}</svg>`,
    categorie: id => window.Pictos.html(CAT[id] || id),
  };
})();
