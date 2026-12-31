# .venv/bin/python projects/portfolio/art/render.py <daqqa|gaddaha|samel|zebag> <out.png> [samples] [scale%]
# One picture per 3D brand page, on a clear background so the page colour shows through.
import sys
from math import atan2, cos, pi, radians, sin
import bpy
from mathutils import Matrix, Vector

name, out = sys.argv[1], sys.argv[2]
samples, pct = int((sys.argv[3:] or [64])[0]), int((sys.argv[4:] or [100])[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
put = S.collection.objects.link
lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)

def mat(color, metal=0., rough=.4, trans=0., coat=0., emit=0.):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for k, v in {'Base Color': lin(color), 'Metallic': metal, 'Roughness': rough, 'Transmission Weight': trans, 'Coat Weight': coat, 'Emission Color': lin(color), 'Emission Strength': emit}.items(): b.inputs[k].default_value = v
    return m

def mesh(verts, faces, m, smooth=False, bevel=0.):
    d = bpy.data.meshes.new('d'); d.from_pydata(verts, [], faces); d.update(); d.materials.append(m)
    o = bpy.data.objects.new('o', d); put(o)
    if smooth:
        for p in d.polygons: p.use_smooth = True
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width, b.segments, b.limit_method, b.angle_limit = bevel, 3, 'ANGLE', radians(40)
    return o

def box(sx, sy, sz, m, bevel=0.):  # stands on its own base
    x, y = sx / 2, sy / 2
    return mesh([(a, b, c) for c in (0, sz) for a, b in ((-x, -y), (x, -y), (x, y), (-x, y))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, bevel=bevel)

def plate(outer, inner, h, m, bevel=.01):  # a ring between two outlines of equal length
    n = len(outer); v = [(x, y, z) for z in (0, h) for ring in (outer, inner) for x, y in ring]; f = []
    for i in range(n):
        j = (i + 1) % n; a, b, c, d = i, n + i, 2 * n + i, 3 * n + i; A, B, C, D = j, n + j, 2 * n + j, 3 * n + j
        f += [(a, A, C, c), (b, d, D, B), (c, C, D, d), (a, b, B, A)]
    return mesh(v, f, m, bevel=bevel)

circle = lambda r, n: [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n)) for i in range(n)]
def gear(r, teeth, depth):
    k = [0, 0, 1, 1]; n = teeth * 4
    return [((r + depth * k[i % 4]) * cos(2 * pi * (i + .18 * (1 if i % 4 in (0, 2) else -1)) / n), (r + depth * k[i % 4]) * sin(2 * pi * (i + .18 * (1 if i % 4 in (0, 2) else -1)) / n)) for i in range(n)]

def light(loc, size, power, color='#FFFFFF', to=(0, 0, 0)):
    d = bpy.data.lights.new('l', 'AREA'); d.size, d.energy, d.color = size, power, lin(color)[:3]
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); put(o)

def world(color, power):
    w = bpy.data.worlds.new('w'); w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value, b.inputs[1].default_value = lin(color), power; S.world = w

