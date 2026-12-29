// The 3D shots, in three.js. render(shot, frame) draws one finished frame:
// each frame is the average of several passes at slightly different times and lens positions, which gives motion blur, depth of field and clean edges together.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), pi = Math.PI, { sin, cos, max, min, exp, abs } = Math;
const cl = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = x => (x = cl(x)) * x * (3 - 2 * x);
const eio = x => (x = cl(x)) < .5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2;
let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
const LEN = { tube: 120, build: 180, drops: 40, brake: 40, engine: 40 };
let W, H, R;

// ---------- studio: strips of light on black, seen only in reflections
function studio(strips, fill = .012) {
  const s = new THREE.Scene(); s.background = new THREE.Color(fill, fill, fill * 1.15);
  for (const [dir, w, h, c, p] of strips) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(p), side: 2 })); m.position.copy(V(...dir).normalize().multiplyScalar(6)); m.lookAt(0, 0, 0); s.add(m); }
  const g = new THREE.PMREMGenerator(R), t = g.fromScene(s, .012, .1, 50).texture; g.dispose(); return t;
}
const mat = (c, metalness, roughness, o = {}) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...c), metalness, roughness, side: 2, ...o });
const glow = (c, p) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(p) });
const M = () => ({ steel: mat([.62, .64, .67], 1, .2), dark: mat([.2, .205, .225], 1, .32), brass: mat([.78, .5, .18], 1, .24), red: mat([.72, .008, 0], .3, .22, { clearcoat: 1, clearcoatRoughness: .05 }), rub: mat([.016, .016, .018], 0, .62) });

