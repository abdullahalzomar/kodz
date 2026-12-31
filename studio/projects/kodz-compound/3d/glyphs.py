"""Shapes Arabic with HarfBuzz and writes joined outlines for three.js to extrude: 3d/glyphs.json {text: {w, g: [glyph: [[op, x, y, ...]]]}} in em units, centred."""
import json, os, re, sys
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
here = os.path.dirname(os.path.abspath(__file__)); path = f'{here}/../assets/fonts/Alexandria-800.ttf'
font = TTFont(path); gs = font.getGlyphSet(); em = font['head'].unitsPerEm; order = font.getGlyphOrder(); hf = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
out = {}
# digits inside Arabic are turned round first, because the whole line is laid out right to left
for text in json.load(open(f'{here}/words.json')):
    buf = hb.Buffer(); buf.add_str(re.sub(r'\d+', lambda m: m[0][::-1], text) if re.search('[\u0600-\u06ff]', text) else text); buf.guess_segment_properties(); hb.shape(hf, buf); x = 0; glyphs = []
    for i, p in zip(buf.glyph_infos, buf.glyph_positions):
        ops = []; glyphs.append(ops); pen = DecomposingRecordingPen(gs); gs[order[i.codepoint]].draw(TransformPen(pen, (1/em, 0, 0, 1/em, (x+p.x_offset)/em, p.y_offset/em))); x += p.x_advance
        for op, pts in pen.value:
            if op == 'qCurveTo':
                pts = list(pts)
                if pts[-1] is None: # a contour with no on-curve point
                    pts = pts[:-1]; s = tuple((a+b)/2 for a, b in zip(pts[-1], pts[0])); ops.append(['M', *s]); pts.append(s)
                for k in range(len(pts)-1):
                    c = pts[k]; e = pts[k+1] if k == len(pts)-2 else tuple((a+b)/2 for a, b in zip(pts[k], pts[k+1])); ops.append(['Q', *c, *e])
            elif op == 'curveTo': ops.append(['C', *[v for q in pts for v in q]])
            elif op in ('moveTo', 'lineTo'): ops.append([op[0].upper(), *pts[0]])
            else: ops.append(['Z'])
    out[text] = {'w': x/em, 'g': [[[o[0], *[round(v, 4) for v in o[1:]]] for o in ops] for ops in glyphs]}
json.dump(out, open(f'{here}/glyphs.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(out), os.path.getsize(f'{here}/glyphs.json'))
