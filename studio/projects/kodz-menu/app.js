// The menu: product photos wrapped on real 3D cups, or given depth, on a stage you swipe, spin and tilt.
import * as THREE from 'three';
import { items, cats, whatsapp, riyal } from 'client/menu.js';
import pics from 'client/pics.json';

const $ = s => document.querySelector(s), { sin, cos, PI, min, max, abs, exp } = Math, N = items.length;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = cl(t), t * t * (3 - 2 * t));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, screenMode = location.hash === '#screen', manual = location.hash === '#capture';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
if (screenMode) document.body.classList.add('screen');
$('#riyal').textContent = riyal;

// ---- stage
const GL = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, preserveDrawingBuffer: manual }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .1, 60);
GL.setPixelRatio(min(2, devicePixelRatio || 1));
const loader = new THREE.TextureLoader(), tex = (src, done) => { const t = loader.load(src, done); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = GL.capabilities.getMaxAnisotropy(); return t; };
const paint = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const soft = rgb => paint(256, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(${rgb},${(1 - i / 10) ** 2 * (1 + i / 5)})`); g.fillStyle = r; g.fillRect(0, 0, n, n); });
const shadeT = soft('70,110,52'), steamT = soft('255,255,255');
const fade = paint(64, (g, n) => { const r = g.createLinearGradient(0, 0, 0, n); r.addColorStop(.35, '#000'); r.addColorStop(1, '#fff'); g.fillStyle = r; g.fillRect(0, 0, n, n); }), flat = (o, x = {}) => new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, ...o, ...x });

// a surface of revolution whose front half carries the photo, and whose hidden back mirrors it
const cup = (p, ready) => {
  const e = Math.asin(p.ry / p.rx), H = (p.by - p.cy) / cos(e), n = p.r.length, C = 72, pos = [], uv = [], ix = [];
  for (let i = 0; i < n; i++) for (let j = 0; j <= C; j++) { const a = j / C * 2 * PI - PI, r = p.r[i], f = abs(a) > PI / 2 ? Math.sign(a) * PI - a : a; pos.push(r * sin(a), H * (.5 - i / (n - 1)), r * cos(a)); uv.push(.5 + f / PI, 1 - i / (n - 1)); if (i && j < C) { const k = i * (C + 1) + j, u = k - C - 1; ix.push(u, k, u + 1, u + 1, k, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const side = tex(p.side, ready), top = tex(p.top, ready), spin = new THREE.Group(), wall = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: side, toneMapped: false })), lid = new THREE.Mesh(new THREE.CircleGeometry(p.rx, 96), new THREE.MeshBasicMaterial({ map: top, toneMapped: false }));
  lid.rotation.x = -PI / 2; lid.position.y = H / 2 + .0005; spin.add(wall, lid);
  const ghost = new THREE.Mesh(g, flat({ map: side, alphaMap: fade, opacity: .24, side: THREE.BackSide, depthWrite: false })); ghost.scale.y = -1; ghost.position.y = -H; ghost.renderOrder = -2; spin.add(ghost);
  const node = new THREE.Group(), sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat({ map: shadeT, opacity: .8, depthWrite: false })); sh.rotation.x = -PI / 2; sh.scale.set(p.rb * 4.6, p.rb * 3, 1); sh.position.set(p.rb * .75, -H / 2 - .001, -p.rb * .1); sh.renderOrder = -1; node.add(spin, sh);
  return { node, spin, e, tall: p.by + p.rby - p.cy + p.ry, wide: 2 * p.rx, H, top: H / 2, r: p.rx, yaw: 1.0, lo: e - .32, hi: 1.12 };
};
// everything else: the cut-out photo on a sheet pushed out by its depth
const relief = (p, ready) => {
  const n = p.n, z = Uint8Array.from(atob(p.z), c => c.charCodeAt(0)), g = new THREE.PlaneGeometry(p.w, p.h, n - 1, n - 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, (z[i] / 255 - .5) * p.deep);
  const spin = new THREE.Group(); spin.add(new THREE.Mesh(g, flat({ map: tex(p.img, ready), alphaTest: .35, side: 2 })));
  const node = new THREE.Group(), sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat({ map: shadeT, opacity: .75, depthWrite: false })); sh.scale.set(p.w * 1.5, p.h * .62, 1); sh.position.set(p.w * .05, -p.h * .36, -p.deep * .6); sh.renderOrder = -1; node.add(sh, spin);
  return { node, spin, e: 0, tall: p.h, wide: p.w, H: p.h, top: p.h / 2, r: p.w / 3, yaw: .42, lo: -.22, hi: .3, flat: true };
};
const live = new Map(), steam = [];
const get = i => {
  if (live.has(i)) return live.get(i);
  const it = items[i], p = pics[it.pic || it.id], m = (p.side ? cup : relief)(p, () => { m.got++; }), root = new THREE.Group(); root.add(m.node); scene.add(root);
  // small cups stay smaller, but every item fills its stage
  m.s = min(2.5 / (m.tall ** .55 * .75 ** .45), 2.05 / m.wide); Object.assign(m, { root, got: 0, need: p.side ? 2 : 1, born: null });
  if (it.hot) m.steam = [0, 1, 2, 3].map(j => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamT, transparent: true, depthWrite: false, depthTest: false })); s.renderOrder = 5; m.node.add(s); return s; });
  live.set(i, m); return m;
};
const drop = i => { const m = live.get(i); scene.remove(m.root); m.root.traverse(o => { o.geometry?.dispose(); if (o.material) { if (o.material.map && o.material.map !== shadeT && o.material.map !== steamT) o.material.map.dispose(); o.material.dispose(); } }); live.delete(i); };

// ---- page
const swipe = $('#swipe'), names = $('#names'), first = c => items.findIndex(i => i.cat === c), ar = (s, n) => esc(s) + (n || '');
swipe.innerHTML = items.map(i => `<button aria-label="${esc(i.name)}، ${i.price} ريال. اضغط تلفّه"></button>`).join('');
names.innerHTML = items.map(i => `<b>${esc(i.name)}</b>`).join('');
$('#tabs').innerHTML = cats.map(c => `<button data-c="${c.id}">${esc(c.name)}</button>`).join('');
const thumb = i => pics[i.pic || i.id].thumb, money = n => `<span dir="ltr" style="white-space:nowrap"><span class="r">${riyal}</span> ${n}</span>`;
$('#list').innerHTML = cats.map(c => `<h2>${esc(c.name)}</h2><div class="grid">${items.map((i, k) => i.cat === c.id ? `<button data-i="${k}"><img alt="" loading="lazy" src="${thumb(i)}">${esc(i.name)}${money(i.price)}</button>` : '').join('')}</div>`).join('');
const nameEls = [...names.children]; let W, Hh, wide, zone, px, cur = -1, pos = 0, vel = 0, look = 0, looking = false, yaw = 0, pitch = 0, yawV = 0, T = 0, last = 0, fly = null, auto = 0;
const chosen = items.map(() => 0), go = (i, smooth = true) => { i = cl(i, 0, N - 1); swipe.scrollTo({ left: -i * swipe.clientWidth, behavior: smooth && !calm ? 'smooth' : 'instant' }); };
const size = () => {
  W = innerWidth; Hh = innerHeight; wide = W >= 860; GL.setSize(W, Hh, false); cam.aspect = W / Hh;
  const top = $('#tabs').getBoundingClientRect().bottom || 20, bottom = wide ? Hh - 30 : Hh - $('#panel').offsetHeight, room = bottom - top, x0 = wide ? 440 : 0;
  nameEls.forEach(b => { b.style.fontSize = '100px'; b.style.width = 'max-content'; const w = b.offsetWidth; b.style.width = ''; b.fs = min((W - x0 - 32) / w * 100, room * .24, 190); b.style.fontSize = b.fs + 'px'; });
  zone = { top, bottom, room, x: (x0 + W) / 2, nameTop: top + room * .035 }; $('#tip').style.top = bottom - 34 + 'px'; $('#tip').style.transform = `translateX(${x0 / 2}px)`;
  for (const [id, x] of [['#next', x0 + 24], ['#prev', W - 72]]) { $(id).style.left = x + 'px'; $(id).style.top = top + room / 2 + 'px'; }
};
const show = i => {
  const it = items[i]; cur = i; $('#en').innerHTML = `${esc(it.en)}<small>${it.cal ? it.cal + ' سعرة' : ''}</small>`;
  const v = it.variants; $('#pick').innerHTML = v ? v.map((x, k) => `<button data-k="${k}" aria-pressed="${k === chosen[i]}">${esc(x.name)}</button>`).join('') : ''; $('#price').textContent = v ? v[chosen[i]].price : it.price;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.c === it.cat)); if (zone) size();
};
const setLook = on => { if (on === looking) return; looking = on; document.body.classList.toggle('look', on); if (on) { yaw = yawV = 0; pitch = get(cur).flat ? 0 : .3; $('#tip').style.opacity = 0; } else go(cur, false); };

// ---- order
let order = []; try { order = JSON.parse(localStorage.getItem('order:' + document.title)) || []; } catch {}
order = order.filter(o => items.some(i => i.id === o.id));
const lineOf = o => { const i = items.find(x => x.id === o.id), v = i.variants?.[o.k]; return { i, name: i.name + (o.k ? ` (${v.name})` : ''), price: v ? v.price : i.price }; };
const drawOrder = () => {
  const n = order.reduce((a, o) => a + o.q, 0), sum = order.reduce((a, o) => a + o.q * lineOf(o).price, 0); $('#bag').textContent = n ? `طلبك (${n})` : 'طلبك'; $('#pay').style.display = n ? 'grid' : 'none';
  $('#lines').innerHTML = n ? order.map((o, j) => { const l = lineOf(o); return `<div class="line"><img alt="" src="${thumb(l.i)}"><p>${esc(l.name)}${money(l.price * o.q)}</p><div class="qty"><button data-j="${j}" data-d="1" aria-label="زيد">+</button><b>${o.q}</b><button data-j="${j}" data-d="-1" aria-label="نقّص">−</button></div></div>`; }).join('') : '<p>ما اخترت شي للحين. قلّب المنيو وأضف اللي يعجبك.</p>';
  $('#total').innerHTML = money(sum); const text = ['طلب جديد:', ...order.map(o => `${o.q} × ${lineOf(o).name}`), `المجموع: ${sum} ريال`].join('\n'); $('#send').href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`; $('#copy').onclick = () => navigator.clipboard?.writeText(text).then(() => { $('#copy').textContent = 'انتسخ'; setTimeout(() => $('#copy').textContent = 'نسخ', 1500); }, () => {});
  try { localStorage.setItem('order:' + document.title, JSON.stringify(order)); } catch {}
};
const add = () => { const id = items[cur].id, k = chosen[cur], o = order.find(o => o.id === id && o.k === k); o ? o.q++ : order.push({ id, k, q: 1 }); fly = { i: cur, t: T }; drawOrder(); };

