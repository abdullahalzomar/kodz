"""Blender shots for the 3D part. Run: .venv/bin/python shots.py <shot> <out dir> [frames like 0,40 or all] [width]"""
import bpy, bmesh, sys, math, random, os, time
from mathutils import Vector, Matrix, Euler
shot, out = sys.argv[1], sys.argv[2]
LEN = dict(tube=120, build=180, drops=40, brake=40, engine=40)[shot]
width = int(sys.argv[4]) if len(sys.argv) > 4 else 720
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = sc.collection
pi = math.pi
cl = lambda x, a=0., b=1.: max(a, min(b, x))
smooth = lambda x: (lambda t: t*t*(3-2*t))(cl(x))
eo = lambda x: 1 - (1-cl(x))**4            # ease out
eio = lambda x: (lambda t: 8*t**4 if t < .5 else 1-(-2*t+2)**4/2)(cl(x))
mix = lambda a, b, t: a + (b-a)*t

# ---------- materials
def mat(name, color, metal=1., rough=.25, emit=None, strength=0., coat=0., trans=0., ior=1.45):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); i = b.inputs
    i['Base Color'].default_value = (*color, 1); i['Metallic'].default_value = metal; i['Roughness'].default_value = rough
    i['Coat Weight'].default_value = coat; i['Coat Roughness'].default_value = .04
    i['Transmission Weight'].default_value = trans; i['IOR'].default_value = ior
    if emit: i['Emission Color'].default_value = (*emit, 1); i['Emission Strength'].default_value = strength
    m['b'] = 0
    return m
bsdf = lambda m: next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
STEEL = mat('steel', (.62, .64, .67), 1, .22)
DARK = mat('dark', (.09, .095, .105), 1, .32)
BRASS = mat('brass', (.75, .5, .2), 1, .25)
RED = mat('red', (.72, .006, .0) if shot != 'tube' else (.3, .002, 0), .35, .18, coat=1)
RUB = mat('rubber', (.012, .012, .013), 0, .55)
HOTRED = mat('hotred', (.1, 0, 0), 0, .5, (1, .02, .005), 14 if shot != 'tube' else 1.6)
WHITE = mat('white', (0, 0, 0), 0, .5, (1, .97, .93), 9 if shot != 'tube' else 1.3)

# ---------- meshes
def obj(name, me, m, smooth_=True, bevel=0):
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    if m: me.materials.append(m)
    if smooth_:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(32))
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.harden_normals = True
    return o
