# python3 projects/portfolio/art/draw.py : the flat picture behind each 2D and real-face brand page, written next to this file as SVG.
import random
from math import cos, pi, sin
from pathlib import Path
OUT = Path(__file__).parent; R = random.Random(5)
svg = lambda name, defs, body: (OUT / f'{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="1080" height="1440"><defs>{defs}</defs>{body}</svg>\n')
P = lambda pts: ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
GRAIN = '<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .05  0 0 0 0 .25  0 0 0 -2.6 1.55"/><feComposite in2="SourceGraphic" operator="in" result="n"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="n"/></feMerge></filter>'
def grad(i, *stops, d='x1="0" y1="0" x2="0" y2="1"'): return f'<linearGradient id="{i}" {d}>' + ''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in (s if len(s) == 3 else (*s, 1) for s in stops)) + '</linearGradient>'
def glow(i, *stops): return f'<radialGradient id="{i}">' + ''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops) + '</radialGradient>'

# 1 shapes that become the next shape: a wheel, a watch, a camera, then the money
def sq(cx, cy, rx, ry, n, rot=0):
    f = lambda v: (abs(v) ** (2 / n)) * (1 if v >= 0 else -1); pts = [(rx * f(cos(t)), ry * f(sin(t))) for t in (2 * pi * i / 96 for i in range(96))]
    return P((cx + x * cos(rot) - y * sin(rot), cy + x * sin(rot) + y * cos(rot)) for x, y in pts)
keys = [(925, 104, 104, 2), (690, 96, 96, 2), (430, 128, 92, 5), (160, 104, 104, 2)]; y = 728; ink = '#20104A'; b = ''
for (xa, ax, ay, an), (xb, bx, by, bn) in zip(keys, keys[1:]):
    for k in range(1, 9):
        f = k / 9; m = lambda p, q: p + (q - p) * f
        b += f'<polygon points="{sq(m(xa, xb), y, m(ax, bx) * (1 - .22 * sin(pi * f)), m(ay, by) * (1 - .1 * sin(pi * f)), m(an, bn))}" fill="none" stroke="{ink}" stroke-width="3" opacity="{.25 + .5 * abs(f - .5):.2f}"/>'
b += f'<g filter="url(#g)"><circle cx="925" cy="{y}" r="104" fill="{ink}"/><circle cx="925" cy="{y}" r="78" fill="#FFF1DC"/>' + ''.join(f'<path d="M925 {y}L{925 + 76 * cos(i * pi / 5):.1f} {y + 76 * sin(i * pi / 5):.1f}" stroke="{ink}" stroke-width="5"/>' for i in range(10)) + f'<circle cx="925" cy="{y}" r="17" fill="#FF6B3D"/></g>'
b += f'<g filter="url(#g)"><rect x="642" y="{y - 150}" width="96" height="300" rx="26" fill="#FFF1DC"/><circle cx="690" cy="{y}" r="96" fill="{ink}"/><circle cx="690" cy="{y}" r="76" fill="#FFC93C"/><path d="M690 {y - 48}V{y}L724 {y + 22}" fill="none" stroke="{ink}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></g>'
b += f'<g filter="url(#g)"><rect x="372" y="{y - 116}" width="76" height="60" rx="14" fill="#FF9EC4"/><polygon points="{sq(430, y, 128, 92, 7)}" fill="#FF9EC4"/><circle cx="430" cy="{y}" r="66" fill="{ink}"/><circle cx="430" cy="{y}" r="42" fill="#7B5CFF"/><circle cx="412" cy="{y - 18}" r="13" fill="#FFF1DC"/><circle cx="522" cy="{y - 58}" r="11" fill="#FFF1DC"/></g>'
b += f'<g filter="url(#g)"><circle cx="160" cy="{y}" r="104" fill="#FFC93C"/><circle cx="160" cy="{y}" r="80" fill="none" stroke="{ink}" stroke-width="7" stroke-dasharray="2 13" stroke-linecap="round"/><path d="M118 {y + 4}l30 32 56-66" fill="none" stroke="{ink}" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/></g>'
svg('yaseer', GRAIN, b)

