# python3 engine/words.py out.json key=font-file:word ... -> outlines per closed shape, so a dot can move on its own. em=1, y down, baseline at 0
import json, sys, os
sys.argv, args = [sys.argv[0]], sys.argv[1:]
sys.path.insert(0, os.path.dirname(__file__))
import io, uharfbuzz as hb, pathops
from fontTools.ttLib import TTFont
from fontTools.pens.transformPen import TransformPen
def word(path, s):
    tt = TTFont(path); tt.flavor = None; b = io.BytesIO(); tt.save(b); hf = hb.Font(hb.Face(b.getvalue()))
    U = tt['head'].unitsPerEm; gs = tt.getGlyphSet(); o = tt.getGlyphOrder(); q = hb.Buffer(); q.add_str(s); q.guess_segment_properties(); hb.shape(hf, q, {})
    P = pathops.Path(); x = 0
    for i, g in zip(q.glyph_infos, q.glyph_positions):
        assert i.codepoint, ('missing glyph', s)
        gs[o[i.codepoint]].draw(TransformPen(P.getPen(glyphSet=gs), (1, 0, 0, 1, x + g.x_offset, g.y_offset))); x += g.x_advance
    P.simplify(fix_winding=True, keep_starting_points=False); f = lambda p: f'{p[0] / U:.4f} {-p[1] / U:.4f}'; out = []
    for C in P.contours:
        d = ''; pts = []
        for v, a in C.segments:
            pts += [p for p in a if p]
            if v == 'moveTo': d += 'M' + f(a[0]); cur = a[0]
            elif v == 'lineTo': d += 'L' + f(a[0])
            elif v == 'curveTo': d += 'C' + ' '.join(map(f, a))
            elif v == 'qCurveTo':
                if a[-1] is None: a = a[:-1]; m = tuple((a[-1][k] + a[0][k]) / 2 for k in (0, 1)); d += 'M' + f(m); a = (*a, m)
                for j, c in enumerate(a[:-1]): e = a[-1] if j == len(a) - 2 else tuple((c[k] + a[j + 1][k]) / 2 for k in (0, 1)); d += f'Q{f(c)} {f(e)}'
            else: d += 'Z'
        X = [p[0] / U for p in pts]; Y = [-p[1] / U for p in pts]
        out.append(dict(d=d, box=[round(v, 4) for v in (min(X), min(Y), max(X), max(Y))], hole=C.clockwise is False))
    B = [c['box'] for c in out]
    return dict(shapes=out, box=[min(b[0] for b in B), min(b[1] for b in B), max(b[2] for b in B), max(b[3] for b in B)])
W = {}
for a in args[1:]:
    k, r = a.split('=', 1); fp, s = r.rsplit(':', 1); W[k] = word(fp, s); print(k, [round(v, 2) for v in W[k]['box']], [(i, c['box'], c['hole']) for i, c in enumerate(W[k]['shapes'])])
json.dump(W, open(args[0], 'w'))