def lathe(name, prof, m, seg=64, bevel=0):
    """prof: closed loop of (radius, z), spun about Z"""
    bm = bmesh.new(); rings = []
    for s in range(seg):
        a = 2*pi*s/seg; rings.append([bm.verts.new((r*math.cos(a), r*math.sin(a), z)) for r, z in prof])
    n = len(prof)
    for s in range(seg):
        A, B = rings[s], rings[(s+1) % seg]
        for i in range(n):
            j = (i+1) % n
            if prof[i][0] < 1e-6 and prof[j][0] < 1e-6: continue
            bm.faces.new((A[i], B[i], B[j], A[j]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, m, True, bevel)
def cyl(name, r, h, m, seg=48, bevel=.004): return lathe(name, [(0, -h/2), (r, -h/2), (r, h/2), (0, h/2)], m, seg, bevel)
def tube(name, r0, r1, h, m, seg=64, bevel=.004): return lathe(name, [(r0, -h/2), (r1, -h/2), (r1, h/2), (r0, h/2)], m, seg, bevel)
def box(name, x, y, z, m, bevel=.01):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return obj(name, me, m, True, bevel)
def gear(name, r, teeth, h, m, holes=5):
    pts = []
    for i in range(teeth):
        a = 2*pi*i/teeth; w = 2*pi/teeth
        for da, rr in ((-.32, .9), (-.17, 1.06), (.17, 1.06), (.32, .9)): pts.append((r*rr*math.cos(a+da*w), r*rr*math.sin(a+da*w)))
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = h/2; c.bevel_depth = r*.018
    def loop(p):
        s = c.splines.new('POLY'); s.points.add(len(p)-1); s.use_cyclic_u = True
        for q, (x, y) in zip(s.points, p): q.co = (x, y, 0, 1)
    circ = lambda cx, cy, rr, n=28: [(cx+rr*math.cos(2*pi*k/n), cy+rr*math.sin(2*pi*k/n)) for k in range(n)]
    loop(pts); loop(circ(0, 0, r*.16))
    for k in range(holes): loop(circ(r*.52*math.cos(2*pi*k/holes), r*.52*math.sin(2*pi*k/holes), r*.2))
    c.materials.append(m); o = bpy.data.objects.new(name, c); col.objects.link(o); return o
def pipe(name, pts, r, m, cyclic=False):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.resolution_u = 16; c.use_fill_caps = True
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1); s.use_cyclic_u = cyclic
    for b, p in zip(s.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    c.materials.append(m); o = bpy.data.objects.new(name, c); col.objects.link(o); return o
def empty(name): o = bpy.data.objects.new(name, None); col.objects.link(o); return o
def join(parent, *kids):
    for k in kids: k.parent = parent
    return parent
def light(loc, target, sx, sy, power, color=(1, 1, 1)):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx; d.size_y = sy; d.energy = power; d.color = color
    o = bpy.data.objects.new('a', d); col.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
def kf(o, f, loc=None, rot=None, scale=None):
    if loc is not None: o.location = loc; o.keyframe_insert('location', frame=f)
    if rot is not None: o.rotation_euler = rot; o.keyframe_insert('rotation_euler', frame=f)
    if scale is not None: o.scale = (scale,)*3; o.keyframe_insert('scale', frame=f)

def wheel():
    w = empty('wheel')
    tyre = lathe('tyre', [(.25, -.1), (.33, -.115), (.352, -.095), (.36, -.06), (.36, .06), (.352, .095), (.33, .115), (.25, .1)], RUB, 96)
    rim = tube('rim', .232, .255, .2, STEEL, 96); lip = tube('lip', .225, .262, .02, STEEL, 96); lip.location.z = .1
    hub = cyl('hub', .05, .05, DARK); hub.location.z = .08
    kids = [tyre, rim, lip, hub]
    for k in range(10):
        s = box('sp', .2, .022, .028, STEEL, .006); a = 2*pi*k/10; s.location = (.14*math.cos(a), .14*math.sin(a), .075); s.rotation_euler = (0, .12, a); kids.append(s)
    return join(w, *kids)
def disc(r=.19):
    d = empty('disc'); c = gear('dsk', r, 4, .001, STEEL, 0); bpy.data.objects.remove(c)
    cu = bpy.data.curves.new('dsk', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = .009; cu.bevel_depth = .0015
    def loop(cx, cy, rr, n):
        s = cu.splines.new('POLY'); s.points.add(n-1); s.use_cyclic_u = True
        for k, q in enumerate(s.points): q.co = (cx+rr*math.cos(2*pi*k/n), cy+rr*math.sin(2*pi*k/n), 0, 1)
    loop(0, 0, r, 128); loop(0, 0, r*.42, 64)
    for k in range(20):
        for j in range(3):
            a = 2*pi*(k+j*.28)/20; loop(r*(.58+.15*j)*math.cos(a), r*(.58+.15*j)*math.sin(a), r*.03, 14)
    cu.materials.append(STEEL); o = bpy.data.objects.new('dsk', cu); col.objects.link(o)
    hat = cyl('hat', r*.46, .05, DARK); hat.location.z = .02
    kids = [o, hat]
    for k in range(5):
        b = cyl('bolt', r*.05, .03, STEEL, 6); a = 2*pi*k/5; b.location = (r*.28*math.cos(a), r*.28*math.sin(a), .055); kids.append(b)
    return join(d, *kids)
def piston(s=1.):
    p = empty('piston')
    head = lathe('head', [(0, -.05), (.058, -.05), (.06, -.045), (.06, .012), (.055, .012), (.055, .018), (.06, .018), (.06, .026), (.055, .026), (.055, .032), (.06, .032), (.06, .046), (.056, .05), (0, .05)], STEEL, 64)
    rod = box('rod', .04, .02, .17, DARK, .006); rod.location.z = -.125
    eye = tube('eye', .022, .038, .03, STEEL, 40); eye.rotation_euler.x = pi/2; eye.location.z = -.22
    return join(p, head, rod, eye)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); sc.camera = cam
cam.data.lens = 35; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36; cam.data.clip_end = 500; cam.data.clip_start = .01
def aim(f, pos, tgt, roll=0.):
    q = (Vector(tgt)-Vector(pos)).to_track_quat('-Z', 'Y') @ Euler((0, 0, roll)).to_quaternion()
    if f and aim.last: q.make_compatible(aim.last)
    aim.last = q.copy(); cam.rotation_mode = 'QUATERNION'; cam.location = pos; cam.rotation_quaternion = q
    cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f)