# 2 a line-up with one place still empty, inside frames that keep walking out
b = ''.join(f'<rect x="{540 - w}" y="{330 - w * .52}" width="{2 * w}" height="{w * 1.04}" rx="{w * .16}" fill="none" stroke="#00E067" stroke-width="{5 + w * .02:.1f}" opacity="{max(.05, .4 - w / 1900):.2f}"/>' for w in range(260, 780, 62))
def pitch(u, v): s = .62 + .38 * v; return 540 + (u - .5) * 1120 * s, 622 + 236 * v ** 1.25
line = lambda pts: f'<polyline points="{P(pitch(*p) for p in pts)}" fill="none" stroke="#F4FFF8" stroke-width="4" opacity=".6"/>'
b += f'<polygon points="{P(pitch(*p) for p in ((0, 0), (1, 0), (1, 1), (0, 1)))}" fill="#0C3B22"/>' + ''.join(f'<polygon points="{P(pitch(*p) for p in ((k / 10, 0), (k / 10 + .1, 0), (k / 10 + .1, 1), (k / 10, 1)))}" fill="#0F4A2B"/>' for k in range(0, 10, 2))
b += line([(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)]) + line([(.5, 0), (.5, 1)]) + line([(.5 + .1 * cos(t), .5 + .24 * sin(t)) for t in (i * pi / 24 for i in range(49))]) + line([(1, .2), (.85, .2), (.85, .8), (1, .8)]) + line([(0, .2), (.15, .2), (.15, .8), (0, .8)])
for u, v in ((.95, .5), (.8, .12), (.78, .38), (.78, .64), (.8, .9), (.62, .24), (.6, .5), (.62, .78), (.4, .2), (.4, .82)):
    x, y = pitch(u, v); r = 19 + 9 * v; b += f'<ellipse cx="{x:.0f}" cy="{y + r * .9:.0f}" rx="{r:.0f}" ry="{r * .34:.0f}" fill="#03140A" opacity=".6"/><circle cx="{x:.0f}" cy="{y - 6:.0f}" r="{r:.0f}" fill="#00E067"/><path d="M{x - r * .45:.0f} {y - r * .5 - 6:.0f}l{r * .45:.0f} {r * .36:.0f} {r * .45:.0f} {-r * .36:.0f}" fill="none" stroke="#0B0F0D" stroke-width="5"/>'
x, y = pitch(.3, .5); b += f'<circle cx="{x:.0f}" cy="{y - 6:.0f}" r="120" fill="url(#h)"/><circle cx="{x:.0f}" cy="{y - 6:.0f}" r="36" fill="#0B0F0D" stroke="#fff" stroke-width="6" stroke-dasharray="13 9"/><path d="M{x - 14:.0f} {y - 6:.0f}h28M{x:.0f} {y - 20:.0f}v28" stroke="#fff" stroke-width="7" stroke-linecap="round"/>'
svg('naqisna', glow('h', (0, '#fff', .75), (.4, '#9FFFC9', .3), (1, '#00E067', 0)), b)

# 3 a lit vector world: the sun, its eight minutes, and one roof
b = '<rect width="1080" height="1440" fill="url(#sky)"/>' + ''.join(f'<circle cx="{R.uniform(0, 1080):.0f}" cy="{R.uniform(0, 520):.0f}" r="{R.choice((1.5, 2, 3))}" fill="#fff" opacity="{R.uniform(.3, .9):.2f}"/>' for _ in range(70))
b += '<circle cx="205" cy="290" r="470" fill="url(#halo)"/>' + ''.join(f'<circle cx="205" cy="290" r="{r}" fill="#FFB02E" opacity="{o}"/>' for r, o in ((236, .1), (196, .16), (164, .28))) + '<circle cx="205" cy="290" r="132" fill="url(#sun)"/><path d="M134 238q34-36 78-38" stroke="#fff" stroke-width="12" stroke-linecap="round" fill="none" opacity=".75"/>'
b += '<polygon points="262,398 306,372 818,664 660,720" fill="url(#ray)"/>'
b += '<path d="M0 700q170-120 380-52t400-34 300 20V1440H0z" fill="#5A2A9B"/><path d="M0 782q220-90 470-28t610-40V1440H0z" fill="#3D1A7C"/>'
def house(x, y, w, h, wall, roof, lit): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{wall}"/><rect x="{x - 9}" y="{y - 15}" width="{w + 18}" height="24" rx="12" fill="{roof}"/>' + ''.join(f'<rect x="{x + 22 + i * (w - 44 - 34) / 2:.0f}" y="{y + 38 + j * 56}" width="34" height="36" rx="8" fill="{"#FFD25E" if lit else "#2A1260"}"/>' for i in range(3) for j in range(int((h - 40) // 56)))
b += house(60, 716, 150, 190, '#7A45C4', '#9A63E6', 0) + house(262, 748, 170, 160, '#6B38B4', '#8B55D8', 0) + house(486, 726, 130, 180, '#7A45C4', '#9A63E6', 0)
b += '<circle cx="815" cy="760" r="250" fill="url(#warm)"/>' + house(690, 690, 250, 220, '#FF8FB4', '#FFC1D6', 1)
b += ''.join(f'<g transform="translate({710 + k * 74} 672) skewX(-24)"><rect y="-62" width="64" height="58" rx="5" fill="#1B2E8C" stroke="#8FC7FF" stroke-width="4"/><path d="M32-62v58M0-33h64" stroke="#8FC7FF" stroke-width="3"/></g>' for k in range(3))
b += '<path d="M0 872q300-44 560-10t520-22V1440H0z" fill="#1A0B47"/>'
svg('duha', grad('sky', (0, '#160A40'), (.3, '#3B1A86'), (.5, '#A03C9C'), (.62, '#FF8A5C')) + glow('halo', (0, '#FFC130', .8), (.4, '#FF8F3C', .32), (1, '#FF8F3C', 0)) + grad('sun', (0, '#FFF3B8'), (1, '#FF9E1F')) + grad('ray', (0, '#FFE9A0', .75), (1, '#FFE9A0', .12), d='x1="0" y1="0" x2="1" y2="1"') + glow('warm', (0, '#FFB45E', .7), (1, '#FFB45E', 0)), b)

