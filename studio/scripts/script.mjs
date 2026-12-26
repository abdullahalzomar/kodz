// npm run script -- <project> [--wps 2.3]
// Checks projects/<project>/script.json, then writes script.pdf for the client and subs.srt for the cut
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ROOT, die, project, run } from './lib.mjs';

const { values: o, positionals: [name] } = parseArgs({ allowPositionals: true, options: { wps: { type: 'string', default: '2.3' } } });
const dir = project(name), src = join(dir, 'script.json'), wps = +o.wps;
if (!existsSync(src)) die(`ما فيه script.json في ${name}`);
if (!(wps > 0)) die('--wps رقم أكبر من صفر');
let s; try { s = JSON.parse(readFileSync(src, 'utf8')); } catch (e) { die(`script.json فيه خطأ: ${e.message}`); }

const words = t => (t || '').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
// an estimate: words at a calm ad pace, plus a breath at each stop
const spoken = t => words(t) / wps + ((t || '').trim().replace(/[.؟?!،,…:]+$/, '').match(/[.؟?!…]+/g) || []).length * 0.3
  + ((t || '').trim().replace(/[.؟?!،,…:]+$/, '').match(/[،,:]/g) || []).length * 0.15;

const errors = [], notes = [];
for (const k of ['title', 'duration', 'idea', 'cta']) if (!s[k]) errors.push(`ناقص: ${k}`);
const scenes = s.scenes || [];
if (!scenes.length) die('ما فيه مشاهد');
if (scenes[0].at !== 0) errors.push('أول مشهد لازم يبدأ من 0');
scenes.forEach((x, i) => {
  const id = `مشهد ${i + 1} «${x.name || ''}»`;
  x.end = scenes[i + 1]?.at ?? s.duration;
  x.len = x.end - x.at;
  if (!(x.len > 0)) { errors.push(`${id}: التوقيت غير مرتب`); return; }
  for (const k of ['name', 'picture', 'motion']) if (!x[k]) errors.push(`${id}: ناقص ${k}`);
  x.need = spoken(x.vo);
  if (x.need > x.len) errors.push(`${id}: التعليق يحتاج حوالي ${x.need.toFixed(1)}ث والمشهد ${x.len.toFixed(1)}ث`);
  else if (x.need > x.len * 0.92) notes.push(`${id}: التعليق يملأ المشهد كله، ما فيه مساحة نفس`);
  if (/[0-9٠-٩]/.test(x.vo || '')) notes.push(`${id}: اكتب الأرقام بالحروف في التعليق`);
  if (words(x.text) > 6) notes.push(`${id}: نص الشاشة طويل (${words(x.text)} كلمات)`);
  if (x.text && x.len < 0.5 + words(x.text) * 0.3) notes.push(`${id}: وقت نص الشاشة قصير على القراءة`);
  if (x.len > 8) notes.push(`${id}: المشهد طويل (${x.len.toFixed(1)}ث)`);
  const stale = ['الحل الأمثل', 'نقدم لكم', 'لا تضاهى', 'لا يضاهى', 'تجربة فريدة', 'عالم متسارع', 'وداعًا ل', 'وداعا ل'].filter(w => `${x.vo} ${x.text}`.includes(w));
  if (stale.length) notes.push(`${id}: عبارة مستهلكة: ${stale.join('، ')}`);
});
errors.forEach(e => console.log('✗ ' + e));
notes.forEach(e => console.log('! ' + e));
const total = scenes.reduce((a, x) => a + (x.need || 0), 0);
console.log(`  ${scenes.length} مشاهد، ${s.duration}ث، التعليق حوالي ${total.toFixed(1)}ث (تقدير على ${wps} كلمة في الثانية)`);
if (errors.length) process.exit(1);