aim.last = None
def dof(dist, f): cam.data.dof.use_dof = True; cam.data.dof.focus_distance = dist; cam.data.dof.aperture_fstop = f
def world(v):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (v, v, v*1.1, 1)

# ---------- shots
if shot == 'tube':          # the line from the film, seen close enough to have an inside
    world(0.)
    E = Vector((-38, 0, 0))
    lathe('pipe', [(.21, -40), (.25, -40), (.25, 40), (.21, 40)], RED, 96).rotation_euler.y = pi/2
    bpy.data.objects['pipe'].location.x = 2
    skin = tube('skin', .2505, .252, 80, None, 64, 0); skin.rotation_euler.y = pi/2; skin.location.x = 2
    glow = mat('glow', (0, 0, 0), 0, 1, (1, .012, .003), 1.); skin.data.materials.append(glow)
    for f in range(0, 41):
        bsdf(glow)['Emission Strength'].default_value = mix(1.1, 0, smooth((f-12)/26)); bsdf(glow)['Emission Strength'].keyframe_insert('default_value', frame=f)
        skin.scale = (mix(1, .9, smooth((f-34)/6)),)*2 + (1,); skin.keyframe_insert('scale', frame=f)
    for k in range(26):
        r = tube('ring', .196, .209, .03, WHITE if k % 3 else HOTRED, 64); r.rotation_euler.y = pi/2; r.location.x = -36.8+k*1.15
    for k in range(6):
        a = pi/3*k; light((-37+k*2.5, 4*math.cos(a), 4*math.sin(a)), (-36+k*2, 0, 0), .5, 7, 420, (1, 1, 1) if k % 2 else (1, .8, .7))
    light((-44, -2, 3), (-38, 0, 0), 1, 4, 260)
    for f in range(LEN+1):
        t = f/LEN; a = eio((t-.06)/.62)
        d = math.exp(mix(math.log(124), math.log(1.5), a)); th = mix(pi/2, .0, smooth((t-.1)/.6))
        tgt = Vector((0, 0, 0)).lerp(E, smooth((t-.05)/.38))
        lift = math.sin(pi*cl((t-.1)/.6))*.55
        pos = tgt + Vector((-math.cos(th)*math.cos(lift), -math.sin(th)*math.cos(lift), math.sin(lift)))*d
        go = max(0, (t-.68)/.32); pos.x += 22*go**2
        aim(f, pos, tgt.lerp(E+Vector((60, 0, 0)), smooth((t-.45)/.25)), .9*go**1.5)
