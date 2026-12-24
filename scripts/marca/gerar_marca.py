"""Gera a marca do Ceifeiro (proposta 3, pingo do i, verde Floresta, uma cor só).

O nome é convertido em contornos a partir da Nunito ExtraBold (800), para o SVG
não depender da fonte instalada. Os pingos dos dois "i" viram grãos de trigo.
"""
import os
import subprocess
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONT = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

# Cores da marca
VERDE = "#2D6A4F"  # verde Floresta
BRANCO = "#FFFFFF"

font = TTFont(FONT)
gs = font.getGlyphSet()
cmap = font.getBestCmap()
UPM = font["head"].unitsPerEm
XH = font["OS/2"].sxHeight
TRACKING = -0.01 * UPM  # letter-spacing -0.01em, como no canvas


def kerning_pairs():
    """Pares de kerning (PairPos formatos 1 e 2) do recurso 'kern' do GPOS."""
    pairs = {}
    gpos = font["GPOS"].table
    idx = set()
    for fr in gpos.FeatureList.FeatureRecord:
        if fr.FeatureTag == "kern":
            idx.update(fr.Feature.LookupListIndex)
    for i in sorted(idx):
        lookup = gpos.LookupList.Lookup[i]
        subs = lookup.SubTable
        if lookup.LookupType == 9:
            subs = [s.ExtSubTable for s in subs]
        for st in subs:
            if getattr(st, "LookupType", 2) != 2 and lookup.LookupType not in (2, 9):
                continue
            cov = st.Coverage.glyphs
            if st.Format == 1:
                for first, ps in zip(cov, st.PairSet):
                    for rec in ps.PairValueRecord:
                        v = getattr(rec.Value1, "XAdvance", 0) or 0
                        pairs.setdefault((first, rec.SecondGlyph), v)
            elif st.Format == 2:
                c1 = st.ClassDef1.classDefs
                c2 = st.ClassDef2.classDefs
                for first in cov:
                    k1 = c1.get(first, 0)
                    row = st.Class1Record[k1]
                    for second, k2 in list(c2.items()):
                        v = getattr(row.Class2Record[k2].Value1, "XAdvance", 0) or 0
                        if v:
                            pairs.setdefault((first, second), v)
    return pairs


KERN = kerning_pairs()
TEXT = "ceıfeıro"
names = [cmap[ord(ch)] for ch in TEXT]

# Ponto do "i" de verdade: serve de referência para posicionar os grãos.
rec = RecordingPen()
gs[cmap[ord("i")]].draw(rec)
contours, cur = [], []
for op, args in rec.value:
    cur.append((op, args))
    if op in ("closePath", "endPath"):
        contours.append(cur)
        cur = []


def contour_bounds(c):
    p = RecordingPen()
    p.value = c
    b = BoundsPen(None)
    p.replay(b)
    return b.bounds


dot = max((contour_bounds(c) for c in contours), key=lambda b: b[1])  # contorno mais alto
dot_cx = (dot[0] + dot[2]) / 2
dot_bottom = dot[1]

# Grão: mesmas proporções do canvas (elipse 0,096em x 0,211em, inclinada 20°)
G_RX, G_RY, G_ROT = 0.048 * UPM, 0.1056 * UPM, 20
G_HALF_H = 0.1006 * UPM  # meia altura da elipse já inclinada
grain_cy = dot_bottom + G_HALF_H  # base do grão na altura da base do pingo original

# Monta o nome: caminhos em unidades da fonte, y para baixo (SVG)
paths = []
grains = []
x = 0.0
for i, n in enumerate(names):
    pen = SVGPathPen(gs)
    gs[n].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
    paths.append(pen.getCommands())
    if n == cmap[0x131]:
        grains.append((x + dot_cx, -grain_cy))
    adv = gs[n].width
    if i + 1 < len(names):
        adv += KERN.get((n, names[i + 1]), 0) + TRACKING
    x += adv

# Caixa do desenho
bp = BoundsPen(gs)
xx = 0.0
for i, n in enumerate(names):
    gs[n].draw(TransformPen(bp, (1, 0, 0, 1, xx, 0)))
    adv = gs[n].width
    if i + 1 < len(names):
        adv += KERN.get((n, names[i + 1]), 0) + TRACKING
    xx += adv