// ---------- parts (axis along Z, like the drawings they come from)
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
// flat-shaded where the profile turns, smooth around the axis
function lathe(prof, m, seg = 72) {
  const pos = [], nor = [], idx = []; const n = prof.length;
  for (let i = 0; i < n; i++) { const [r0, z0] = prof[i], [r1, z1] = prof[(i + 1) % n]; if (r0 < 1e-6 && r1 < 1e-6) continue; const l = Math.hypot(r1 - r0, z1 - z0) || 1, nr = (z1 - z0) / l, nz = -(r1 - r0) / l, b = pos.length / 3;
    for (let s = 0; s <= seg; s++) { const a = 2 * pi * s / seg, c = cos(a), d = sin(a); pos.push(r0 * c, r0 * d, z0, r1 * c, r1 * d, z1); nor.push(nr * c, nr * d, nz, nr * c, nr * d, nz); if (s < seg) { const k = b + s * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return mesh(g, m);
}
const cyl = (r, h, m, seg = 48, b = min(.004, r * .2)) => lathe([[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, h / 2 - b], [r - b, h / 2], [0, h / 2]], m, seg);
const ring = (a, b, h, m, seg = 72) => { const c = min(.004, (b - a) * .25, h * .25); return lathe([[a, -h / 2], [b - c, -h / 2], [b, -h / 2 + c], [b, h / 2 - c], [b - c, h / 2], [a, h / 2]], m, seg); };
const box = (x, y, z, m, b = .01) => mesh(new RoundedBoxGeometry(x, y, z, 3, min(b, x / 2.1, y / 2.1, z / 2.1)), m);
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const group = (...k) => { const g = new THREE.Group(); g.add(...k); return g; };
const hole = (x, y, r, n = 28) => new THREE.Path().absarc(x, y, r, 0, 2 * pi, true);
const plate = (sh, h, m, b) => { const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 20 }); g.translate(0, 0, -h / 2); return mesh(g, m); };
function gear(r, teeth, h, m, holes = 5) {
  const s = new THREE.Shape(); for (let i = 0; i < teeth; i++) for (const [d, q] of [[-.32, .9], [-.17, 1.06], [.17, 1.06], [.32, .9]]) { const a = 2 * pi * (i + d) / teeth; s[i || d > -.3 ? 'lineTo' : 'moveTo'](r * q * cos(a), r * q * sin(a)); }
  s.closePath(); s.holes.push(hole(0, 0, r * .16)); for (let k = 0; k < holes; k++) s.holes.push(hole(r * .52 * cos(2 * pi * k / holes), r * .52 * sin(2 * pi * k / holes), r * .2)); return plate(s, h, m, r * .018);
}
const wheel = m => { const k = [lathe([[.25, -.1], [.33, -.115], [.348, -.1], [.36, -.06], [.36, -.02], [.352, -.016], [.352, .016], [.36, .02], [.36, .06], [.348, .1], [.33, .115], [.25, .1]], m.rub, 96), ring(.232, .255, .2, m.steel, 96), at(ring(.225, .262, .02, m.steel, 96), 0, 0, .1), at(cyl(.05, .05, m.dark), 0, 0, .08)];
  for (let i = 0; i < 10; i++) { const a = 2 * pi * i / 10; k.push(at(box(.2, .022, .028, m.steel, .006), .14 * cos(a), .14 * sin(a), .075, 0, 0, a)); } return group(...k); };
const disc = (m, r = .19) => { const s = new THREE.Shape().absarc(0, 0, r, 0, 2 * pi); s.holes.push(hole(0, 0, r * .42)); for (let k = 0; k < 20; k++) for (let j = 0; j < 3; j++) { const a = 2 * pi * (k + j * .28) / 20, q = r * (.58 + .15 * j); s.holes.push(hole(q * cos(a), q * sin(a), r * .03)); }
  const k = [mesh(new THREE.ExtrudeGeometry(s, { depth: .018, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 1, curveSegments: 48 }).translate(0, 0, -.009), m.steel), at(cyl(r * .46, .05, m.dark, 72), 0, 0, .02)]; for (let i = 0; i < 5; i++) { const a = 2 * pi * i / 5; k.push(at(cyl(r * .055, .03, m.steel, 6), r * .28 * cos(a), r * .28 * sin(a), .055)); } return group(...k); };
const piston = m => group(lathe([[0, -.05], [.058, -.05], [.06, -.045], [.06, .012], [.055, .012], [.055, .018], [.06, .018], [.06, .026], [.055, .026], [.055, .032], [.06, .032], [.06, .046], [.056, .05], [0, .05]], m.steel), at(box(.036, .02, .17, m.dark, .006), 0, 0, -.125), at(ring(.022, .038, .03, m.steel, 40), 0, 0, -.22, pi / 2));
const pipe = (pts, r, m, closed = false) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), closed), 120, r, 12, closed), m);
const grow = (o, t) => { const n = o.geometry.index.count; o.geometry.setDrawRange(0, Math.floor(n / 72 * cl(t)) * 72); o.visible = t > 0; };