elif shot == 'build':       # parts fly in around the camera, then the line draws the body over them
    world(.004)
    floor = box('floor', 60, 60, .02, mat('floor', (.01, .01, .012), 0, .24), 0); floor.location.z = -.02; bsdf(floor.data.materials[0])['Specular IOR Level'].default_value = .22
    NEAR = [Vector(v) for v in ((.5, -.3, .35), (-.2, .5, -.3), (.25, .2, -.38), (.05, -.12, .5), (-.35, .15, .28), (.75, .6, .15), (.1, -.35, -.3), (.55, .1, -.05), (-.1, -.25, .1), (.3, .55, .5), (.9, .2, .4))]
    parts = []                                                     # object, home, home rotation, frame it lands
    def part(o, home, rot, land, far=None):
        parts.append((o, Vector(home), Euler(rot), land, far or Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-.25, 1))).normalized()*random.uniform(1.8, 3.4) if land > 75 else NEAR.pop()))
    for k in range(4): part(piston(), (-1.45+k*.16, 0, .72), (0, 0, 0), 44+k*5)
    block = empty('block'); join(block, *[(lambda t, k: (setattr(t, 'location', (-.24+k*.16, 0, 0)), t)[1])(tube('cy', .062, .074, .2, DARK), k) for k in range(4)])
    for y in (-.09, .09):
        b = box('sd', .68, .025, .24, STEEL, .01); b.location.y = y; b.parent = block
    part(block, (-1.21, 0, .7), (0, 0, 0), 66)
    crank = empty('crank')
    kids = []
    for k in range(4):
        d = cyl('web', .07, .03, STEEL); d.rotation_euler.y = pi/2; d.location = (-.24+k*.16, 0, .03 if k in (0, 3) else -.03); kids.append(d)
    sh = cyl('sh', .025, .8, DARK); sh.rotation_euler.y = pi/2; join(crank, sh, *kids); part(crank, (-1.21, 0, .45), (0, 0, 0), 52)
    for i, (r, y, z, x) in enumerate(((.13, 0, .45, -1.66), (.085, .0, .69, -1.66), (.075, .16, .57, -1.66), (.06, -.15, .55, -1.66))):
        part(gear('g', r, int(r*170), .035, (STEEL, BRASS, DARK, BRASS)[i], 5), (x, y, z), (0, pi/2, 0), 58+i*5)
    gb = lathe('gearbox', [(0, -.3), (.09, -.3), (.1, -.1), (.17, .1), (.2, .28), (0, .3)], DARK, 48, .008); part(gb, (-.5, 0, .5), (0, -pi/2, 0), 72)
    ds = cyl('drive', .035, 1.7, STEEL); part(ds, (.6, 0, .42), (0, pi/2, 0), 80)
    df = lathe('diff', [(0, -.12), (.1, -.1), (.15, 0), (.1, .1), (0, .12)], DARK, 48, .006); part(df, (1.4, 0, .38), (pi/2, 0, 0), 84)
    for x in (-1.4, 1.4):
        a = cyl('axle', .025, 1.4, STEEL); part(a, (x, 0, .36), (pi/2, 0, 0), 82)
    for x in (-1.4, 1.4):
        for y in (-.8, .8):
            s = 1 if y < 0 else -1
            part(disc(), (x, y*.86, .36), (s*pi/2, 0, 0), 90+int(x > 0)*4, Vector((x*.6, y*2.2, .7)))
            part(wheel(), (x, y, .36), (s*pi/2, 0, 0), 102+int(x > 0)*5+int(y > 0)*2, Vector((x*.9, y*3.2, .5)))
            sp = pipe('spring', [(.055*math.cos(k*pi/2), .055*math.sin(k*pi/2), k*.0125) for k in range(29)], .009, RED); part(sp, (x+.02, y*.72, .42), (0, 0, 0), 96+int(x > 0)*3)
    for y in (-.45, .45):
        b = box('rail', 3.5, .07, .09, DARK, .012); part(b, (0, y, .27), (0, 0, 0), 76, Vector((0, y*5, -.1)))
    for o, home, rot, land, far in parts:
        axis = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))).normalized(); amt = random.uniform(1.5, 3.2)
        for f in range(-1, land+2):
            t = eio((f-(land-46))/46); drift = (1-t)
            pos = home + far*drift*(1.08-.0012*f)
            q = rot.to_quaternion() if t >= 1 else (Matrix.Rotation(amt*drift+.006*f*drift, 4, axis).to_quaternion() @ rot.to_quaternion())
            o.rotation_mode = 'QUATERNION'; o.location = pos; o.rotation_quaternion = q
            o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_quaternion', frame=f)
    # the line: same silhouette as the drawn car, nose towards -X
    top = [(-2.3, .5), (-2.15, .72), (-1.5, .88), (-.85, .98), (-.2, 1.34), (.45, 1.42), (1.15, 1.3), (1.75, 1.04), (2.2, 1.0), (2.28, .72), (2.2, .4)]
    belt = [(-2.2, .7), (-1.4, .8), (-.5, .9), (.6, .97), (1.6, 1.0), (2.2, .97)]
    lines = []
    for s in (-1, 1):
        wd = lambda z, x: s*(.86-.32*smooth((z-.85)/.6)-.16*smooth((abs(x)-1.7)/.6))
        lines += [(pipe('top', [(x, wd(z, x), z) for x, z in top], .017, RED), 112 if s < 0 else 118, 40),
                  (pipe('belt', [(x, wd(z, x)*1.03, z) for x, z in belt], .013, RED), 126, 28),
                  (pipe('sill', [(-.95, s*.86, .24), (0, s*.88, .22), (.95, s*.86, .24)], .013, RED), 132, 18),
                  (pipe('bp', [(.42, wd(1.4, .4), 1.41), (.5, wd(.97, .5)*1.03, .97), (.48, s*.88, .22)], .012, RED), 136, 18)]
        for x in (-1.4, 1.4):
            lines.append((pipe('arch', [(x+.44*math.cos(a), s*.87, .36+.44*math.sin(a)) for a in [pi*k/8 for k in range(9)]], .013, RED), 130, 18))
    for x, z, w in ((-2.3, .5, .7), (-.85, .98, .77), (-.2, 1.34, .56), (.45, 1.42, .54), (1.15, 1.3, .57), (2.2, 1., .77), (2.2, .4, .7)):
        lines.append((pipe('x', [(x, -w, z), (x-.05, 0, z+.03), (x, w, z)], .012, RED), 138, 16))
    for o, a, n in lines:
        for f in (0, a, a+n):
            pass
        o.data.bevel_factor_end = 0; o.data.keyframe_insert('bevel_factor_end', frame=a)
        for f in range(a, a+n+1): o.data.bevel_factor_end = eio((f-a)/n); o.data.keyframe_insert('bevel_factor_end', frame=f)
        o.hide_render = True; o.keyframe_insert('hide_render', frame=a-1); o.hide_render = False; o.keyframe_insert('hide_render', frame=a)
    light((-.5, -3.5, 4.2), (0, 0, .5), 6, .5, 330); light((-4.5, -1, 2), (-1, 0, .5), .5, 3, 170, (1, .92, .85))
    light((1.5, 3.5, 2.6), (0, 0, .5), 5, .4, 300, (.8, .88, 1)); light((4.5, 0, 1.6), (0, 0, .5), .3, 3, 90, (1, .25, .15))
    light((0, 0, 4.5), (0, 0, 0), 5, .25, 220)
    for f in range(LEN+1):
        t = f/LEN; a = eio((t-.12)/.72)
        r = mix(.85, 8.7, a); th = mix(-2.9, -2.13, a) + .1*t; h = mix(.75, 1.55, a)
        tgt = Vector((-1.25, 0, .62)).lerp(Vector((-.0, 0, .62)), a)
        aim(f, tgt+Vector((math.cos(th)*r, math.sin(th)*r, h-.55 if a > .5 else mix(.12, .5, a*2) if False else mix(.15, 1., a))), tgt, mix(.35, 0, smooth(t/.6)))
    dof(1., 4.)
    for f in range(LEN+1): sc.frame_set(f); cam.data.dof.focus_distance = max(.5, mix(.8, 8.2, eio((t0-.12)/.72)) if (t0 := f/LEN) is not None else 1); cam.data.dof.keyframe_insert('focus_distance', frame=f)