def sky(stops, power=1.):  # what metal sees: colours stacked from the floor (-1) to the ceiling (1)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; t = w.node_tree; N, L = t.nodes, t.links
    c, sep, mr, rp = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeMapRange'), N.new('ShaderNodeValToRGB')
    mr.inputs['From Min'].default_value = -1; e = rp.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (at, col) in zip(e, stops): q.position, q.color = (at + 1) / 2, lin(col)
    L.new(c.outputs['Generated'], sep.inputs[0]); L.new(sep.outputs[2], mr.inputs[0]); L.new(mr.outputs[0], rp.inputs[0]); L.new(rp.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = power; S.world = w

def camera(loc, to, lens, size, shift=(0, 0)):
    d = bpy.data.cameras.new('c'); d.lens, d.shift_x, d.shift_y = lens, *shift
    o = bpy.data.objects.new('c', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); put(o); S.camera = o
    S.render.resolution_x, S.render.resolution_y = size

def catcher(size=60):
    o = mesh([(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)], mat('#FFFFFF')); o.is_shadow_catcher = True

def daqqa():
    """A watch opened along its own axis: every part waits in the air."""
    gold, steel, dark, brass = mat('#C9F46A', 1, .22), mat('#DDE6E2', 1, .16), mat('#0D3A30', .6, .35, coat=1), mat('#E0A93B', 1, .24)
    ruby, glass, white = mat('#E3123F', 0, .05, .6), mat('#FFFFFF', 0, .02, 1), mat('#F4FFE0', 0, .3)
    axis = bpy.data.objects.new('axis', None); put(axis); parts = []
    def at(o, z, x=0, y=0, turn=0): o.location = (x, y, z); o.rotation_euler.z = turn; o.parent = axis; parts.append(o); return o
    at(plate(circle(2.02, 128), circle(.02, 128), .13, steel, .03), -5.1)
    at(plate(gear(1.95, 90, .06), circle(1.74, 360), .2, gold, .02), -4.15)
    at(plate(circle(1.66, 128), circle(.12, 128), .1, dark, .02), -3.2)
    for x, y, r, t, m, z in ((.0, .0, .62, 40, brass, -2.45), (.92, .28, .42, 28, steel, -2.3), (-.8, .5, .5, 34, brass, -2.2), (.1, -.98, .46, 30, steel, -2.35), (-.72, -.55, .3, 20, brass, -2.1)):
        at(plate(gear(r, t, .07), circle(r * .62, t * 4), .09, m, .006), z, x, y, r)
        for k in range(4): s = at(box(r * 1.3, .055, .07, m, .008), z + .01, x, y, k * pi / 4)
        at(plate(circle(.09, 24), circle(.01, 24), .2, ruby, .01), z - .03, x, y)
    at(plate(circle(1.5, 128), circle(1.36, 128), .1, gold, .02), -1.1)  # balance wheel
    for k in range(3): at(box(2.8, .1, .07, gold, .01), -1.09, turn=k * pi / 3)
    pts = [((.12 + .052 * a) * cos(a), (.12 + .052 * a) * sin(a), 0) for a in (i * .16 for i in range(120))]
    c = bpy.data.curves.new('spring', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .018; s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    c.materials.append(steel); o = bpy.data.objects.new('spring', c); put(o); at(o, -.55)
    at(plate(circle(1.72, 128), circle(.07, 128), .06, dark, .01), .35)   # dial
    for k in range(12):
        a = k * pi / 6; big = k % 3 == 0; o = at(box(.42 if big else .26, .11 if big else .06, .06, gold, .012), .42, 1.4 * cos(a), 1.4 * sin(a), a)
    for ln, w, a, z in ((.95, .13, 2.2, 1.0), (1.35, .09, .62, 1.18), (1.5, .03, -1.1, 1.36)):
        at(box(ln, w, .045, white if w > .05 else ruby, .01), z, ln / 2 * cos(a), ln / 2 * sin(a), a)
    at(plate(circle(.13, 32), circle(.02, 32), .12, gold, .02), 1.5)
    at(plate(gear(2.0, 120, .05), circle(1.7, 480), .24, gold, .02), 2.35)  # bezel
    at(plate(circle(1.7, 128), circle(.005, 128), .07, glass, .02), 3.4)
    axis.rotation_euler = (radians(84), 0, radians(-58)); axis.scale = (1, 1, 1.95)
    sky([(-1, '#03110D'), (-.35, '#0F4A3B'), (-.05, '#DFFFEF'), (.02, '#04140F'), (.3, '#1C6B55'), (.55, '#F4FFFA'), (.7, '#4FA287'), (1, '#EFFFF8')], 1.15)
    light((-5, -9, 7), 5, 1500); light((8, -8, 3), 3, 900, '#D9FF8A'); light((-9, -4, -3), 4, 700)
    camera((0, -46, 3), (1.1, 0, .05), 104, (1080, 400))

def samel():
    """Everything falls in a line, and one piece does not."""
    hero, n, h, d, w = mat('#FFD91F', 0, .2, coat=1), 19, 1.6, .3, 1.
    way = lambda t: Vector((6.3 - 10.6 * t, 1.9 * cos(pi * 1.25 * t) - 1.1 * t, 0)); mix = lambda a, b, t: '#' + ''.join(f'{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}' for i in (1, 3, 5))
    for i in range(n):
        t = i / (n - 1); p, a = way(t), way(t + .004) - way(t - .004); a = atan2(a.y, a.x); last = i == n - 1; left = n - 2 - i
        lean = 0 if last else radians((9, 17, 26, 35, 43, 50, 55)[left] if left < 7 else 58)
        o = box(d * (1.3 if last else 1), w * (1.4 if last else 1), h * (1.5 if last else 1), hero if last else mat(mix('#07583F', '#F3FFF9', min(1, t * 1.25)), 0, .3, coat=.5), .06)
        o.matrix_world = Matrix.Translation(p) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((d / 2, 0, 0)) @ Matrix.Rotation(lean, 4, 'Y') @ Matrix.Translation((-d / 2, 0, 0))
    catcher(); world('#A9EBD0', .3)
    light((-7, -5, 9), 2.2, 900, to=(0, 0, 0)); light((9, -3, 5), 4, 260, '#FFF3B0', to=(0, 0, 0))
    camera((-1.6, -15.5, 6.2), (.75, .1, .72), 45, (1080, 430))

def gaddaha():
    """A tower laced up like a shoe, with a city at its feet."""
    glass, side, lace, tip, ring = mat('#1F62AE', .35, .12, coat=1), mat('#EAF6FF', 0, .4), mat('#F03A0C', 0, .7), mat('#FFFFFF', 0, .25), mat('#FFFFFF', .9, .2)
    W, H, D = 3.3, 10.4, 2.6; f = -D / 2
    box(W, D, H, glass, .03)
    for i in range(27): b = box(W + .08, D + .08, .06, side); b.location.z = .1 + i * .39
    for i in range(8):
        for y in (f - .03, -f + .03): b = box(.05, .05, H, side); b.location = (-W / 2 + i * W / 7, y, 0)
        for x in (-W / 2 - .03, W / 2 + .03): b = box(.05, .05, H, side); b.location = (x, f + i * D / 7, 0)
    import random; R = random.Random(8); tones = [mat(c, 0, .5) for c in ('#F4FAFF', '#D5E9F7', '#FFFFFF', '#BFD9EC')]
    for x in range(-6, 19):
        for y in range(-3, 9):
            if abs(x) < 3 and abs(y) < 3: continue
            hh = R.choice((.5, .7, .9, 1.2, 1.5, 2.1)) * (1 + max(0, y) * .1); b = box(.86, .86, hh, R.choice(tones), .015); b.location = (x * 1.25 + R.uniform(-.1, .1), y * 1.3, 0); b.rotation_euler.z = R.uniform(-.05, .05)
    def ribbon(pts, wide=.2, thick=.075):
        c = bpy.data.curves.new('lace', 'CURVE'); c.dimensions = '3D'; c.twist_mode = 'Z_UP'; c.resolution_u = 18; c.materials.append(lace)
        prof = bpy.data.curves.new('prof', 'CURVE'); prof.dimensions = '2D'; q = prof.splines.new('POLY'); k = 20; q.points.add(k - 1); q.use_cyclic_u = True
        for i in range(k): q.points[i].co = (wide * cos(2 * pi * i / k), thick * sin(2 * pi * i / k), 0, 1)
        po = bpy.data.objects.new('prof', prof); put(po); po.hide_render = True; c.bevel_mode = 'OBJECT'; c.bevel_object = po; c.use_fill_caps = True
        s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
        for a, p in zip(s.points, pts): a.co = (*p, 1)
        put(bpy.data.objects.new('lace', c))
    ex, zs = 1.18, [1.9 + i * 1.08 for i in range(6)]
    for z in zs:
        for x in (ex, -ex): o = plate(circle(.27, 40), circle(.15, 40), .1, ring, .03); o.rotation_euler.x = pi / 2; o.location = (x, f - .04, z)
    for i, (z, zz) in enumerate(zip(zs, zs[1:])):
        for s, lift in ((1, .16), (-1, .3)): ribbon([(s * ex, f + .1, z), (s * ex, f - .12, z + .02), (s * ex * .5, f - lift, z + (zz - z) * .25), (0, f - lift, (z + zz) / 2), (-s * ex * .5, f - lift, z + (zz - z) * .75), (-s * ex, f - .12, zz - .02), (-s * ex, f + .1, zz)])
    ribbon([(ex, f + .1, zs[0]), (ex, f - .14, zs[0]), (0, f - .16, zs[0]), (-ex, f - .14, zs[0]), (-ex, f + .1, zs[0])])
    k = zs[-1] + .62; y = f - .3
    for s in (1, -1):
        ribbon([(s * ex, f + .1, zs[-1]), (s * ex, f - .14, zs[-1] + .02), (s * .5, y, k - .15), (0, y - .05, k)])
        ribbon([(0, y, k), (s * .7, y - .5, k + .7), (s * 1.8, y - .8, k + 1.3), (s * 2.75, y - .7, k + .45), (s * 2.1, y - .55, k - .7), (s * .8, y - .35, k - .25), (0, y, k)])
        ends = [(0, y - .1, k), (s * .7, y - .55, k - .35), (s * 1.6, y - .75, k - 1.3), (s * 2.05, y - .7, k - 2.5), (s * 1.95, y - .75, k - 3.5)]; ribbon(ends)
        t = box(.36, .2, .85, tip, .07); t.location = (ends[-1][0] - s * .04, ends[-1][1], ends[-1][2] - .75); t.rotation_euler.y = s * .1
    o = box(.62, .5, .66, lace, .2); o.location = (0, y - .28, k - .33)
    world('#B8E0FF', .62); light((-9, -12, 16), 3, 4600, '#FFF1DC', to=(0, 0, 4)); light((12, -6, 6), 6, 700, '#A9D6FF', to=(0, 0, 4))
    camera((5.2, -25, 2.6), (.4, 0, 5), 41, (1080, 900), (.33, 0))

def zebag():
    """A mirror visor that is still half quicksilver: one end is breaking into drops."""
    chrome = mat('#ECEEFF', 1, .025); nu, nv, v, f = 120, 22, [], []
    for i in range(nu + 1):
        u = -1 + 2 * i / nu; ang = u * 1.02; e = abs(u) ** 5
        top = .98 - .16 * u * u - .42 * e; bot = -1.12 + .95 * 2.718 ** (-(u / .15) ** 2) + .3 * u * u + .95 * e
        for j in range(nv + 1): k = j / nv; v.append((4.6 * sin(ang) / sin(1.02), 3.4 * (1 - cos(ang)) + .16 * (2 * k - 1) ** 2, bot + (top - bot) * k))
    for i in range(nu):
        for j in range(nv): a = i * (nv + 1) + j; f.append((a, a + nv + 1, a + nv + 2, a + 1))
    o = mesh(v, f, chrome, smooth=True); m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness, m.offset = .2, 1; m = o.modifiers.new('b', 'BEVEL'); m.width, m.segments, m.limit_method = .07, 4, 'ANGLE'
    for s in (1, -1):
        c = bpy.data.curves.new('arm', 'CURVE'); c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', .13, 8; c.use_fill_caps = True; c.materials.append(chrome); q = c.splines.new('NURBS'); pts = [(4.45, 1.5, .42), (4.75, 1.9, .44), (4.85, 3, .42), (4.8, 5, .4), (4.7, 6.4, .1)]; q.points.add(4); q.use_endpoint_u = True
        for a, p in zip(q.points, pts): a.co = (p[0] * s, p[1], p[2], 1)
        put(bpy.data.objects.new('arm', c))
    mb = bpy.data.metaballs.new('hg'); mb.render_resolution, mb.threshold = .04, .5; mb.materials.append(chrome); put(bpy.data.objects.new('hg', mb))
    for x, y, z, r in ((-4.75, 1.2, .1, .62), (-5.2, 1, .28, .46), (-5.62, .9, .42, .4), (-6.25, .7, .62, .5), (-6.95, .6, .5, .34), (-7.5, .4, .95, .42), (-5.5, .8, -.45, .3), (-6.4, .6, -.35, .26), (-8.2, .4, .55, .26), (-7.1, .4, -.15, .2)):
        e = mb.elements.new(); e.co = (x, y, z); e.radius = r * 1.5
    sky([(-1, '#0A0730'), (-.5, '#3A2BD6'), (-.2, '#A9B2FF'), (-.03, '#FFFFFF'), (0, '#07051F'), (.1, '#1A1460'), (.24, '#8FA0FF'), (.42, '#FFFFFF'), (.6, '#FFFFFF'), (.64, '#2A1FA8'), (.84, '#FFB999'), (1, '#FFFFFF')], 1.05)
    import random; R = random.Random(4)  # a skyline behind the camera, there only to be seen in the lens
    for k in range(34):
        a = -pi * .97 + k * pi * .94 / 33; hh = R.uniform(2.5, 11); b = box(2.1, 2.1, hh, mat(R.choice(('#0B0838', '#2A1FA8', '#5B49F0', '#FFB38A')), emit=R.choice((.25, .5, .9)))); b.location = (24 * cos(a), 24 * sin(a), -1.2); b.rotation_euler.z = a; b.visible_camera = False
    camera((1.4, -21, 1.9), (-.95, 1, -.02), 62, (1080, 400))

globals()[name]()
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.max_bounces = 7
S.render.threads_mode, S.render.threads = 'FIXED', 2
S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'; S.render.resolution_percentage = pct
S.render.image_settings.file_format, S.render.image_settings.color_mode = 'PNG', 'RGBA'; S.render.filepath = out
bpy.ops.render.render(write_still=True)