// subtitles: a scene's line is split at its stops, then every five words, timed by length
const ts = t => { const ms = Math.round(t * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3.6e6))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const cues = [];
for (const x of scenes.filter(x => x.vo)) {
  const parts = x.vo.trim().split(/(?<=[.؟?!،…])\s+/).flatMap(p => {
    const w = p.split(/\s+/), n = Math.ceil(w.length / 5), size = Math.ceil(w.length / n);
    return Array.from({ length: n }, (_, i) => w.slice(i * size, (i + 1) * size).join(' ')).filter(Boolean);
  });
  const sum = parts.reduce((a, p) => a + p.length, 0);
  let t = x.at;
  for (const p of parts) { const d = x.need * p.length / sum; cues.push([t, t + d, p]); t += d; }
}
if (cues.length) writeFileSync(join(dir, 'subs.srt'), cues.map(([a, b, p], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${p.replace(/[.،]$/, '')}\n`).join('\n'));

const h = t => String(t ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const row = (k, v) => v ? `<dt>${k}</dt><dd>${h(v)}</dd>` : '';
const list = (k, v) => v?.length ? `<section class="l"><h2>${k}</h2><ul>${v.map(x => `<li>${h(x)}</li>`).join('')}</ul></section>` : '';
const font = w => `@font-face{font-family:Alexandria;font-weight:${w};src:url(${pathToFileURL(join(ROOT, `fonts/Alexandria-${w}.ttf`))})}`;
const html = join(dir, '.script.html');
writeFileSync(html, `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${h(s.title)}</title><style>
${[400, 500, 700, 800].map(font).join('')}
@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box;margin:0}
body{font:400 10.5pt/1.75 Alexandria;color:#17171A}
header{border-bottom:2.5pt solid #E10600;padding-bottom:6mm;margin-bottom:6mm}
svg{height:7mm;fill:none;stroke:#17171A;stroke-width:8;direction:ltr;display:block;margin-bottom:7mm}
h1{font-weight:800;font-size:28pt;line-height:1.35}.idea{font-weight:500;font-size:12.5pt;margin-top:2mm;max-width:150mm}
dl{display:grid;grid-template-columns:max-content 1fr;gap:1mm 6mm}dt{color:#6B6763}dd{font-weight:500}
.info{margin-bottom:8mm}.s{display:grid;grid-template-columns:27mm 1fr;gap:6mm;padding:5mm 0;border-top:.5pt solid #C9C5C0;break-inside:avoid}
.s time{font-weight:700;font-size:12pt;display:block;direction:ltr;text-align:right}.s h2{font-size:10.5pt;font-weight:500;color:#6B6763}
.vo{font-weight:700;font-size:13.5pt;line-height:1.7;margin-bottom:2mm}.s dl{font-size:9.5pt}.s dd{font-weight:400}
.l{margin-top:7mm;break-inside:avoid}.l h2{font-size:13pt;font-weight:800;margin-bottom:1mm}.l ul{padding-right:5mm}
</style><header><svg viewBox="0 0 206 56"><path d="M6 52V4M38 5L10 28L39 51M72 8A20 20 0 1 1 71.9 8H73M108 48V8H122A20 20 0 0 1 122 48H104M160 8H196L164 48H202"/></svg>
<h1>${h(s.title)}</h1><p class="idea">${h(s.idea)}</p></header>
<dl class="info">${row('العميل', s.client)}${row('المنصة', s.platform)}${row('المدة', `${s.duration} ثانية`)}${row('الطلب', s.cta)}${row('الصوت', s.voice)}${row('الموسيقى', s.music)}</dl>
${scenes.map(x => `<section class="s"><div><time>${+x.at.toFixed(1)}–${+x.end.toFixed(1)}</time><h2>${h(x.name)}</h2></div><div>${x.vo ? `<p class="vo">${h(x.vo)}</p>` : ''}<dl>${row('الصورة', x.picture)}${row('الحركة', x.motion)}${row('نص الشاشة', x.text)}${row('المؤثر', x.sfx)}</dl></div></section>`).join('')}
${list('افتتاحيات بديلة', s.hooks)}${list('يحتاج تأكيد قبل التنفيذ', s.confirm)}</html>`);
run(process.env.CHROME_PATH || 'google-chrome', ['--headless', '--no-sandbox', '--no-pdf-header-footer', `--print-to-pdf=${join(dir, 'script.pdf')}`, pathToFileURL(html).href]);
rmSync(html);
console.log(`✓ projects/${name}/script.pdf${cues.length ? `\n✓ projects/${name}/subs.srt` : ''}`);