elif shot == 'drops':       # water on paint, the red line travelling in the reflection
    world(.002)
    bm = bmesh.new(); n = 90
    z = lambda x, y: -.05*x*x-.09*y*y+.035*math.exp(-((x-.25+.12*y)/.05)**2)
    g = [[bm.verts.new((x, y, z(x, y))) for y in [(-1+2*j/n)*1.6 for j in range(n+1)]] for x in [(-1+2*i/n)*1.2 for i in range(n+1)]]
    for i in range(n):
        for j in range(n): bm.faces.new((g[i][j], g[i+1][j], g[i+1][j+1], g[i][j+1]))
    me = bpy.data.meshes.new('hood'); bm.to_mesh(me); bm.free(); obj('hood', me, mat('paint', (.018, .018, .022), .3, .2, coat=1))
    water = mat('water', (1, 1, 1), 0, 0, trans=1, ior=1.33)
    base = bmesh.new(); bmesh.ops.create_uvsphere(base, u_segments=28, v_segments=16, radius=1); dm = bpy.data.meshes.new('d'); base.to_mesh(dm); dm.materials.append(water)
    for p in dm.polygons: p.use_smooth = True
    done = []
    for k in range(5000):
        x, y = random.uniform(-.62, .62), random.uniform(-.95, .95); r = .008+.034*random.random()**3
        if all((x-a)**2+(y-b)**2 > ((r+c)*1.12)**2 for a, b, c in done):
            done.append((x, y, r)); o = bpy.data.objects.new('d', dm); col.objects.link(o); o.location = (x, y, z(x, y)+r*.12); o.scale = (r, r*random.uniform(.9, 1.15), r*.55)
        if len(done) > 420: break
    strip = box('strip', 2.4, .025, .025, HOTRED, 0); light((0, 1.8, 1.2), (0, 0, 0), 2.2, .25, 38); light((-1.6, -.5, 1), (0, 0, 0), .2, 2, 16, (.8, .9, 1))
    for f in range(-1, LEN+2):
        t = f/LEN; kf(strip, f, (0, mix(-.1, 1.5, t), .62)); aim(f, (mix(-.08, .08, t), mix(-.95, -.8, t), mix(.42, .5, t)), (mix(.02, .0, t), -.12, 0), mix(.12, .02, t))
    dof(.86, 1.8); cam.data.lens = 58
