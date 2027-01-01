// A small film renderer on three.js. A film gives { scene, set(t), cam(t) -> { p, g, roll, lens, focus, ap, shift, shiftX }, hud?(camera, t) for pictures inside the picture, bloom, fade(t), tilt? }: tilt blurs the top and bottom of the picture, like a photographed miniature; keep = [x, y, half width, half height] stays sharp.
// Every frame averages several passes at slightly different moments, lens positions and light positions: motion blur, depth of field, soft shadows and clean edges.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), pi = Math.PI, { sin, cos, max, min, exp, abs } = Math;
const cl = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = x => (x = cl(x)) * x * (3 - 2 * x);
const eio = x => (x = cl(x)) < .5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2;
let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
let W, H, R;

// ---------- studio: strips of light on black, seen only in reflections
function studio(strips, fill = .012) {
  const s = new THREE.Scene(); s.background = new THREE.Color(fill, fill, fill * 1.15);
  for (const [dir, w, h, c, p] of strips) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(p), side: 2 })); m.position.copy(V(...dir).normalize().multiplyScalar(6)); m.lookAt(0, 0, 0); s.add(m); }
  const g = new THREE.PMREMGenerator(R), t = g.fromScene(s, .012, .1, 50).texture; g.dispose(); return t;
}
const mat = (c, metalness, roughness, o = {}) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...c), metalness, roughness, side: 2, ...o });
const glow = (c, p) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(p) });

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
const group = (...k) => { const g = new THREE.Group(); if (k.length) g.add(...k); return g; };
const hole = (x, y, r, n = 28) => new THREE.Path().absarc(x, y, r, 0, 2 * pi, true);
const plate = (sh, h, m, b) => { const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 20 }); g.translate(0, 0, -h / 2); return mesh(g, m); };
function gear(r, teeth, h, m, holes = 5) {
  const s = new THREE.Shape(); for (let i = 0; i < teeth; i++) for (const [d, q] of [[-.32, .9], [-.17, 1.06], [.17, 1.06], [.32, .9]]) { const a = 2 * pi * (i + d) / teeth; s[i || d > -.3 ? 'lineTo' : 'moveTo'](r * q * cos(a), r * q * sin(a)); }
  s.closePath(); s.holes.push(hole(0, 0, r * .16)); for (let k = 0; k < holes; k++) s.holes.push(hole(r * .52 * cos(2 * pi * k / holes), r * .52 * sin(2 * pi * k / holes), r * .2)); return plate(s, h, m, r * .018);
}
const pipe = (pts, r, m, closed = false) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), closed), 120, r, 12, closed), m);

