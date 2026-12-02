"""Génère les logos Tecnologie (SVG, texte vectorisé avec Inter Display, licence OFL)."""
import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
FONTS = '/usr/share/fonts/opentype/inter/'
MARINE, ACCENT, GRIS = '#1F3864', '#E0701B', '#5B6676'


def texte(chaine, police, taille, x, y, espacement=0.0):
    """Chemin SVG du texte, ligne de base en y. Renvoie (d, largeur)."""
    f = TTFont(FONTS + police)
    gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f['hmtx']
    echelle = taille / f['head'].unitsPerEm
    pen = SVGPathPen(gs)
    curseur = 0.0
    for i, c in enumerate(chaine):
        nom = cmap[ord(c)]
        tp = TransformPen(pen, (echelle, 0, 0, -echelle, x + curseur, y))
        gs[nom].draw(tp)
        curseur += hmtx[nom][0] * echelle + (espacement * taille if i < len(chaine) - 1 else 0)
    return pen.getCommands(), curseur


def icone(fond, tube, coude, x=0, y=0, s=1.0):
    """Pictogramme 64×64 : un T en tuyauterie (barre à brides, jambe qui se coude)."""
    g = f'<g transform="translate({x} {y}) scale({s})">'
    g += f'<rect width="64" height="64" rx="15" fill="{fond}"/>' if fond else ''
    # barre horizontale du T, brides aux deux bouts
    g += f'<path d="M15 21H49" stroke="{tube}" stroke-width="9" stroke-linecap="butt"/>'
    g += f'<rect x="9" y="13" width="6" height="16" rx="1.5" fill="{tube}"/><rect x="49" y="13" width="6" height="16" rx="1.5" fill="{tube}"/>'
    # jambe du T qui descend puis se coude vers la droite, bride au bout
    g += f'<path d="M32 25.5V38a9 9 0 0 0 9 9h4" fill="none" stroke="{coude}" stroke-width="9"/>'
    g += f'<rect x="45" y="39" width="6" height="16" rx="1.5" fill="{coude}"/>'
    return g + '</g>'


def logo(fichier, c1, c2, c3, fond_icone, tube, coude, fond=None):
    d1, l1 = texte('Tecno', 'InterDisplay-ExtraBold.otf', 46, 82, 42, -0.02)
    d2, l2 = texte('logie', 'InterDisplay-ExtraBold.otf', 46, 82 + l1 + 0.5, 42, -0.02)
    d3, l3 = texte('LOCATION DE MATÉRIEL', 'InterDisplay-SemiBold.otf', 10.5, 84, 60, 0.16)
    largeur = round(max(82 + l1 + l2, 84 + l3) + 4)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largeur} 64" width="{largeur * 2}" height="128" role="img" aria-label="Tecnologie, location de matériel">'
           f'<title>Tecnologie — location de matériel</title>'
           + (f'<rect width="{largeur}" height="64" fill="{fond}"/>' if fond else '')
           + icone(fond_icone, tube, coude)
           + f'<path d="{d1}" fill="{c1}"/><path d="{d2}" fill="{c2}"/><path d="{d3}" fill="{c3}"/></svg>')
    open(os.path.join(OUT, fichier), 'w').write(svg)
    return largeur


logo('logo-tecnologie.svg', MARINE, ACCENT, GRIS, MARINE, '#FFFFFF', ACCENT)
logo('logo-tecnologie-blanc.svg', '#FFFFFF', '#FF9A4D', '#C9D3E3', '#FFFFFF', MARINE, ACCENT)
for nom, fond, tube in [('icone-tecnologie.svg', MARINE, '#FFFFFF'), ('icone-tecnologie-blanc.svg', '#FFFFFF', MARINE)]:
    open(os.path.join(OUT, nom), 'w').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256" role="img" aria-label="Tecnologie"><title>Tecnologie</title>{icone(fond, tube, ACCENT)}</svg>')
print('ok')
