// npm run deck -- <project> <file.json> [--png]
// Turns projects/<project>/<file.json> into a phone-sized PDF next to it (and PNG pages with --png).
// Every reference is named by its id in research/pool.json, so its views, owner and link come from the pool and are never typed by hand.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ROOT, die, project, run } from '../scripts/lib.mjs';
import { ar, chrome, exec, filters, fonts, h, logo } from './look.mjs';

const { values: o, positionals: [name, file] } = parseArgs({ allowPositionals: true, options: { png: { type: 'boolean' } } });
const dir = project(name), src = join(dir, file || '');
if (!file || !existsSync(src)) die(`ما فيه ${file || 'ملف محدد'}`);
let d; try { d = JSON.parse(readFileSync(src, 'utf8')); } catch (e) { die(`${file} فيه خطأ: ${e.message}`); }
const W = 1080, H = 1440, PAD = 64, img = join(dir, 'research/img'), small = join(dir, 'research/small');
mkdirSync(small, { recursive: true });
const poolFile = join(dir, 'research/pool.json'), pool = existsSync(poolFile) ? JSON.parse(readFileSync(poolFile, 'utf8')) : { videos: [], works: [] };
const vids = new Map(pool.videos.map(v => [v.id, v])), works = new Map(pool.works.map(w => [w.cover, w]));