// ---------- camera, accumulation, grade
let acc, tmp, quad, qs, qc, sumM, outM, blurM, b1, b2, t1, t2, camera;
const full = (m, t) => { quad.material = m; R.setRenderTarget(t); R.render(qs, qc); };
const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const init = (w, h) => {
  W = w; H = h; R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(W, H); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping; document.body.append(R.domElement); R.autoClear = false;
  const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, ...o }); acc = rt(W, H, { type: THREE.FloatType, depthBuffer: false }); tmp = rt(W, H); b1 = rt(W >> 2, H >> 2); b2 = rt(W >> 2, H >> 2); t1 = rt(W >> 1, H >> 1); t2 = rt(W >> 1, H >> 1);
  qs = new THREE.Scene(); qc = new THREE.Camera(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad); const sm = (f, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;' + f, uniforms, depthTest: false, depthWrite: false, ...o });
  sumM = sm('uniform sampler2D a;uniform float k;void main(){gl_FragColor=vec4(min(texture2D(a,u).rgb,vec3(14.))*k,1.);}', { a: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  blurM = sm('uniform sampler2D a;uniform vec2 d;uniform float c;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-14;i<=14;i++){float g=exp(-float(i*i)/70.);vec3 q=texture2D(a,u+d*float(i)).rgb;s+=(c>0.?max(q-vec3(.8),0.):q)*g;w+=g;}gl_FragColor=vec4(s/w,1.);}', { a: { value: null }, d: { value: new THREE.Vector2() }, c: { value: 0 } });
  outM = sm(`uniform sampler2D a,b,e;uniform float k,fade,tilt,vg;uniform vec4 keep;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec3 c=texture2D(a,u).rgb;if(tilt>0.)c=mix(c,texture2D(e,u).rgb,tilt*smoothstep(.16,.46,abs(u.y-.52))*max(smoothstep(-.002,.002,abs(u.x-keep.x)-keep.z),smoothstep(-.0012,.0012,abs(u.y-keep.y)-keep.w)));vec3 l=c+texture2D(b,u).rgb*k;vec3 t=pow(aces(l*.92),vec3(1./2.2));vec2 p=u-.5;t*=1.-vg*dot(p,p);t=mix(vec3(0.),t,fade);t+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.;gl_FragColor=vec4(t,1.);}`, { a: { value: null }, b: { value: null }, k: { value: .4 }, vg: { value: .5 }, fade: { value: 1 }, e: { value: null }, tilt: { value: 0 }, keep: { value: new THREE.Vector4() } });
  camera = new THREE.PerspectiveCamera(50, W / H, .01, 400);
};
const place = (c, [p, t, roll], ox, oy, focus) => { c.up.set(0, 0, 1); c.position.copy(p); c.lookAt(t); c.rotateZ(roll); if (ox || oy) { const d = c.getWorldDirection(V(0, 0, 0)), F = c.position.clone().addScaledVector(d, focus), q = c.quaternion.clone(), x = V(1, 0, 0).applyQuaternion(q), y = V(0, 1, 0).applyQuaternion(q); c.position.addScaledVector(x, ox).addScaledVector(y, oy); c.up.copy(y); c.lookAt(F); } c.updateMatrixWorld(); };

const frame = (film, t, dt, N, raw) => {
  R.setRenderTarget(acc); R.setClearColor(0, 1); R.clear(); sumM.uniforms.k.value = 1 / N;
  for (let i = 0; i < N; i++) {
    const s = t + dt * (film.shutter ?? .5) * ((i + .5) / N - .5), a = i * 2.39996, q = Math.sqrt((i + .5) / N), c = film.cam(s); film.set(s, cos(a) * q, sin(a) * q);
    camera.fov = 2 * Math.atan(18 / c.lens) * 180 / pi; camera.updateProjectionMatrix();
    place(camera, [c.p, c.g, c.roll || 0], q * c.ap * cos(a), q * c.ap * sin(a), c.focus); camera.setViewOffset(W, H, (i * .618 % 1) - .5 + (c.shiftX || 0) * W, (i * .382 % 1) - .5 + (c.shift || 0) * H, W, H); film.hud?.(camera, s);
    R.setRenderTarget(tmp); R.setClearColor(0, 1); R.clear(); R.render(film.scene, camera); sumM.uniforms.a.value = tmp.texture; full(sumM, acc);
  }
  const bl = (s, d, x, y, c) => { blurM.uniforms.a.value = s.texture; blurM.uniforms.d.value.set(x, y); blurM.uniforms.c.value = c; full(blurM, d); };
  bl(acc, b1, 1.3 / (W >> 2), 0, 1); bl(b1, b2, 0, 1.3 / (H >> 2), 0); bl(b2, b1, 3 / (W >> 2), 0, 0); bl(b1, b2, 0, 3 / (H >> 2), 0);
  const tl = film.tilt || 0; if (tl) { bl(acc, t1, .42 / (W >> 1), 0, 0); bl(t1, t2, 0, .42 / (H >> 1), 0); } outM.uniforms.e.value = t2.texture; outM.uniforms.tilt.value = tl; if (film.keep) outM.uniforms.keep.value.set(...film.keep);
  outM.uniforms.a.value = acc.texture; outM.uniforms.b.value = b2.texture; outM.uniforms.k.value = film.bloom; outM.uniforms.vg.value = film.vignette ?? .5; outM.uniforms.fade.value = film.fade(t); full(outM, null);
  return raw ? R.domElement : R.domElement.toDataURL('image/jpeg', .95);
};
// extruded text from glyphs.json: standing up, facing -Y, centred, `h` em high
const text = (glyphs, str, h, depth, face, side, bevel = .018) => {
  const { w, g } = glyphs[str], geos = new THREE.Group();
  for (const ops of g) { const sp = new THREE.ShapePath(); for (const [o, ...v] of ops) { if (o === 'M') sp.moveTo(...v); else if (o === 'L') sp.lineTo(...v); else if (o === 'Q') sp.quadraticCurveTo(...v); else if (o === 'C') sp.bezierCurveTo(...v); }
    if (!sp.subPaths.length) continue; const e = new THREE.ExtrudeGeometry(sp.toShapes(false), { depth: depth / h, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .7, bevelSegments: 2, curveSegments: 7 }); const m = new THREE.Mesh(e, [face, side]); m.castShadow = m.receiveShadow = true; geos.add(m); }
  geos.position.set(-w * h / 2, 0, -.36 * h); geos.scale.setScalar(h); const inner = new THREE.Group(); inner.rotation.x = pi / 2; geos.rotation.set(0, 0, 0); const o = new THREE.Group(); geos.position.set(-w * h / 2, -.36 * h, 0); inner.add(geos); o.add(inner); o.userData.w = w * h; return o;
};
// one mesh per material, for things that move as a whole
const bake = g => { g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), out = new THREE.Group(); g.traverse(m => { if (!m.isMesh) return; let q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); const mats = Array.isArray(m.material) ? m.material : [m.material], gr = Array.isArray(m.material) ? m.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }]; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); q.applyMatrix4(inv.clone().multiply(m.matrixWorld)); if (m.matrixWorld.determinant() < 0) { const p = q.attributes; for (const a of [p.position, p.normal]) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < 3; c++) { const x = a.array[(i + 1) * 3 + c]; a.array[(i + 1) * 3 + c] = a.array[(i + 2) * 3 + c]; a.array[(i + 2) * 3 + c] = x; } }
  for (const { start, count, materialIndex } of gr) { const n = Math.min(count, q.attributes.position.count - start), z = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) z.setAttribute(k, new THREE.BufferAttribute(q.attributes[k].array.slice(start * 3, (start + n) * 3), 3)); const mt = mats[materialIndex]; by.has(mt) || by.set(mt, []); by.get(mt).push(z); } });
  for (const [m, gs] of by) out.add(mesh(mergeGeometries(gs), m)); return out; };
const env = (strips, fill) => studio(strips, fill), reseed = n => { seed = n; }, renderer = () => R;
export { THREE, bake, V, pi, sin, cos, max, min, exp, abs, cl, mix, smooth, eio, rnd, reseed, env, mat, glow, mesh, lathe, cyl, ring, box, at, group, hole, plate, gear, pipe, text, init, frame, renderer };