# 4 the pile, folding into one line (the line itself is live text in options.css)
b = '<circle cx="180" cy="420" r="420" fill="url(#c1)"/><circle cx="960" cy="760" r="430" fill="url(#c2)"/>'
for k, (x, rot, s) in enumerate(((34, -14, .8), (150, 9, .84), (88, -3, .92))):
    b += f'<g transform="translate({x} {168 + k * 40}) rotate({rot} 110 150) scale({s})" filter="url(#sh)"><path d="M0 14a14 14 0 0 1 14-14h212a14 14 0 0 1 14 14v300l-20-16-20 16-20-16-20 16-20-16-20 16-20-16-20 16-20-16-20 16-20-16-20 16z" fill="#fff"/><rect x="118" y="30" width="96" height="16" rx="8" fill="#1F5BFF"/>' + ''.join(f'<rect x="{214 - w}" y="{74 + i * 30}" width="{w}" height="11" rx="5.500" fill="#C9D3E6"/><rect x="26" y="{74 + i * 30}" width="38" height="11" rx="5.500" fill="#E1E7F2"/>' for i, w in enumerate((104, 78, 118, 66, 96))) + '<rect x="26" y="240" width="188" height="2" fill="#D5DDEC"/><rect x="26" y="256" width="66" height="18" rx="9" fill="#0C1220"/></g>'
b += '<path d="M196 566V650" stroke="#1F5BFF" stroke-width="5" stroke-dasharray="1 14" stroke-linecap="round" fill="none"/>'
svg('satr', glow('c1', (0, '#BFD2FF', .95), (1, '#BFD2FF', 0)) + glow('c2', (0, '#D7C8FF', .8), (1, '#D7C8FF', 0)) + '<filter id="sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#33508F" flood-opacity=".24"/></filter>', b)

