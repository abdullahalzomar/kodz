// npm run board -- <project> [--film name] [--only 2,5]
// Reads projects/<project>/boards/<film>/board.json and draws frames.html (one <section class="frame"> per shot) into:
//   f1.png, f2.png ...   every frame at full size
//   sheet.png            the whole film at a glance
//   board.pdf            the storyboard with camera, motion, sound and timing
//   animatic.mp4         the frames held for their real length, with vo.wav or mix.wav when there is one
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ROOT, die, project } from '../scripts/lib.mjs';
import { movie, stills } from '../engine/film.mjs';
import { ar, chrome, exec, filters, fonts, h, logo } from './look.mjs';

const { values: o, positionals: [name] } = parseArgs({ allowPositionals: true, options: { film: { type: 'string' }, only: { type: 'string' } } });
const all = join(project(name), 'boards'), films = existsSync(all) ? readdirSync(all).filter(f => existsSync(join(all, f, 'board.json'))) : [];
if (!films.length) die(`ما فيه boards/<film>/board.json داخل ${name}`);
if (!o.film && films.length > 1) die(`حدد الفيلم بـ --film: ${films.join('، ')}`);
const film = o.film || films[0], dir = join(all, film);
if (!films.includes(film)) die(`ما فيه فيلم باسم ${film}`);
let b; try { b = JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')); } catch (e) { die(`board.json فيه خطأ: ${e.message}`); }
const [W, H] = b.size || [1080, 1920], S = b.shots || [], a = b.accent || '#E10600', on = parseInt(a.slice(1, 3), 16) * .3 + parseInt(a.slice(3, 5), 16) * .59 + parseInt(a.slice(5, 7), 16) * .11 > 150 ? '#080708' : '#fff';
// the page stays neutral so every frame shows its own edges and colour
const P = { bg: '#161517', fg: '#F1EFEC', a };
// three ways to draw a board: the film itself (films/<film>.js, a frame at each shot's "still"), ready pictures (r1.png, r2.png ...), or frames.html
// a film already rendered since its last change is used as it is
const code = join(project(name), 'films', film + '.js'), made = join(project(name), 'films', '.' + film, film + '.mp4'), live = existsSync(code), fresh = live && existsSync(made) && statSync(made).mtimeMs > statSync(code).mtimeMs, pics = !live && existsSync(join(dir, 'r1.png'));
const src = join(dir, 'frames.html'); if (!live && !pics && !existsSync(src)) die('ما فيه frames.html');
const page = live || pics ? '' : readFileSync(src, 'utf8'), n = live ? S.length : pics ? S.filter((_, i) => existsSync(join(dir, `r${i + 1}.png`))).length : (page.match(/<section[^>]*class="[^"]*\bframe\b/g) || []).length;

// what a director would send back before looking at a single drawing
const bad = [], note = [];
if (!S.length) bad.push('ما فيه لقطات');
if (n !== S.length) bad.push(`عدد الفريمات ${n} وعدد اللقطات ${S.length}`);
if (S[0]?.at) bad.push('أول لقطة لازم تبدأ من صفر');
S.forEach((s, i) => {
  for (const k of ['name', 'size', 'camera', 'motion', 'cut']) if (!s[k]) bad.push(`لقطة ${i + 1}: ناقص ${k}`);
  s.end = S[i + 1]?.at ?? b.duration; s.len = s.end - s.at;
  if (!(s.len > 0)) bad.push(`لقطة ${i + 1}: توقيتها غلط`); else if (s.len < .5) note.push(`لقطة ${i + 1}: ${s.len.toFixed(1)}ث، أقصر من إنها تنقرا`); else if (s.len > 4) note.push(`لقطة ${i + 1}: ${s.len.toFixed(1)}ث، تحتاج كاميرا مستمرة أو تحول`);
  if (i && s.size && s.size === S[i - 1].size) note.push(`لقطة ${i} و${i + 1}: نفس حجم اللقطة (${s.size})`);
  if (s.text && s.text.split(/\s+/).length > 5) note.push(`لقطة ${i + 1}: نص الشاشة أطول من ٥ كلمات`);
});
if (bad.length) die(bad.join('\n✗ '));