// ---- drawing one moment
const v3 = new THREE.Vector3(), place = (x, y) => { const k = 2 * cam.position.z * Math.tan(cam.fov * PI / 360) / Hh; return [(x - W / 2) * k, (Hh / 2 - y) * k]; };
const draw = (t, dt) => {
  T = t; look += ((looking ? 1 : 0) - look) * (1 - exp(-dt * 7)); vel *= exp(-dt * 6);
  if (looking && !drag) { yaw += yawV * dt; yawV *= exp(-dt * 3); }
  // the free zone between the tabs and the panel holds 3 units, or 2.3 when looking close over the whole page
  const h = mix(zone.room * .98, min(Hh * .8, W * 1.5), look), units = mix(3.25, 2.95, look); px = min(h / units, W * mix(.36, .42, look)); cam.position.z = Hh / px / 2 / Math.tan(cam.fov * PI / 360); cam.updateProjectionMatrix();
  const [cx, cy] = place(mix(zone.x, W / 2, look), mix(zone.top + zone.room * .585, Hh * .5, look)), gap = max(W / px * .74, 2.2), near = Math.round(pos);
  for (let i = max(0, near - 2); i <= min(N - 1, near + 2); i++) get(i); for (const i of [...live.keys()]) if (abs(i - near) > 4) drop(i);
  for (const [i, m] of live) {
    const d = i - pos, a = abs(d); m.root.visible = m.got >= m.need && a < 1.6 && (look < .02 || i === cur); if (!m.root.visible) continue;
    if (m.born === null) m.born = t; const on = i === cur ? look : 0, idle = calm ? 0 : sin(t * .9) * (m.flat ? .13 : .2) * (1 - on) * cl(1 - a * 2), pull = m.yaw * Math.tanh((yaw) / m.yaw), roll = m.flat ? -.35 * Math.tanh(d * 1.4) : -d * 1.5;
    let s = m.s * mix(1, .72, ease(a)) * mix(.8, 1, calm || manual ? 1 : 1 - (1 - cl((t - m.born) / .35)) ** 3), x = cx - d * gap, y = cy + a * a * .12, z = -a * 1.2, extra = 0;
    if (fly && fly.i === i) { const u = (t - fly.t) / .55; if (u < 1) { const b = $('#bag').getBoundingClientRect(), [bx, by] = place(b.x + b.width / 2, b.y + b.height / 2), k = u * u; x = mix(x, bx, k); y = mix(y, by, k) + sin(u * PI) * .35; s *= 1 - .93 * k; extra = u * 4 * (m.flat ? .1 : 1); } else { const v = u - 1; s *= 1 - exp(-v * 5) * cos(v * 13); if (v > 2.5) fly = null; } }
    const lean = calm ? 0 : cl(vel * .05, -.16, .16) * (1 - on);
    m.root.position.set(x, y, z); m.root.scale.setScalar(max(.001, s)); m.root.rotation.z = lean;
    m.spin.rotation.y = roll * (1 - on) + idle + (i === cur ? pull * on : 0) + extra;
    m.node.rotation.x = m.e + (i === cur ? cl(pitch, m.lo - m.e, m.hi - m.e) * on : 0);
    if (m.steam) m.steam.forEach((q, j) => { const u = (t * .22 + j / 4) % 1; q.position.set(sin(t * .8 + j * 2.1 + u * 3) * m.r * .22, m.top + u * m.r * 1.25 * mix(1, .4, on), 0); q.scale.setScalar(m.r * (.7 + u * 1.1)); q.material.opacity = calm ? 0 : .17 * sin(PI * u) * (1 - a); });
  }
  nameEls.forEach((b, i) => { const d = i - pos, on = abs(d) < 1.05; b.style.visibility = on ? '' : 'hidden'; if (on) { b.style.top = zone.nameTop + 'px'; b.style.transform = `translateX(${(zone.x - W / 2) - d * W * 1.05}px) translateY(${-look * Hh * .5}px)`; b.style.opacity = 1 - look; } });
  GL.render(scene, cam);
};