# 9 dusk, one road, a bus on it and one lit window at the end
b = '<rect width="1080" height="1440" fill="url(#sky)"/><circle cx="300" cy="735" r="330" fill="url(#h)"/><circle cx="300" cy="735" r="84" fill="#FFD9A8"/>' + ''.join(f'<circle cx="{R.uniform(0, 1080):.0f}" cy="{R.uniform(0, 380):.0f}" r="{R.choice((1.2, 1.8, 2.4))}" fill="#fff" opacity="{R.uniform(.25, .8):.2f}"/>' for _ in range(60))
b += '<path d="M0 712q190-70 330-20t310-34 440 40V1000H0z" fill="#7A3F5E" opacity=".75"/><path d="M0 764q260-60 500-14t580-34V1000H0z" fill="#3E2850"/><path d="M0 806q520-34 1080-6V1440H0z" fill="#151930"/><path d="M0 846q520-34 1080-6" fill="none" stroke="#FFB27A" stroke-width="4" stroke-dasharray="46 34" opacity=".8"/>'
b += '<polygon points="640,800 640,776 120,826 120,870" fill="url(#beam)"/><g transform="translate(640 694)"><path d="M16 0h322a22 22 0 0 1 22 22v92a10 10 0 0 1-10 10H10A10 10 0 0 1 0 114V52Q2 0 16 0z" fill="#FFF0E0"/><path d="M0 88h360v26a10 10 0 0 1-10 10H10a10 10 0 0 1-10-10z" fill="#FF7A4A"/><path d="M12 20h30v54H6q0-38 6-54z" fill="#22284A"/>' + ''.join(f'<rect x="{54 + i * 58}" y="20" width="48" height="50" rx="8" fill="{"#FFC98A" if i in (0, 3) else "#2B325C"}"/>' for i in range(5)) + '<circle cx="78" cy="48" r="11" fill="#1D2340"/><path d="M60 70q2-14 18-14t18 14z" fill="#1D2340"/><circle cx="252" cy="50" r="10" fill="#1D2340"/><path d="M236 70q2-13 16-13t16 13z" fill="#1D2340"/><circle cx="74" cy="124" r="25" fill="#0D1020"/><circle cx="74" cy="124" r="10" fill="#8890B5"/><circle cx="288" cy="124" r="25" fill="#0D1020"/><circle cx="288" cy="124" r="10" fill="#8890B5"/><rect x="0" y="92" width="14" height="14" rx="5" fill="#FFF6C8"/></g>'
b += '<g transform="translate(70 716)"><rect width="104" height="100" rx="5" fill="#0F1328"/><rect x="-6" y="-12" width="116" height="18" rx="6" fill="#0F1328"/><rect x="58" y="44" width="28" height="56" rx="4" fill="#FFD48F"/><circle cx="72" cy="62" r="6" fill="#0F1328"/><path d="M62 100V78q0-9 10-9t10 9v22z" fill="#0F1328"/><rect x="18" y="26" width="24" height="24" rx="4" fill="#FFB45E"/></g>'
svg('masafa', grad('sky', (0, '#12173A'), (.24, '#2C2C5E'), (.42, '#8A4468'), (.53, '#FF9A62')) + glow('h', (0, '#FFE1B0', .95), (.35, '#FFB27A', .5), (1, '#FFB27A', 0)) + grad('beam', (0, '#FFF6C8', 0), (1, '#FFF6C8', .7), d='x1="0" y1="0" x2="1" y2="0"'), b)

# 10 the room is flooding and nobody says a word
b = '<path d="M0 322q135-34 270 0t270 0 270 0 270 0V858H0z" fill="#1450E0"/><path d="M0 384q135-26 270 0t270 0 270 0 270 0V858H0z" fill="#0F43C4" opacity=".55"/>' + ''.join(f'<circle cx="{R.uniform(330, 1040):.0f}" cy="{R.uniform(600, 840):.0f}" r="{R.uniform(4, 13):.0f}" fill="none" stroke="#9DBBFF" stroke-width="3" opacity=".7"/>' for _ in range(15))
b += '<g transform="translate(206 420) rotate(-13)"><path d="M-30-262h60v44q0 24 26 48 26 26 26 64v292q0 28-28 28H-54q-28 0-28-28v-292q0-38 26-64 26-24 26-48z" fill="#D8E6FF" stroke="#10182B" stroke-width="7"/><path d="M-79 20h158v164q0 26-26 26H-53q-26 0-26-26z" fill="#6E9BFF" opacity=".55"/><rect x="-38" y="-302" width="76" height="48" rx="9" fill="#1450E0" stroke="#10182B" stroke-width="7"/><path d="M-18-298v40M0-298v40M18-298v40" stroke="#10182B" stroke-width="5"/><rect x="-82" y="-74" width="164" height="118" fill="#fff" stroke="#10182B" stroke-width="7"/><rect x="-42" y="-24" width="84" height="16" rx="8" fill="#10182B"/><path d="M-60 86v84M-60 60v6" stroke="#fff" stroke-width="11" stroke-linecap="round"/></g>'
b += '<path d="M0 352q135-34 270 0t270 0 270 0 270 0V858H0z" fill="#1450E0" opacity=".42"/>'
svg('aadi', '', b)