const only = o.only?.split(',').map(Number), todo = S.map((_, i) => i + 1).filter(i => !only || only.includes(i) || !existsSync(join(dir, `f${i}.png`)));
if (live) await stills(code, todo.map(i => S[i - 1].still ?? (S[i - 1].at + (S[i]?.at ?? b.duration)) / 2), k => join(dir, `f${todo[k]}.png`));
if (pics) await Promise.all(todo.map(i => exec('ffmpeg', ['-v', 'error', '-y', '-i', join(dir, `r${i}.png`), '-vf', `scale=${W}:${H}:flags=lanczos`, '-update', '1', join(dir, `f${i}.png`)])));
const base = `<base href="${pathToFileURL(dir).href}/"><style>${fonts}*{box-sizing:border-box}html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}.frame{width:${W}px;height:${H}px;position:relative;overflow:hidden;direction:rtl;font-family:Alexandria}</style>`;
let j = 0; const empty = [];
await Promise.all(Array.from({ length: 4 }, async () => { while (!live && !pics && j < todo.length) { const i = todo[j++], f = join(dir, `.f${i}.html`), out = join(dir, `f${i}.png`);
  let k = 0; const one = page.replace(/<section([^>]*class="[^"]*\bframe\b[^"]*")/g, (m, a) => ++k === i ? `<section${a}` : `<section hidden style="display:none!important"${a}`);
  writeFileSync(f, one.replace(/<head>|^(?!.*<head>)/is, m => m + base + filters));
  await chrome(`--window-size=${W},${H}`, '--virtual-time-budget=3000', `--user-data-dir=${join(dir, `.c${i}`)}`, `--screenshot=${out}`, pathToFileURL(f).href);
  rmSync(f); rmSync(join(dir, `.c${i}`), { recursive: true, force: true });
  const { stderr } = await exec('ffmpeg', ['-v', 'info', '-i', out, '-vf', 'scale=108:-1,format=gray,signalstats,metadata=print', '-f', 'null', '-']); // a frame with one flat tone did not draw
  const lo = +stderr.match(/YMIN=(\d+)/)?.[1], hi = +stderr.match(/YMAX=(\d+)/)?.[1]; if (hi - lo < 8) empty.push(i);
} }));
if (empty.length) die(`فريمات طلعت فاضية: ${empty.join('، ')}`);

const small = join(dir, '.small'); mkdirSync(small, { recursive: true });
await Promise.all(S.map((_, i) => exec('ffmpeg', ['-v', 'error', '-y', '-i', join(dir, `f${i + 1}.png`), '-vf', `scale=${W > H ? 952 : 560}:-2`, '-q:v', '3', '-update', '1', join(small, `${i + 1}.jpg`)])));
const pic = i => pathToFileURL(join(small, `${i + 1}.jpg`)).href, sec = x => ar(+x.toFixed(1));
// a film cut to music: sixteen steps of a bar under every frame, read right to left like the page
const beat = s => s.beat ? `<div class="bt">${Object.entries(s.beat).map(([k, v], i, l) => `<b>${h(k)}</b><div class="${i === l.length - 1 ? 'pic' : ''}">${[...v].map(c => `<i${c === 'x' ? ' class="x"' : ''}></i>`).join('')}</div>`).join('')}</div>` : '';
const row = (k, v) => v ? `<p><b>${k}</b> ${h(v)}</p>` : '', wide = W > H, per = 2;
const card = (s, i) => `<article><div class="im" style="aspect-ratio:${W}/${H};background-image:url('${pic(i)}')"></div><div class="tx"><h3><i>${ar(i + 1)}</i>${h(s.name)}<em>${sec(s.at)} ← ${sec(s.end)} ث</em></h3>${row('اللقطة', s.size)}${row('الكاميرا', s.camera)}${row('الحركة', s.motion)}${row('الخروج', s.cut)}${row('الصوت', s.sfx)}${s.vo ? `<p class="vo">«${h(s.vo)}»</p>` : ''}${row('على الشاشة', s.text)}${row('العمل', s.works)}</div>${beat(s)}</article>`;
let no = 0; const sheetPage = (body, cls = '') => `<section class="${cls}">${body}<footer>${logo}<span>${h(b.title)}</span><span>${ar(++no)}</span></footer></section>`;
const fits = k => Math.ceil(S.length / k) * (952 / k * H / W + 10) <= 1000, cols = wide ? Math.min(2, S.length) : [2, 3, 4, 5, 6, 7, 8].find(k => k <= S.length && fits(k)) ?? S.length, thumbs = `<div class="th" style="grid-template-columns:repeat(${cols},1fr)">${S.map((_, i) => `<div style="aspect-ratio:${W}/${H};background-image:url('${pic(i)}')"><i>${ar(i + 1)}</i></div>`).join('')}</div>`;
const pages = [sheetPage(`<h1>${h(b.title)}</h1><p class="lead">${h(b.idea)}</p>${thumbs}<p class="note">${ar(S.length)} ${S.length <= 10 ? 'لقطات' : 'لقطة'}، ${sec(b.duration)} ${b.duration <= 10 ? 'ثواني' : 'ثانية'}${b.look ? `. ${h(b.look)}` : ''}</p>`)];
if (b.score) { const tot = S.reduce((m, s) => m + (s.bars || 1), 0), cw = 952 / tot; let x = 0; const col = S.map((s, i) => { const w = (s.bars || 1) * cw, o = `<div style="width:${w - 5}px;height:${s.energy * 41}px;background-image:url('${pic(i)}')"><i>${ar(i + 1)}</i></div>`; x += w; return o; }).join('');
  pages.push(sheetPage(`<h1>${h(b.score.title)}</h1><p class="lead">${h(b.score.lead)}</p><div class="en">${col}</div><p class="ax"><span>البداية</span><span>ارتفاع العمود = قوة الموسيقى</span><span>${sec(b.duration)} ثانية</span></p><dl>${b.score.rules.map(([k, v]) => `<dt>${h(k)}</dt><dd>${h(v)}</dd>`).join('')}</dl><p class="note">${h(b.score.music)}</p>`)); }