elif shot == 'brake':       # a disc going from cold to hot
    world(.003)
    d = disc(.19); hot = mat('hot', (.02, .01, .01), .8, .3, (1, .06, .004), 0)
    ring = lathe('hotring', [(.15, .0125), (.183, .0125), (.183, .0135), (.15, .0135)], hot, 128); ring.parent = d
    cal = empty('cal'); a0 = .55
    arc = lathe('c', [(.13, -.045), (.205, -.045), (.215, -.035), (.215, .045), (.205, .055), (.13, .055)], RED, 96)
    bm = bmesh.new(); bm.from_mesh(arc.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(math.atan2(v.co.y, v.co.x)-a0) > .52], context='VERTS')
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(arc.data); bm.free()
    for k in (-1, 1):
        b = cyl('b', .011, .02, STEEL, 6); b.location = (.172*math.cos(a0+k*.38), .172*math.sin(a0+k*.38), .06); b.parent = cal
    arc.parent = cal
    sparks = []; sm = mat('spark', (0, 0, 0), 0, 1, (1, .42, .08), 60)
    for k in range(120):
        s = cyl('s', .0007, 1, sm, 6, 0); sparks.append((s, random.uniform(3, 34), a0+.52+random.uniform(-.03, .03), random.uniform(.15, .187), random.uniform(.55, 1.5), random.uniform(-.3, .5), random.uniform(-.28, .28)))
    for f in range(-1, LEN+2):
        d.rotation_euler = (0, 0, f*.42); d.keyframe_insert('rotation_euler', frame=f)
        bsdf(hot)['Emission Strength'].default_value = 2.4*smooth((f-3)/26); bsdf(hot)['Emission Strength'].keyframe_insert('default_value', frame=f)
        for s, born, a, r, v, vz, sprd in sparks:
            q = (f-born)/30; p0 = Vector((r*math.cos(a), r*math.sin(a), .02)); dr = Vector((-math.sin(a+sprd), math.cos(a+sprd), vz)).normalized()
            vel = dr*v+Vector((0, -2.2*max(q, 0), 0)); p = p0+dr*v*q+Vector((0, -1.1*q*q, 0))
            s.rotation_mode = 'QUATERNION'; s.location = p; s.rotation_quaternion = vel.to_track_quat('Z', 'Y'); L = .035*v*cl(1-q/.5) if 0 < q < .5 else 0
            s.scale = (1 if L else 0, 1 if L else 0, L); [s.keyframe_insert(c, frame=f) for c in ('location', 'rotation_quaternion', 'scale')]
        t = f/LEN; aim(f, (mix(.24, .1, t), mix(-.3, -.2, t), mix(.3, .37, t)), (.055, .075, .01), mix(-.35, -.15, t))
    light((-.5, .5, .7), (0, 0, 0), .1, 1, 9); light((.6, -.3, .5), (.05, 0, 0), .8, .1, 7, (1, .85, .75)); light((-.3, -.7, .25), (0, 0, 0), .8, .08, 5, (.7, .82, 1))
    dof(.44, 3.2); cam.data.lens = 40