# 11 the cloth, folded like a building until one crease is left
cell = '<path d="M20-4L44 20 20 44-4 20z" fill="none" stroke="#B4101E" stroke-width="8.500"/><path d="M20 11l9 9-9 9-9-9zM0-9l9 9-9 9-9-9zM40-9l9 9-9 9-9-9zM0 31l9 9-9 9-9-9zM40 31l9 9-9 9-9-9z" fill="#B4101E"/>'
defs, b = '', ''
n, x0, w = 9, -30, 128
for k in range(n):
    up = k % 2; x = x0 + k * w; dy = 62; t, tn = (648, 648 + dy) if not up else (648 + dy, 648); H = 158; sl = (tn - t) / w
    defs += f'<pattern id="p{k}" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="matrix(.8 {.8 * sl:.4f} 0 .8 {x} {t})"><rect width="40" height="40" fill="#FFF8F3"/>{cell}</pattern>'
    q = lambda a, z: P(((x, t + a), (x + w, tn + a), (x + w, tn + z), (x, t + z)))
    b += ''.join(f'<path d="M{x + 5 + i * 11.6:.1f} {t + H + 4 + sl * (5 + i * 11.6):.1f}v24" stroke="#FFF8F3" stroke-width="6" stroke-linecap="round"/>' for i in range(11)) + f'<polygon points="{q(0, H)}" fill="url(#p{k})"/><polygon points="{q(H - 40, H - 28)}" fill="#B4101E"/><polygon points="{q(H - 28, H - 20)}" fill="#FFF8F3"/><polygon points="{q(H - 20, H - 2)}" fill="#B4101E"/><polygon points="{q(H - 2, H + 5)}" fill="#FFF8F3"/><polygon points="{q(0, H + 34)}" fill="url(#{"lo" if up else "hi"})"/>'
svg('mirzam', defs + grad('hi', (0, '#fff', .22), (.6, '#fff', 0), (1, '#3B0309', .28), d='x1="0" y1="0" x2="1" y2="0"') + grad('lo', (0, '#2A0206', .72), (1, '#2A0206', .3), d='x1="0" y1="0" x2="1" y2="0"'), b)

# 12 one crunch, drawn as the noise it makes
def burst(r, spikes, deep, seed):
    q = random.Random(seed); return P((300 + 1.25 * rr * cos(a), 690 + .86 * rr * sin(a)) for i in range(spikes * 2) for a in (pi * i / spikes + q.uniform(-.03, .03),) for rr in (r * (1 + q.uniform(-.05, .12)) if i % 2 else r * deep,))
b = '<g clip-path="url(#c)">' + ''.join(f'<polygon points="{burst(r, 26, .8, r)}" fill="{c}"/>' for r, c in ((860, '#FFC52E'), (700, '#FFB400'), (560, '#FF7A12'), (440, '#FFB400'), (335, '#D31212'), (235, '#FFE9B0'))) + '</g>'
ridge = lambda cx, cy, s, rot: f'<g transform="translate({cx} {cy}) rotate({rot}) scale({s})"><path d="M-118 10q-14-74 48-98t124 6 66 84-62 84-116 8-60-84z" fill="#2A0A05" transform="translate(9 13)"/><path d="M-118 10q-14-74 48-98t124 6 66 84-62 84-116 8-60-84z" fill="#FFC64A"/>' + ''.join(f'<path d="M{-100 + 13 * abs(k)} {k * 25 + 4}q28-15 56 0t56 0 56 0 {40 - 12 * abs(k)}-4" fill="none" stroke="#D9860B" stroke-width="7" stroke-linecap="round"/>' for k in range(-2, 3)) + '</g>'
b += f'<g clip-path="url(#l)">{ridge(292, 694, 1.02, -14)}</g><g clip-path="url(#r)" transform="translate(34 -18) rotate(9 300 690)">{ridge(292, 694, 1.02, -14)}</g>'
for _ in range(26):
    a, r = R.uniform(0, 2 * pi), R.uniform(210, 430); x, y, s = 300 + 1.5 * r * cos(a), 690 + .52 * r * sin(a), R.uniform(9, 26); q = R.uniform(0, 6)
    b += f'<polygon points="{P((x + s * R.uniform(.6, 1.2) * cos(q + j * 1.57), y + s * R.uniform(.6, 1.2) * sin(q + j * 1.57)) for j in range(4))}" fill="{R.choice(("#2A0A05", "#FFC64A", "#D31212"))}"/>'
svg('qarqash', '<clipPath id="c"><rect y="0" width="1080" height="872"/></clipPath><clipPath id="l"><path d="M100 500H296l-22 60 34 44-30 52 36 46-28 50 24 50-14 90H100z"/></clipPath><clipPath id="r"><path d="M560 500H296l-22 60 34 44-30 52 36 46-28 50 24 50-14 90H560z"/></clipPath>', b)