// ---------- shots: each returns { scene, cam(f) → [pos, target, roll], set(f), focus(f), aperture, lens, floor }
const shots = {
  tube() {
    const s = new THREE.Scene(), m = M(), E = V(-38, 0, 0);
    s.environment = studio([[[0, -1, .5], 14, .9, [1, 1, 1], 14], [[0, .3, 1], 14, .5, [1, .85, .8], 10], [[-1, 0, .25], 3, 1, [1, 1, 1], 6], [[0, 1, -.4], 14, .7, [1, .5, .45], 8]]);
    const paint = mat([.55, .004, 0], .45, .2, { clearcoat: 1, clearcoatRoughness: .04 }), wall = mat([.09, .002, .001], .8, .32);
    s.add(at(lathe([[.21, -40], [.25, -40], [.25, 40], [.21, 40]], paint, 96), 2, 0, 0, 0, pi / 2)); s.add(at(mesh(new THREE.CylinderGeometry(.2, .2, 79.9, 96, 1, true), wall), 2, 0, 0, 0, 0, pi / 2));
    const skin = at(mesh(new THREE.CylinderGeometry(.2525, .2525, 80, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#E10600', transparent: true })), 2, 0, 0, 0, 0, pi / 2); s.add(skin);
    const rings = []; for (let k = 0; k < 20; k++) { const r = at(ring(.186, .1985, .035, glow(k % 3 ? [1, .95, .9] : [1, .03, .01], k % 3 ? .85 : 1.15)), -36.9 + k * 1.7, 0, 0, 0, pi / 2); s.add(r); rings.push(r); if (k < 7) { const l = new THREE.PointLight(k % 3 ? 0xfff0e6 : 0xff2010, .035, 2, 1.6); s.add(l); rings[k].l = l; } }
    return { scene: s, lens: 35, aperture: 0, bloom: .55, focus: () => 5,
      set(f) { const o = 1 - smooth((f - 12) / 26); skin.material.opacity = o; skin.visible = o > .001; const x = this.cam(f)[0].x; let i = 0; for (const r of rings) if (r.l) { const base = Math.ceil((x + 36.9) / 1.7); r.l.position.set(-36.9 + max(0, base + i) * 1.7, 0, 0); r.l.color.set((max(0, base + i)) % 3 ? 0xfff0e6 : 0xff2010); i++; } },
      cam(f) { const t = f / 120, a = eio((t - .06) / .62), d = exp(mix(Math.log(124), Math.log(1.5), a)), th = mix(pi / 2, 0, smooth((t - .1) / .6)), l = sin(pi * cl((t - .1) / .6)) * .55, g = V(0, 0, 0).lerp(E, smooth((t - .05) / .38)); const p = g.clone().add(V(-cos(th) * cos(l), -sin(th) * cos(l), sin(l)).multiplyScalar(d)), go = max(0, (t - .68) / .32); p.x += 26 * go ** 2; return [p, g.lerp(E.clone().add(V(60, 0, 0)), smooth((t - .45) / .25)), .9 * go ** 1.5]; } };
  },
  build() {
    const s = new THREE.Scene(), m = M(), parts = [];
    s.environment = studio([[[-.2, -1, 1], 9, .7, [1, 1, 1], 11], [[-1, -.2, .35], .7, 4, [1, .93, .86], 9], [[.4, 1, .6], 8, .6, [.75, .85, 1], 10], [[1, 0, .3], .6, 4, [1, .16, .08], 9], [[0, 0, 1], 7, .4, [1, 1, 1], 9]], .01);
    s.environmentIntensity = 1.9; const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-2, -3, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); key.shadow.radius = 5; s.add(key);
    const rim = new THREE.DirectionalLight(0xff3a20, 1.2); rim.position.set(4, 2, 1.4); s.add(rim);
    const near = [[.5, -.3, .35], [-.2, .5, -.3], [.25, .2, -.38], [.05, -.12, .5], [-.35, .15, .28], [.75, .6, .15], [-.3, .55, -.22], [.55, .1, -.05], [-.1, -.25, .1], [.3, .55, .5], [.9, .2, .4]];
    const part = (o, x, y, z, rx, ry, rz, land, far) => { const f = far ? V(...far) : land > 75 ? V(rnd(-1, 1), rnd(-1, 1), rnd(-.25, 1)).normalize().multiplyScalar(rnd(1.8, 3.4)) : V(...near.pop()); parts.push({ o, home: V(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), land, far: f, ax: V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), amt: rnd(1.5, 3.2) }); s.add(o); };
    for (let k = 0; k < 4; k++) part(piston(m), -1.45 + k * .16, 0, .72, 0, 0, 0, 44 + k * 5);
    part(group(...[0, 1, 2, 3].map(k => at(ring(.062, .074, .2, m.dark), -.24 + k * .16, 0, 0)), at(box(.68, .025, .24, m.steel), 0, -.09, 0), at(box(.68, .025, .24, m.steel), 0, .09, 0), ...[-.27, -.09, .09, .27].map(x => at(cyl(.014, .02, m.dark, 6), x, -.108, .07, pi / 2))), -1.21, 0, .7, 0, 0, 0, 66);
    part(group(at(cyl(.025, .8, m.dark), 0, 0, 0, 0, pi / 2), ...[0, 1, 2, 3].map(k => at(cyl(.07, .03, m.steel), -.24 + k * .16, 0, k % 3 ? -.03 : .03, 0, pi / 2))), -1.21, 0, .45, 0, 0, 0, 52);
    [[.13, 0, .45], [.085, 0, .69], [.075, .16, .57], [.06, -.15, .55]].forEach(([r, y, z], i) => part(gear(r, Math.round(r * 170), .035, [m.steel, m.brass, m.dark, m.brass][i]), -1.66, y, z, 0, pi / 2, 0, 58 + i * 5));
    part(lathe([[0, -.3], [.09, -.3], [.1, -.1], [.17, .1], [.2, .26], [.19, .28], [0, .3]], m.dark), -.5, 0, .5, 0, -pi / 2, 0, 72); part(cyl(.035, 1.7, m.steel), .6, 0, .42, 0, pi / 2, 0, 80);
    part(lathe([[0, -.12], [.1, -.1], [.14, -.03], [.14, .03], [.1, .1], [0, .12]], m.dark), 1.4, 0, .38, pi / 2, 0, 0, 84);
    for (const x of [-1.4, 1.4]) { part(cyl(.025, 1.4, m.steel), x, 0, .36, pi / 2, 0, 0, 82); for (const y of [-.8, .8]) { const e = y < 0 ? 1 : -1, b = x > 0; part(disc(m), x, y * .86, .36, e * pi / 2, 0, 0, 90 + b * 4, [x * .6, y * 2.2, .7]); part(wheel(m), x, y, .36, e * pi / 2, 0, 0, 102 + b * 5 + (y > 0) * 2, [x * .9, y * 3.2, .5]); part(pipe([...Array(37)].map((_, k) => [.055 * cos(k * pi / 3), .055 * sin(k * pi / 3), k * .0095]), .009, m.red), x + .02, y * .72, .42, 0, 0, 0, 96 + b * 3); } }
    for (const y of [-.45, .45]) part(box(3.5, .07, .09, m.dark, .012), 0, y, .27, 0, 0, 0, 76, [0, y * 5, -.1]);
    // the line builds the body: same silhouette as the drawing, nose towards -X
    const lines = [], line = (p, r, a, n) => { const o = pipe(p, r, m.red); s.add(o); lines.push([o, a, n]); }, wd = (z, x, k) => k * (.86 - .32 * smooth((z - .85) / .6) - .16 * smooth((abs(x) - 1.7) / .6));
    const top = [[-2.3, .5], [-2.15, .72], [-1.5, .88], [-.85, .98], [-.2, 1.34], [.45, 1.42], [1.15, 1.3], [1.75, 1.04], [2.2, 1], [2.28, .72], [2.2, .4]], belt = [[-2.2, .7], [-1.4, .8], [-.5, .9], [.6, .97], [1.6, 1], [2.2, .97]];
    for (const k of [-1, 1]) { line(top.map(([x, z]) => [x, wd(z, x, k), z]), .018, k < 0 ? 112 : 118, 40); line(belt.map(([x, z]) => [x, wd(z, x, k) * 1.03, z]), .014, 126, 28); line([[-.95, k * .86, .24], [0, k * .88, .22], [.95, k * .86, .24]], .014, 132, 18); line([[.42, wd(1.4, .4, k), 1.41], [.5, wd(.97, .5, k) * 1.03, .97], [.48, k * .88, .22]], .013, 136, 18); for (const x of [-1.4, 1.4]) line([...Array(9)].map((_, i) => [x + .44 * cos(pi * i / 8), k * .87, .36 + .44 * sin(pi * i / 8)]), .014, 130, 18); }
    for (const [x, z, w] of [[-2.3, .5, .7], [-.85, .98, .77], [-.2, 1.34, .56], [.45, 1.42, .54], [1.15, 1.3, .57], [2.2, 1, .77], [2.2, .4, .7]]) line([[x, -w, z], [x - .05, 0, z + .03], [x, w, z]], .013, 138, 16);
    const a = f => eio((f / 180 - .12) / .72), q = new THREE.Quaternion();
    return { scene: s, lens: 35, aperture: .0055, floor: true, bloom: .22, focus: f => max(.5, mix(.8, 8.2, a(f))),
      set(f) { for (const p of parts) { const t = eio((f - p.land + 46) / 46), d = 1 - t; p.o.position.copy(p.home).addScaledVector(p.far, d * (1.08 - .0012 * f)); p.o.quaternion.copy(q.setFromAxisAngle(p.ax, d * (p.amt + .006 * f))).multiply(p.q); } for (const [o, b, n] of lines) grow(o, eio((f - b) / n)); },
      cam(f) { const k = a(f), t = f / 180, r = mix(.85, 8.7, k), th = mix(-2.9, -2.13, k) + .1 * t, g = V(mix(-1.25, 0, k), 0, .62); return [g.clone().add(V(cos(th) * r, sin(th) * r, mix(.15, 1, k))), g, mix(.35, 0, smooth(t / .6))]; } };
  },
  drops() {
    const s = new THREE.Scene(), z = (x, y) => -.05 * x * x - .09 * y * y + .035 * exp(-(((x - .25 + .12 * y) / .05) ** 2));
    s.environment = studio([[[0, 1, .75], 5, .55, [1, 1, 1], 9], [[-1, -.3, .7], .4, 4, [.75, .85, 1], 6], [[.6, -.6, 1], 1.6, .25, [1, 1, 1], 5]], .008);
    const g = new THREE.PlaneGeometry(2.6, 3.6, 200, 200), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, z(p.getX(i), p.getY(i))); g.computeVertexNormals(); s.add(new THREE.Mesh(g, mat([.02, .02, .025], .5, .24, { clearcoat: 1, clearcoatRoughness: .07 })));
    const drop = mat([.02, .02, .024], 0, .02, { transparent: true, opacity: .5, side: 0, ior: 1.7, clearcoat: 1, clearcoatRoughness: 0, specularIntensity: 1, envMapIntensity: 2.6 }), shade = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .55, depthWrite: false }), dg = new THREE.SphereGeometry(1, 36, 24), done = [];
    for (let k = 0; k < 6000 && done.length < 460; k++) { const x = rnd(-.65, .65), y = rnd(-.95, 1.1), r = .008 + .034 * rnd() ** 3; if (done.every(([a, b, c]) => (x - a) ** 2 + (y - b) ** 2 > ((r + c) * 1.12) ** 2)) { done.push([x, y, r]); const o = new THREE.Mesh(dg, drop), h = new THREE.Mesh(dg, shade); o.position.set(x, y, z(x, y) + r * .12); o.scale.set(r, r * rnd(.9, 1.15), r * .58); h.position.set(x, y - r * .1, z(x, y) + .0004); h.scale.set(r * 1.06, r * 1.12, .0006); s.add(h, o); } }
    const lamps = [...Array(9)].map((_, i) => { const l = new THREE.PointLight(0xff1505, .22, 0, 2); s.add(l); l.i = i; return l; });
    return { scene: s, lens: 58, aperture: .007, bloom: .35, focus: () => .86, set(f) { for (const l of lamps) l.position.set((l.i - 4) * .3, mix(-.25, 1.05, f / 40), .3); }, cam(f) { const t = f / 40; return [V(mix(-.08, .08, t), mix(-.95, -.8, t), mix(.42, .5, t)), V(.02 * (1 - t), -.12, 0), mix(.12, .02, t)]; } };
  },
  brake() {
    const s = new THREE.Scene(), m = M(), d = disc(m), hot = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); s.environment = studio([[[-.5, .6, .8], .6, 5, [1, 1, 1], 10], [[.7, -.3, .6], 4, .5, [1, .85, .75], 9], [[-.2, -1, .4], 5, .4, [.7, .82, 1], 8], [[0, .2, 1], 2.4, .3, [1, 1, 1], 6]], .01);
    const hg = new THREE.RingGeometry(.128, .19, 128, 12), hp = hg.attributes.position, hc = []; for (let i = 0; i < hp.count; i++) { const r = Math.hypot(hp.getX(i), hp.getY(i)), k = exp(-(((r - .167) / .017) ** 2)); hc.push(k, k * k * .16, k ** 4 * .02); } hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); hot.vertexColors = true; s.add(d, at(new THREE.Mesh(hg, hot), 0, 0, .0125));
    const a0 = .55, c = new THREE.Shape(); c.absarc(0, 0, .212, a0 - .5, a0 + .5, false); c.absarc(0, 0, .134, a0 + .44, a0 - .44, true); c.closePath(); const cal = plate(c, .088, m.red, .008); cal.position.z = .008; s.add(cal);
    for (const k of [-1, 1]) s.add(at(cyl(.011, .02, m.steel, 6), .174 * cos(a0 + k * .36), .174 * sin(a0 + k * .36), .066)); s.add(at(box(.05, .012, .006, m.dark, .002), .176 * cos(a0), .176 * sin(a0), .062, 0, 0, a0 + pi / 2));
    const ember = new THREE.PointLight(0xff3a08, 0, 1, 2); ember.position.set(-.02, .16, .07); s.add(ember);
    const sm = glow([1, .4, .08], 9), sg = new THREE.CylinderGeometry(.0007, .0004, 1, 6).rotateX(pi / 2), sp = [...Array(170)].map(() => { const o = new THREE.Mesh(sg, sm); s.add(o); return { o, b: rnd(1, 36), r: rnd(.15, .187), v: rnd(.55, 1.6), vz: rnd(-.25, .5), k: a0 + .5 + rnd(-.03, .03), sp: rnd(-.28, .28) }; });
    return { scene: s, lens: 40, aperture: .0035, bloom: .6, focus: () => .43,
      set(f) { d.rotation.z = f * .42; const h = smooth((f - 3) / 26); hot.color.setScalar(h * 2.4); ember.intensity = h * .12; for (const p of sp) { const q = (f - p.b) / 30, on = q > 0 && q < .5; p.o.visible = on; if (!on) continue; const v = V(-sin(p.k + p.sp), cos(p.k + p.sp), p.vz).normalize().multiplyScalar(p.v); p.o.position.set(p.r * cos(p.k), p.r * sin(p.k), .02).addScaledVector(v, q); p.o.position.y -= 1.1 * q * q; v.y -= 2.2 * q; p.o.lookAt(p.o.position.clone().add(v)); p.o.scale.set(1, 1, .035 * p.v * (1 - q / .5) + .001); } },
      cam(f) { const t = f / 40; return [V(mix(.24, .1, t), mix(-.3, -.2, t), mix(.3, .37, t)), V(.055, .075, .01), mix(-.35, -.15, t)]; } };
  },
  engine() {
    const s = new THREE.Scene(), m = M(); s.environment = studio([[[-.8, -.8, .6], .6, 6, [1, 1, 1], 11], [[.9, -.7, .1], .5, 6, [1, .22, .1], 11], [[0, -.5, -1], 5, .4, [.7, .82, 1], 6], [[.15, -1, .1], .25, 6, [1, 1, 1], 6]], .01);
    const ps = [0, 1, 2, 3].map(k => { const x = (k - 1.5) * .17, o = piston(m), web = cyl(.085, .035, m.steel), pin = at(cyl(.02, .07, m.steel), 0, 0, 0, 0, pi / 2), fm = glow([1, .2, .03], 0), l = new THREE.PointLight(0xff5a18, 0, .6, 2);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.066, .066, .36, 64, 1, true, pi / 2, pi), m.dark); at(c, x, 0, .02, -pi / 2, 0, 0); c.rotation.set(pi / 2, 0, 0); const e1 = at(box(.01, .02, .36, m.steel, .003), x - .071, 0, .02), e2 = at(box(.01, .02, .36, m.steel, .003), x + .071, 0, .02);
      const b = at(new THREE.Mesh(new THREE.SphereGeometry(.05, 32, 16), fm), x, .01, .19); b.scale.z = .22; l.position.set(x, -.03, .17); s.add(c, e1, e2, o, web, pin, b, l); return { k, x, o, web, pin, fm, l, ph: k % 3 ? pi : 0 }; });
    s.add(at(cyl(.03, .9, m.dark), 0, 0, -.33, 0, pi / 2), at(box(.78, .2, .05, m.steel, .012), 0, .03, .228)); for (let k = 0; k < 5; k++) s.add(at(cyl(.012, .02, m.dark, 6), (k - 2) * .17, -.075, .228, pi / 2));
    return { scene: s, lens: 34, aperture: .004, bloom: .6, focus: () => .74,
      set(f) { const w = f * 2 * pi / 20; for (const p of ps) { const z = .055 * cos(w + p.ph); p.o.position.set(p.x, 0, .11 + z); p.web.position.set(p.x + .045, 0, -.33); p.web.rotation.set(0, pi / 2, 0); p.web.position.y = .025 * sin(w + p.ph); p.web.position.z += .025 * cos(w + p.ph); p.pin.position.set(p.x, 0, -.11 + z); const c = (f - (p.k % 3 ? 10 : 0)) / 20, q = c - Math.floor(c), e = exp(-q * 9) * ((Math.floor(c) + (p.k >> 1)) % 2 ? .25 : 1); p.fm.color.setRGB(7 * e, 1.5 * e, .22 * e); p.l.intensity = .5 * e; } },
      cam(f) { const t = f / 40; return [V(mix(-.42, -.12, t), mix(-.62, -.78, t), mix(.12, .06, t)), V(mix(-.09, 0, t), 0, .01), mix(.22, 0, t)]; } };
  },
};