xmin, ymin, xmax, ymax = bp.bounds
top = max(ymax, grain_cy + G_HALF_H)
PAD = 0.06 * UPM
vb = (xmin - PAD, -top - PAD, (xmax - xmin) + 2 * PAD, (top - ymin) + 2 * PAD)


def fmt(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def wordmark_svg(text_color, grain_color, title):
    d = " ".join(paths)
    g = "".join(
        f'<ellipse cx="{fmt(cx)}" cy="{fmt(cy)}" rx="{fmt(G_RX)}" ry="{fmt(G_RY)}" '
        f'transform="rotate({G_ROT} {fmt(cx)} {fmt(cy)})" fill="{grain_color}"/>'
        for cx, cy in grains
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(fmt(v) for v in vb)}" '
        f'role="img" aria-label="{title}"><title>{title}</title>'
        f'<path d="{d}" fill="{text_color}"/>{g}</svg>\n'
    )


# Ícone: o "i" com o grão, em quadrado arredondado (mesmo desenho do canvas)
def icon_svg(bg, stem, grain, rounded=True, scale=1.0):
    rx = 22 if rounded else 0
    inner = (
        f'<rect x="42" y="44" width="16" height="38" rx="8" fill="{stem}"/>'
        f'<ellipse cx="51" cy="26" rx="8" ry="13" transform="rotate(20 51 26)" fill="{grain}"/>'
    )
    if scale != 1.0:
        off = 50 * (1 - scale)
        inner = f'<g transform="translate({fmt(off)} {fmt(off)}) scale({scale})">{inner}</g>'
    bgrect = f'<rect width="100" height="100" rx="{rx}" fill="{bg}"/>' if bg else ""
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" '
        f'aria-label="Ceifeiro"><title>Ceifeiro</title>{bgrect}{inner}</svg>\n'
    )


def write(name, content):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(content)


svg_dir = os.path.join(OUT, "svg")
png_dir = os.path.join(OUT, "png")
os.makedirs(svg_dir, exist_ok=True)
os.makedirs(png_dir, exist_ok=True)

files = {
    "svg/ceifeiro-logo.svg": wordmark_svg(VERDE, VERDE, "Ceifeiro"),
    "svg/ceifeiro-logo-negativo.svg": wordmark_svg(BRANCO, BRANCO, "Ceifeiro"),
    "svg/ceifeiro-logo-preto.svg": wordmark_svg("#111111", "#111111", "Ceifeiro"),
    "svg/ceifeiro-icone.svg": icon_svg(VERDE, BRANCO, BRANCO),
    "svg/ceifeiro-simbolo.svg": icon_svg(None, VERDE, VERDE),
    # Quadrado cheio e símbolo menor: as redes cortam a foto em círculo
    "svg/ceifeiro-perfil-redes.svg": icon_svg(VERDE, BRANCO, BRANCO, rounded=False, scale=0.78),
}
for name, content in files.items():
    write(name, content)


def render(svg, png, w, h=None):
    args = ["rsvg-convert", "-w", str(w)]
    if h:
        args += ["-h", str(h)]
    subprocess.run(args + ["-o", os.path.join(OUT, png), os.path.join(OUT, svg)], check=True)


render("svg/ceifeiro-icone.svg", "png/ceifeiro-icone-512.png", 512)
render("svg/ceifeiro-icone.svg", "png/ceifeiro-icone-192.png", 192)
render("svg/ceifeiro-icone.svg", "png/apple-touch-icon-180.png", 180)
render("svg/ceifeiro-icone.svg", "png/favicon-32.png", 32)
render("svg/ceifeiro-icone.svg", "png/favicon-16.png", 16)
render("svg/ceifeiro-icone.svg", "png/favicon-48.png", 48)
render("svg/ceifeiro-perfil-redes.svg", "png/ceifeiro-perfil-redes-1080.png", 1080)
render("svg/ceifeiro-logo.svg", "png/ceifeiro-logo-1200.png", 1200)
render("svg/ceifeiro-logo-negativo.svg", "png/ceifeiro-logo-negativo-1200.png", 1200)

subprocess.run(
    ["convert"]
    + [os.path.join(OUT, f"png/favicon-{s}.png") for s in (16, 32, 48)]
    + [os.path.join(OUT, "favicon.ico")],
    check=True,
)
print("kern pairs:", len(KERN), "grains:", grains, "viewBox:", vb)