// ---- input
const read = () => { const p = -swipe.scrollLeft / swipe.clientWidth; vel += (p - pos) * 9; pos = p; const i = cl(Math.round(p), 0, N - 1); if (i !== cur) show(i); };
swipe.addEventListener('scroll', () => { if (!looking) { read(); if (abs(pos - start) > .3) $('#tip').style.opacity = 0; } }, { passive: true });
swipe.addEventListener('click', () => setLook(true));
let drag = null, moved = 0; const pad = $('#drag');
pad.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; moved = 0; yawV = 0; pad.setPointerCapture(e.pointerId); });
pad.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, m = get(cur); moved += abs(dx) + abs(dy); yaw = cl(yaw + dx * .009, -m.yaw * 2, m.yaw * 2); yawV = dx * .25; pitch = cl(pitch + dy * .006, m.lo - m.e, m.hi - m.e); drag = { x: e.clientX, y: e.clientY }; });
for (const e of ['pointerup', 'pointercancel']) pad.addEventListener(e, () => { if (drag && moved < 6 && e === 'pointerup') setLook(false); drag = null; });
$('#x').onclick = () => setLook(false); $('#next').onclick = () => go(cur + 1); $('#prev').onclick = () => go(cur - 1); $('#add').onclick = add;
$('#tabs').onclick = e => e.target.dataset.c && go(first(e.target.dataset.c), false);
$('#pick').onclick = e => { const k = e.target.dataset.k; if (k) { chosen[cur] = +k; show(cur); } };
$('#all').onclick = () => $('#menu').showModal(); $('#bag').onclick = () => { drawOrder(); $('#cart').showModal(); };
$('#list').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { $('#menu').close(); go(+b.dataset.i, false); } };
$('#lines').onclick = e => { const { j, d } = e.target.dataset; if (d) { order[j].q += +d; order = order.filter(o => o.q > 0); drawOrder(); } };
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || 'close' in e.target.dataset) d.close(); }));
addEventListener('keydown', e => { if ($('dialog[open]')) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); if (looking) yaw += e.key === 'ArrowLeft' ? -.25 : .25; else go(cur + (e.key === 'ArrowLeft' ? 1 : -1)); } if (e.key === 'Escape') setLook(false); });
addEventListener('resize', () => { size(); go(cur, false); });

const start = max(0, items.findIndex(i => i.start)); pos = start; show(start); size(); drawOrder(); go(start, false);
document.fonts?.ready.then(() => { size(); });
const loop = now => { const dt = min(.05, (now - last) / 1000); last = now; if (!document.hidden && !$('dialog[open]')) { if (screenMode) { auto += dt; if (auto > 5.5) { auto = 0; go((cur + 1) % N); } } draw(now / 1000, dt); } requestAnimationFrame(loop); };
// for filming the page frame by frame
if (manual) { document.body.classList.add('still'); window.stage = { draw, add, setLook, show, at: p => { pos = p; const i = Math.round(p); if (i !== cur) show(i); }, turn: (y, p) => { yaw = y; pitch = p; }, push: v => { vel = v; }, N, cur: () => cur, ready: () => [...live.values()].every(m => m.got >= m.need) }; } else requestAnimationFrame(loop);