// ---------- camera, accumulation, grade
let acc, tmp, quad, qs, qc, sumM, outM, blurM, b1, b2, camera, mirror, cur = {}, fl;
const full = (m, t) => { quad.material = m; R.setRenderTarget(t); R.render(qs, qc); };
const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
window.init = (w, h) => {
  W = w; H = h; R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(W, H); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping; document.body.append(R.domElement); R.autoClear = false;
  const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, ...o }); acc = rt(W, H, { type: THREE.FloatType, depthBuffer: false }); tmp = rt(W, H); mirror = rt(W >> 1, H >> 1); b1 = rt(W >> 2, H >> 2); b2 = rt(W >> 2, H >> 2);
  qs = new THREE.Scene(); qc = new THREE.Camera(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad); const sm = (f, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;' + f, uniforms, depthTest: false, depthWrite: false, ...o });
  sumM = sm('uniform sampler2D a;uniform float k;void main(){gl_FragColor=vec4(min(texture2D(a,u).rgb,vec3(14.))*k,1.);}', { a: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  blurM = sm('uniform sampler2D a;uniform vec2 d;uniform float c;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-14;i<=14;i++){float g=exp(-float(i*i)/70.);vec3 q=texture2D(a,u+d*float(i)).rgb;s+=(c>0.?max(q-vec3(.8),0.):q)*g;w+=g;}gl_FragColor=vec4(s/w,1.);}', { a: { value: null }, d: { value: new THREE.Vector2() }, c: { value: 0 } });
  outM = sm(`uniform sampler2D a,b;uniform float k,flat_;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec3 c=texture2D(a,u).rgb;vec3 l=c+texture2D(b,u).rgb*k;vec3 t=aces(l*.92);t=mix(pow(t,vec3(1./2.2)),pow(clamp(c,0.,1.),vec3(1./2.2)),flat_);vec2 p=u-.5;t*=1.-.42*dot(p,p)*(1.-flat_);t+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.;gl_FragColor=vec4(t,1.);}`, { a: { value: null }, b: { value: null }, k: { value: .4 }, flat_: { value: 0 } });
  camera = new THREE.PerspectiveCamera(50, W / H, .01, 400);
};
const place = (c, [p, t, roll], ox, oy, focus) => { c.up.set(0, 0, 1); c.position.copy(p); c.lookAt(t); c.rotateZ(roll); if (ox || oy) { const d = c.getWorldDirection(V(0, 0, 0)), F = c.position.clone().addScaledVector(d, focus), q = c.quaternion.clone(), x = V(1, 0, 0).applyQuaternion(q), y = V(0, 1, 0).applyQuaternion(q); c.position.addScaledVector(x, ox).addScaledVector(y, oy); c.up.copy(y); c.lookAt(F); } c.updateMatrixWorld(); };
window.render = (name, f, N = 12) => {
  if (cur.name !== name) { seed = 7; cur = shots[name](); cur.name = name;
    if (cur.floor) { fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ transparent: false, uniforms: { m: { value: mirror.texture }, px: { value: new THREE.Vector2(1 / W, 1 / H) } }, vertexShader: 'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D m;uniform vec2 px;varying vec3 w;void main(){vec2 s=gl_FragCoord.xy*px;vec3 c=vec3(0.);float n=0.;for(int i=0;i<16;i++){float a=float(i)*2.4,r=sqrt(float(i)+.5)*.0026;c+=min(texture2D(m,s+vec2(cos(a)*r,sin(a)*r*1.4)).rgb,vec3(4.));n+=1.;}float d=length(w.xy*vec2(.8,1.));vec3 v=normalize(cameraPosition-w);float fr=.13+.6*pow(1.-max(v.z,0.),3.);float pool=exp(-d*d*.09);gl_FragColor=vec4(c/n*fr+vec3(.028,.029,.034)*pool,1.);}' })); cur.scene.add(fl); } }
  camera.fov = 2 * Math.atan(18 / cur.lens) * 180 / pi; camera.updateProjectionMatrix();
  R.setRenderTarget(acc); R.setClearColor(0, 1); R.clear(); sumM.uniforms.k.value = 1 / N;
  for (let i = 0; i < N; i++) {
    const t = f + .38 * ((i + .5) / N - .5), a = i * 2.39996, r = Math.sqrt((i + .5) / N) * cur.aperture; cur.set(t); const c = cur.cam(t), fo = cur.focus(t);
    place(camera, c, r * cos(a), r * sin(a), fo); camera.setViewOffset(W, H, (i * .618 % 1) - .5, (i * .382 % 1) - .5, W, H);
    if (cur.floor) { fl.visible = false; const vm = camera.matrixWorldInverse.clone(); cur.scene.scale.z = 1; const S = new THREE.Matrix4().makeScale(1, 1, -1); camera.matrixAutoUpdate = false; const mw = camera.matrixWorld.clone(); const cm = camera.clone(); cm.matrixAutoUpdate = false; cm.matrixWorldAutoUpdate = false; cm.matrixWorld.copy(S).multiply(mw); cm.matrixWorldInverse.copy(cm.matrixWorld).invert(); cm.projectionMatrix.copy(camera.projectionMatrix); R.setRenderTarget(mirror); R.clear(); R.render(cur.scene, cm); R.shadowMap.autoUpdate = false; camera.matrixAutoUpdate = true; fl.visible = true; }
    R.setRenderTarget(tmp); R.setClearColor(0, 1); R.clear(); R.render(cur.scene, camera); R.shadowMap.autoUpdate = true;
    sumM.uniforms.a.value = tmp.texture; full(sumM, acc);
  }
  const bl = (s, d, x, y, c) => { blurM.uniforms.a.value = s.texture; blurM.uniforms.d.value.set(x, y); blurM.uniforms.c.value = c; full(blurM, d); };
  bl(acc, b1, 1.3 / (W >> 2), 0, 1); bl(b1, b2, 0, 1.3 / (H >> 2), 0); bl(b2, b1, 3 / (W >> 2), 0, 0); bl(b1, b2, 0, 3 / (H >> 2), 0);
  outM.uniforms.a.value = acc.texture; outM.uniforms.b.value = b2.texture; outM.uniforms.k.value = cur.bloom; outM.uniforms.flat_.value = name === 'tube' ? 1 - smooth((f - 8) / 24) : 0; full(outM, null);
  return R.domElement.toDataURL('image/jpeg', .95);
};
window.LEN = LEN;