const count = n => ar(n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace(/\.0$/, '')} مليون` : n >= 1e3 ? `${Math.round(n / 1e3)} ألف` : n);
const span = (n, one, two, few, many) => n <= 1 ? one : n === 2 ? two : ar(`${n} ${n <= 10 ? few : many}`);
const ago = x => x < 45 ? span(Math.round(x), 'يوم', 'يومين', 'أيام', 'يوم') : x < 340 ? span(Math.round(x / 30.4), 'شهر', 'شهرين', 'شهور', 'شهر') : span(Math.round(x / 365), 'سنة', 'سنتين', 'سنوات', 'سنة');

// "id", "id:2" for the second frame, or a studio picture's file name; crop is a width/height ratio cut from the middle
const refs = new Map(), missing = [];
function ref(r) {
  const { at, crop, by } = typeof r === 'string' ? { at: r } : r, key = `${at}|${crop || ''}`;
  if (refs.has(key)) return refs.get(key);
  const [id, f] = at.split(':'), v = vids.get(id), w = works.get(at), local = join(dir, at);
  const from = v ? (f ? `${id}-${f}.jpg` : `${id}.jpg`) : w ? at : null, path = from ? join(img, from) : local;
  if (!existsSync(path)) { missing.push(at); return null; }
  const x = { path, out: join(small, `${at.replace(/[^\w-]/g, '_')}${crop ? `_${crop}` : ''}.jpg`), crop,
    url: v?.url || w?.url || '', who: by || (v ? v.by.split('|')[0].trim() || v.title.replace(/\s*#\S+/g, '').slice(0, 30) : w?.name || ''), seen: v && !by ? `${count(v.views)} في ${ago(v.days)}` : '' };
  refs.set(key, x); return x;
}
(function scan(x) { if (!x || typeof x !== 'object') return; if (Array.isArray(x.refs)) x.refs = x.refs.map(ref).filter(Boolean); for (const k in x) if (k !== 'refs') scan(x[k]); })(d);
if (missing.length) die(`مراجع ما لها صورة: ${missing.join('، ')}`);
const list = [...refs.values()]; let i = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (i < list.length) { const r = list[i++];
  if (!existsSync(r.out)) await exec('ffmpeg', ['-v', 'error', '-y', '-i', r.path, '-vf', `${r.crop ? `crop='min(iw,ih*${r.crop})':'min(ih,iw/${r.crop})',` : ''}scale='min(760,iw)':-2`, '-q:v', '4', '-update', '1', r.out]);
  const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', r.out]); const [w, hh] = stdout.trim().split(',').map(Number); r.ratio = w / hh; } }));

// a justified wall: rows keep each picture's own shape, and the number of rows is the one that needs the least cropping
function wall(rs, w, height, gap = 8) {
  if (!rs?.length) return '';
  let best;
  for (let k = 1; k <= Math.min(rs.length, 7); k++) {
    const target = rs.reduce((a, r) => a + r.ratio, 0) / k, rows = [[]]; let sum = 0;
    rs.forEach((r, j) => { const left = rs.length - j, need = k - rows.length; if (rows.at(-1).length && (sum + r.ratio / 2 > target || left === need) && need > 0) { rows.push([]); sum = 0; } rows.at(-1).push(r); sum += r.ratio; });
    const hs = rows.map(x => (w - gap * (x.length - 1)) / x.reduce((a, r) => a + r.ratio, 0)), total = hs.reduce((a, b) => a + b, 0) + gap * (rows.length - 1), off = Math.abs(Math.log(total / height));
    if (!best || off < best.off) best = { rows, hs, off };
  }
  const scale = (height - gap * (best.rows.length - 1)) / best.hs.reduce((a, b) => a + b, 0);
  let n = 0;
  return `<div class="wall" style="gap:${gap}px;height:${height}px">${best.rows.map((r, j) => `<div style="height:${best.hs[j] * scale}px;gap:${gap}px">${r.map(x => { n++; return `<a ${x.url ? `href="${h(x.url)}"` : ''} style="flex:${x.ratio} 1 0;background-image:url('${pathToFileURL(x.out).href}')">${rs.length > 1 ? `<i>${ar(n)}</i>` : ''}</a>`; }).join('')}</div>`).join('')}</div>`;
}
// one line per source, with the numbers of all its pictures
const credits = rs => { if (!rs?.length) return ''; const by = new Map();
  rs.forEach((r, j) => { const k = `${r.who}|${r.seen}`; if (!by.has(k)) by.set(k, { ...r, n: [] }); by.get(k).n.push(ar(j + 1)); });
  return `<p class="cr">${[...by.values()].map(r => `<span><b>${r.n.join('، ')}</b> <bdi>${h(r.who)}</bdi>${r.seen ? ` <em>${r.seen}</em>` : ''}</span>`).join('')}</p>`; };
const vars = p => p ? `--bg:${p.bg};--fg:${p.fg};--a:${p.a};--b:${p.b || p.a}` : '';
const inner = W - PAD * 2;
let no = 0, nth = 0;
const page = (body, o = {}) => { no++; return `<section ${o.id ? `id="${o.id}"` : ''} class="${o.cls || ''}" style="${vars(o.palette)}">${body}<footer>${logo}<span>${h(o.foot || d.title)}</span><span>${ar(no)}</span></footer></section>`; };
const items = (l, cls = '') => `<div class="items ${cls}">${l.map(x => `<div><h3>${h(x.h)}</h3><p>${h(x.p)}</p></div>`).join('')}</div>`;

// pictures under a text or a table, against the foot of the page
const strip = p => p.refs?.length ? `<div style="margin-top:auto;padding-top:24px">${wall(p.refs, inner, p.wall || 300)}</div>` : '';

const kinds = {
  cover: p => page(`${wall(p.refs, W, p.wall || 860, 6)}<div class="cv"><h1>${h(p.title)}</h1><p class="lead">${h(p.text)}</p></div>`, { ...p, cls: 'full' }),
  text: p => page(`<h2>${h(p.title)}</h2>${p.text ? `<p class="lead">${h(p.text)}</p>` : ''}${p.items ? items(p.items, p.cls) : ''}${p.quote ? p.quote.map(q => `<blockquote><h3>${h(q.h)}</h3><p>${h(q.p).replace(/\n/g, '<br>')}</p></blockquote>`).join('') : ''}${strip(p)}${p.note ? `<p class="note">${h(p.note)}</p>` : ''}`, p),
  wall: p => page(`<h2>${h(p.title)}</h2><p class="lead">${h(p.text)}</p>${wall(p.refs, inner, p.wall || 760)}${credits(p.refs)}${p.items ? `<div style="margin-top:34px">${items(p.items, p.cls)}</div>` : ''}`, p),
  table: p => page(`<h2>${h(p.title)}</h2>${p.text ? `<p class="lead">${h(p.text)}</p>` : ''}<table><tr>${p.cols.map(c => `<th>${h(c)}</th>`).join('')}</tr>${p.rows.map(r => `<tr class="${r.pick ? 'pk' : ''}">${(r.cells || r).map(c => `<td>${h(c)}</td>`).join('')}</tr>`).join('')}</table>${p.items ? `<div class="mini">${p.items.map(x => `<p><b>${h(x.h)}</b> ${h(x.p)}</p>`).join('')}</div>` : ''}${strip(p)}${p.note ? `<p class="note">${h(p.note)}</p>` : ''}`, p),
  // one candidate, two pages: the famous style with everything we looked at, then the invented brand that wears it and its films
  option: p => page(`<p class="tag"><b>${p.n}</b>${h(p.type)}</p><h2 class="sn">${h(p.style)}</h2><p class="lead">${h(p.what)}</p>${wall(p.refs, inner, p.wall || 690)}${credits(p.refs)}<div class="why">${p.why.map(x => `<div><h3>${h(x.h)}</h3><p>${h(x.p)}</p></div>`).join('')}</div>`, { palette: p.palette, cls: 'opt2', foot: `الستايل ${p.n}: ${p.style}` })
    + page(`<div class="op"><p class="tag"><b>${p.n}</b>${h(p.sector)}</p><div class="nm" style="font-family:'${p.font}',Alexandria;font-size:${p.size || 300}px">${h(p.name)}</div><p class="lead">${h(p.pitch)}</p>
    <div class="films">${p.films.map((f, j) => `<div><b>${ar(j + 1)}</b><div><h3>${h(f.h)}</h3><p>${h(f.p)}</p></div></div>`).join('')}</div></div>`, { palette: p.palette, id: `o${++nth}`, cls: 'opt', foot: `${p.name.replace(/ـ/g, '')}، براند وهمي` }),
  // before writing for a brand: how its sector advertises today, and what our films do instead
  sector: p => page(`<p class="tag"><b>${p.n}</b>${h(p.sector)}</p><div class="nm sm" style="font-family:'${p.font}',Alexandria">${h(p.name)}</div><h2 class="sn">كيف يعلن القطاع</h2>${wall(p.refs, inner, p.wall || 520)}${credits(p.refs)}<div class="why">${p.why.map(x => `<div><h3>${h(x.h)}</h3><p>${h(x.p)}</p></div>`).join('')}</div>`, { palette: p.palette, cls: 'opt2', foot: `${p.name.replace(/ـ/g, '')}، براند وهمي` }),
  // one film told properly: what we see, who says what, and the trick that makes people ask how it was made
  script: p => page(`${p.title ? `<div class="fh"><b>${p.code}</b><div><h2>${h(p.title)}</h2><p>${h(p.idea)}</p></div></div>` : ''}${p.scenes.map(s => `<div class="sq"><em>${ar(s.at)}-${ar(s.end)}</em><div><h3>${h(s.name)}</h3><p>${h(s.p)}</p>${(s.say || []).map(([who, x]) => `<q class="${who ? 'w' + who : ''}"><i>${h(p.voices[who])}</i>${h(x)}</q>`).join('')}${s.t ? `<u>على الشاشة: ${h(s.t)}</u>` : ''}<p class="tr"><b>الحيلة</b>${h(s.trick)}</p></div>${s.refs?.[0] ? `<a class="sh" style="background-image:url('${pathToFileURL(s.refs[0].out).href}')"></a>` : ''}</div>`).join('')}${strip(p)}${p.note ? `<p class="fn">${h(p.note)}</p>` : ''}`, { ...p, cls: 'scr' }),
  // one film on one page: both versions, second by second, so they can be compared at a glance
  film: p => page(`<div class="fit"><div class="fh"><b>${p.code}</b><div><h2>${h(p.title)}</h2><p>${h(p.idea)}</p></div></div>${p.takes.map((t, k) => `<div class="tk"><h3><b>${'أب'[k]}</b>${h(t.how)}${t.pick ? '<i>ترشيحي</i>' : ''}</h3>${t.scenes.map((s, j) => { const end = t.scenes[j + 1]?.at ?? p.dur, said = (s.v || '').replace(/[«».،؟!:…]/g, ' ').split(/\s+/).filter(Boolean).length;
    if (said > (end - s.at) * 2.6 + 1) console.log(`! ${p.code} ${'أب'[k]} ثانية ${s.at}: ${said} كلمات في ${end - s.at} ثواني`);
    return `<div class="sc"><em>${ar(s.at)}-${ar(end)}</em><p>${h(s.p)}${s.s ? ` <small>صوت: ${h(s.s)}</small>` : ''}${s.v ? `<q>«${h(s.v)}»</q>` : ''}${s.t ? `<u>${h(s.t)}</u>` : ''}</p></div>`; }).join('')}</div>`).join('')}</div>${p.note ? `<p class="fn">${h(p.note)}</p>` : ''}`, { palette: p.palette, cls: 'flm', foot: `${p.brand}، ${ar(p.dur)} ثانية` })
};
const html = join(dir, `.${basename(file, '.json')}.html`);
writeFileSync(html, `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${h(d.title)}</title><style>
${fonts}
@page{size:${W}px ${H}px;margin:0}*{box-sizing:border-box;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 29px/1.7 Alexandria;--bg:#080708;--fg:#F1EFEC;--a:#E10600;--b:#E10600}
section{width:${W}px;height:${H}px;padding:${PAD}px ${PAD}px 96px;background:var(--bg);color:var(--fg);position:relative;overflow:hidden;break-after:page;display:flex;flex-direction:column}
section:last-child{break-after:auto}
footer{position:absolute;inset:auto ${PAD}px 34px;display:flex;align-items:center;gap:20px;font-size:19px;opacity:.72}footer span:last-child{margin-inline-start:auto}
.lg{height:22px;fill:none;stroke:currentColor;stroke-width:7;direction:ltr}
h1{font-weight:800;font-size:92px;line-height:1.25}h2{font-weight:800;font-size:62px;line-height:1.35;margin-bottom:14px}h3{font-weight:700;font-size:32px;line-height:1.5}
.lead{font-size:33px;line-height:1.65;font-weight:500;margin-bottom:26px}
.wall{display:flex;flex-direction:column;flex:none}.wall>div{display:flex;flex:none}.wall a{background-size:cover;background-position:center;position:relative;display:block}
.wall i{position:absolute;inset:auto 0 0 auto;font:700 19px/30px Alexandria;min-width:30px;padding:0 6px;text-align:center;background:var(--bg);color:var(--fg)}
.cr{font-size:18.5px;line-height:1.75;margin-top:12px}.cr span{display:inline-block;margin-inline-end:26px}.cr b{color:var(--a)}.cr em{font-style:normal;opacity:.72}
.full{padding:0 0 96px}.cv{padding:44px ${PAD}px 0}.cv .lead{margin-top:14px}
.items{display:flex;flex-direction:column;gap:26px}.items>div{border-top:2px solid color-mix(in srgb,var(--fg) 24%,transparent);padding-top:18px}.items p{opacity:.88}
.items.two{display:grid;grid-template-columns:1fr 1fr;gap:26px 40px}.items.two p{font-size:26px}
.items b,.lead b,td b{color:var(--a);font-weight:700}
blockquote{margin:0 0 24px;padding:26px 32px;border-radius:28px;background:color-mix(in srgb,var(--fg) 9%,var(--bg))}blockquote h3{color:var(--a);font-size:27px;margin-bottom:6px}blockquote p{font-size:27px}
.note{margin-top:auto;font-size:23px;line-height:1.7;opacity:.8;padding-top:20px}
div+.note{margin-top:0}table{border-collapse:collapse;width:100%;font-size:26px;line-height:1.55}th{font-weight:500;text-align:start;opacity:.7;padding:0 0 12px 16px}td{padding:24px 0 24px 16px;border-top:2px solid color-mix(in srgb,var(--fg) 22%,transparent);vertical-align:top}td:first-child{font-weight:700;font-size:31px;white-space:nowrap}
.pk{background:color-mix(in srgb,var(--a) 26%,var(--bg))}.pk td:first-child{padding-inline-start:18px;box-shadow:inset -8px 0 var(--a)}
.op{display:flex;flex-direction:column;height:100%}.tag{font-weight:500;font-size:27px;display:flex;align-items:center;gap:16px}.tag b{background:var(--a);color:var(--bg);width:56px;height:56px;border-radius:50%;display:grid;place-items:center;font-size:30px}
.nm{color:var(--a);line-height:1.32;margin:0 0 -8px;white-space:nowrap}.st{font-size:34px;margin:6px 0 20px;color:var(--b)}
.films{display:flex;flex-direction:column;margin-top:auto;padding-bottom:14px}.films>div{display:flex;gap:28px;border-top:3px solid var(--fg);padding:20px 0 24px}.films>div>b{font-size:58px;line-height:1;color:var(--a);font-weight:800;min-width:44px;padding-top:4px}.films h3{font-size:36px}.films p{font-size:27px;line-height:1.65}
.sn{font-size:58px;margin:10px 0 4px}.opt2 .lead{font-size:29px;margin-bottom:20px}.opt2 .tag{font-size:24px}.opt2 .tag b{width:48px;height:48px;font-size:26px}
.why{display:grid;grid-template-columns:1fr 1fr;gap:18px 40px;margin-top:24px}.why h3{font-size:27px;color:var(--b)}.why p{font-size:23.5px;line-height:1.65}
.nm.sm{font-size:104px;line-height:1.6;margin:-14px 0 26px}.mini{margin-top:26px}.mini p{font-size:24px;line-height:1.6;margin-top:8px}.mini b{color:var(--a);margin-inline-end:8px}.flm{padding-top:48px}
.fh{display:flex;gap:24px;align-items:flex-start;margin-bottom:14px}.fh>b{background:var(--a);color:var(--bg);font-size:30px;font-weight:800;border-radius:18px;padding:6px 18px;white-space:nowrap;margin-top:8px}.fh h2{font-size:50px;margin:0;line-height:1.35}.fh p{font-size:25px;margin-top:8px;line-height:1.55;opacity:.9}
.tk{border-top:3px solid var(--fg);padding-top:12px;margin-top:10px}.tk h3{font-size:28px;display:flex;align-items:center;gap:14px;margin-bottom:6px}.tk h3 b{background:var(--fg);color:var(--bg);width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:24px}.tk h3 i{font:700 20px/34px Alexandria;background:var(--a);color:var(--bg);border-radius:17px;padding:0 16px;margin-inline-start:auto}
.sc{display:flex;gap:18px;padding:5px 0}.sc em{font:700 22px/36px Alexandria;min-width:66px;opacity:.75}.sc p{font-size:23.5px;line-height:1.52}.sc q{quotes:none;display:block;font-weight:700;font-size:25px;color:var(--a)}.sc small{font-size:20px;opacity:.72}.sc u{text-decoration:none;display:inline-block;font-weight:600;font-size:21px;border:2px solid currentColor;border-radius:10px;padding:0 12px;margin-inline-start:12px}
.scr{padding-top:52px}.sq{display:flex;gap:26px;border-top:2px solid color-mix(in srgb,var(--fg) 26%,transparent);padding:20px 0 22px}.sq em{font:800 30px/1.1 Alexandria;min-width:112px;color:var(--a);padding-top:10px;white-space:nowrap}.sq h3{font-size:34px}.sq p{font-size:27px;line-height:1.62}.sq q{quotes:none;display:block;font-weight:700;font-size:29px;line-height:1.6;margin-top:6px}.sq q i{font:500 22px/1 Alexandria;opacity:.75;display:inline-block;min-width:50px;margin-inline-end:12px}.sq q.w1{color:var(--a)}.sq u{text-decoration:none;display:block;font-size:24px;opacity:.85;margin-top:6px}.sq .tr{font-size:23.5px;opacity:.82;margin-top:8px}.sq .tr b{color:var(--bg);background:var(--fg);border-radius:8px;padding:1px 12px;font-size:20px;margin-inline-end:12px}
.sq>div{flex:1}.sq .sh{flex:none;width:214px;height:380px;background-size:cover;background-position:center;border-radius:14px}.scr:not(:has(.sq~.sq~.sq)) .sh{width:284px;height:505px}
.fn{margin-top:auto;font-size:21px;line-height:1.6;opacity:.8}
${existsSync(src.replace(/json$/, 'css')) ? readFileSync(src.replace(/json$/, 'css'), 'utf8') : ''}</style>${filters}${d.pages.map(p => { if (!kinds[p.kind]) die(`نوع صفحة غير معروف: ${p.kind}`); return kinds[p.kind](p); }).join('')}<script>document.fonts.ready.then(()=>document.querySelectorAll('.fit').forEach(f=>{const s=f.parentElement,t=s.querySelector('footer');for(let z=1.5;z>=.9;z-=.02){f.style.zoom=z;if(t.previousElementSibling.getBoundingClientRect().bottom<t.getBoundingClientRect().top-16)break}}))</script></html>`);
const pdf = src.replace(/\.json$/, '.pdf');
// a page that is taller than the sheet would lose its end without a word, so measure before printing
const { stdout: probe } = await chrome(`--window-size=${W},${H}`, '--virtual-time-budget=4000', '--dump-dom', (() => { const f = html.replace(/html$/, 'probe.html'); writeFileSync(f, readFileSync(html, 'utf8').replace('</html>', `<script>document.fonts.ready.then(()=>{const r=[];document.querySelectorAll('section').forEach((s,i)=>{const b=s.getBoundingClientRect(),f=s.querySelector('footer').getBoundingClientRect();let m=0;s.querySelectorAll('p,h1,h2,h3,td,.nm,.films>div').forEach(e=>{if(e.closest('footer'))return;const q=e.getBoundingClientRect();m=Math.max(m,q.bottom-f.top);if(q.left<b.left-1||q.right>b.right+1)r.push((i+1)+':عرض')});if(m>2)r.push((i+1)+':'+Math.round(m))});document.title='FIT['+r.join(' ')+']'})</script></html>`)); return pathToFileURL(f).href; })());
rmSync(html.replace(/html$/, 'probe.html'));
const over = probe.match(/<title>FIT\[(.*?)\]/)?.[1];
if (over === undefined) console.log('! ما قدرت أقيس الصفحات، راجعها بعينك'); else if (over) console.log(`! صفحات فيها نص زايد عن المساحة (رقم الصفحة:بكسل): ${over}`);
await chrome('--virtual-time-budget=4000', '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, pathToFileURL(html).href);
rmSync(html);
console.log(`✓ ${pdf.replace(ROOT + '/', '')}  ${no} صفحة، ${(statSync(pdf).size / 1e6).toFixed(1)}MB`);
if (o.png) { const out = pdf.replace(/\.pdf$/, ''); rmSync(out, { recursive: true, force: true }); mkdirSync(out); run('pdftoppm', ['-r', '96', '-png', pdf, join(out, 'p')]); console.log(`✓ ${out.replace(ROOT + '/', '')}/ صور PNG`); }