for (let i = 0; i < S.length; i += per) pages.push(sheetPage(S.slice(i, i + per).map((s, q) => card(s, i + q)).join(''), `${wide ? 'stack' : 'side'}${b.score ? ' beat' : ''}`));
const css = `${fonts}@page{size:1080px 1440px;margin:0}*{box-sizing:border-box;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:400 25px/1.6 Alexandria;color:${P.fg}}
section{width:1080px;height:1440px;padding:64px 64px 96px;background:${P.bg};position:relative;overflow:hidden;break-after:page}section:last-child{break-after:auto}
footer{position:absolute;inset:auto 64px 34px;display:flex;align-items:center;gap:20px;font-size:19px;opacity:.72}footer span:last-child{margin-inline-start:auto}.lg{height:22px;fill:none;stroke:currentColor;stroke-width:7;direction:ltr}
h1{font-weight:800;font-size:64px;line-height:1.3}.lead{font-size:31px;line-height:1.65;font-weight:500;margin:8px 0 26px}.note{margin-top:22px;opacity:.85}
.th{display:grid;gap:10px}.th>div,.im{background-size:cover;background-position:center;position:relative}.th i{position:absolute;inset:auto 0 0 auto;background:${P.bg};font:700 20px/32px Alexandria;min-width:32px;text-align:center}
.side{display:grid;grid-template-columns:1fr 1fr;gap:28px;align-content:start}.stack{display:flex;flex-direction:column;gap:26px}.stack article{flex:1}
h3{font-weight:700;font-size:28px;display:flex;align-items:center;gap:14px;margin:18px 0 8px}h3 i{font-style:normal;background:${P.a};color:${on};width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:23px;flex:none}h3 em{font:500 20px Alexandria;margin-inline-start:auto;opacity:.75;white-space:nowrap}
.tx p{font-size:22px;line-height:1.6}.tx b{font-weight:400;opacity:.62}.vo{font-weight:500}.side .im{height:${Math.round(462 * H / W)}px;aspect-ratio:auto!important}.stack .im{height:400px;aspect-ratio:auto!important;background-size:contain;background-repeat:no-repeat;background-position:right}
.en{display:flex;align-items:flex-end;gap:5px;height:418px;margin-top:10px;border-bottom:3px solid ${P.a}}.en div{background-size:cover;background-position:center;position:relative}.en i{position:absolute;inset:auto 0 0 0;background:${P.a};color:${on};font:700 19px/30px Alexandria;text-align:center}.ax{display:flex;justify-content:space-between;font-size:20px;opacity:.75;margin:10px 0 26px}
dl{display:grid;grid-template-columns:auto 1fr;gap:12px 30px;font-size:27px}dt{font-weight:700;color:#FF5A45}
.beat .im{width:392px;height:697px;margin:0 auto}.beat h3{margin:16px 0 6px;font-size:27px}.beat .tx p{font-size:20.5px;line-height:1.52}.beat article{display:flex;flex-direction:column;height:1272px}
.bt{display:grid;grid-template-columns:auto 1fr;gap:7px 14px;align-items:center;margin-top:auto;padding-top:10px}.bt b{font:500 19px/1 Alexandria;opacity:.8}.bt div{display:grid;grid-template-columns:repeat(16,1fr);gap:4px}.bt i{height:24px;background:#F1EFEC1c}.bt i:nth-child(4n+1){background:#F1EFEC38}.bt i.x{background:#F1EFEC}.bt .pic i.x{background:${P.a}}`;
const html = join(dir, '.board.html'), doc = body => `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${h(b.title)}</title><style>${css}</style>${body}</html>`, url = pathToFileURL(html).href;
writeFileSync(html, doc(pages.join('') + `<script>document.fonts.ready.then(()=>{const r=[];document.querySelectorAll('section').forEach((s,i)=>{const f=s.querySelector('footer').getBoundingClientRect().top;let m=0;s.querySelectorAll('p,.th,.bt,dl').forEach(e=>m=Math.max(m,e.getBoundingClientRect().bottom-f));if(m>2)r.push((i+1)+':'+Math.round(m))});document.title='FIT['+r.join(' ')+']'})</script>`));
const { stdout } = await chrome('--window-size=1080,1440', '--virtual-time-budget=4000', '--dump-dom', url), over = stdout.match(/<title>FIT\[(.*?)\]/)?.[1];
if (over) note.push(`صفحات فيها نص زايد (صفحة:بكسل): ${over}`);
writeFileSync(html, doc(pages.join(''))); const pdf = join(dir, 'board.pdf');
const list = join(small, 'list.txt'), sound = ['mix.wav', 'vo.wav'].map(f => join(dir, f)).find(existsSync);
writeFileSync(list, S.map((s, i) => `file '${join(dir, `f${i + 1}.png`)}'\nduration ${s.len}`).join('\n') + `\nfile '${join(dir, `f${S.length}.png`)}'\n`);
const c = Math.min(S.length, wide ? 3 : 5), ch = Math.round(210 * H / W) * 2; // the sheet reads right to left like the pages
await Promise.all([
  chrome('--no-pdf-header-footer', `--print-to-pdf=${pdf}`, url),
  exec('ffmpeg', ['-v', 'error', '-y', ...S.flatMap((_, i) => ['-i', join(small, `${i + 1}.jpg`)]), '-filter_complex', `${S.map((_, i) => `[${i}]scale=420:${ch},pad=iw+12:ih+12:6:6:${P.bg}[a${i}]`).join(';')};${S.map((_, i) => `[a${i}]`).join('')}${S.length > 1 ? `xstack=inputs=${S.length}:fill=${P.bg}:layout=${S.map((_, i) => `${(c - 1 - i % c) * 432}_${Math.floor(i / c) * (ch + 12)}`).join('|')}` : 'copy'}`, '-frames:v', '1', '-update', '1', join(dir, 'sheet.png')]),
  live ? (fresh ? copyFileSync(made, join(dir, 'animatic.mp4')) : movie(code, join(dir, 'animatic.mp4'), { h: 1280, crf: 21, wav: join(project(name), 'films', '.' + film, 'mix.wav') })) : exec('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, ...(sound ? ['-i', sound, '-c:a', 'aac', '-b:a', '192k'] : []), '-vf', `scale=${W > H ? 1280 : 720}:-2,fps=24,format=yuv420p`, '-t', String(b.duration), '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', join(dir, 'animatic.mp4')])
]);
rmSync(html); rmSync(small, { recursive: true });
note.forEach(x => console.log('! ' + x));
const at = dir.replace(ROOT + '/', '');
console.log(`✓ ${at}/board.pdf  ${no} صفحات، ${(statSync(pdf).size / 1e6).toFixed(1)}MB\n✓ ${at}/sheet.png و f1..f${S.length}.png\n✓ ${at}/animatic.mp4  ${b.duration} ثانية${live || sound ? '' : '، بدون صوت'}`);