else:                       # four pistons, firing on the beat
    world(.003)
    ps = []; fire = []
    for k in range(4):
        x = (k-1.5)*.17; p = piston(); ps.append((p, x, 0 if k in (0, 3) else pi))
        c = lathe('cyl', [(.064, -.16), (.074, -.16), (.074, .2), (.064, .2)], DARK, 96); bm = bmesh.new(); bm.from_mesh(c.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -.012], context='VERTS'); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
        bm.to_mesh(c.data); bm.free(); c.location.x = x
        fm = mat(f'fire{k}', (0, 0, 0), 0, 1, (1, .2, .03), 0); b = cyl('fire', .05, .012, fm, 40); b.location = (x, .012, .185); fire.append((fm, k))
        w = cyl('web', .085, .035, STEEL); w.rotation_euler.y = pi/2; w.location = (x+.045, 0, -.33); w['k'] = k; ps[-1] += (w,)
        pin = cyl('pin', .02, .07, STEEL); ps[-1] += (pin,)
    sh = cyl('sh', .03, .9, DARK); sh.rotation_euler.y = pi/2; sh.location.z = -.33
    top = box('head', .78, .2, .05, STEEL, .012); top.location = (0, .03, .225)
    for f in range(-1, LEN+2):
        w = f*2*pi/20
        for p, x, ph, web, pin in ps:
            z = .055*math.cos(w+ph); kf(p, f, (x, 0, .11+z)); kf(web, f, (x+.045, 0, -.33), (w+ph, pi/2, 0)); kf(pin, f, (x, 0, -.11+z), (0, pi/2, 0))
        for fm, k in fire:
            ph = (f-(0 if k in (0, 3) else 10))/20; q = ph-math.floor(ph); e = 45*math.exp(-q*9)*(1 if (math.floor(ph)+k//2) % 2 == 0 else .25)
            bsdf(fm)['Emission Strength'].default_value = e; bsdf(fm)['Emission Strength'].keyframe_insert('default_value', frame=f)
        t = f/LEN; aim(f, (mix(-.42, -.12, t), mix(-.62, -.78, t), mix(.12, .06, t)), (mix(-.09, 0, t), 0, .01), mix(.22, 0, t))
    light((-.8, -.9, .8), (0, 0, 0), .12, 1.4, 14); light((.9, -.7, .2), (0, 0, 0), .1, 1.2, 9, (1, .3, .18)); light((0, -.6, -1), (0, 0, -.2), 1, .1, 5, (.7, .82, 1))
    dof(.72, 3.5); cam.data.lens = 34

r = sc.render; r.engine = 'CYCLES'; c = sc.cycles
c.samples = dict(tube=12, build=20, drops=16, brake=20, engine=20)[shot]; c.use_adaptive_sampling = True; c.adaptive_threshold = .08; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
c.max_bounces = dict(drops=6, tube=2).get(shot, 3); c.glossy_bounces = 2 if shot == 'tube' else 3; c.diffuse_bounces = 1; c.transmission_bounces = 6; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4
r.use_persistent_data = True; r.use_motion_blur = True; r.motion_blur_shutter = .45
r.resolution_x = width; r.resolution_y = width*16//9; r.fps = 30
sc.view_settings.view_transform = 'AgX' if shot != 'tube' else 'Standard'
try: sc.view_settings.look = 'AgX - Medium High Contrast' if shot != 'tube' else 'None'
except TypeError: pass
r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 96
os.makedirs(out, exist_ok=True)
pick = sys.argv[3] if len(sys.argv) > 3 else 'all'
for f in (range(LEN) if pick == 'all' else map(int, pick.split(','))):
    p = os.path.join(out, f'{shot}_{f:04d}.jpg')
    if pick == 'all' and os.path.exists(p): continue
    t0 = time.time(); sc.frame_set(f); r.filepath = p; bpy.ops.render.render(write_still=True); print('FRAME', shot, f, round(time.time()-t0, 1), flush=True)
