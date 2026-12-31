// npm run collect -- <project>
// Reads projects/<project>/research/queries.json, writes research/pool.json, research/img/*.jpg and research/sheets/*.jpg
// queries.json: { "lanes": [ { "id": "clay", "name": "طين", "find": [ { "q": "claymation ad", "when": "year", "sort": "views", "kind": "shorts" } ] } ],
//                 "sites": [ { "id": "stash", "name": "Stash", "url": "https://www.stashmedia.tv/" } ], "keep": 12, "floor": 5000 }
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { die, project, run } from '../scripts/lib.mjs';

const dir = join(project(process.argv[2]), 'research'), img = join(dir, 'img'), sheets = join(dir, 'sheets');
if (!existsSync(join(dir, 'queries.json'))) die('ما فيه research/queries.json');
const { lanes = [], sites = [], keep = 12, floor = 5000 } = JSON.parse(readFileSync(join(dir, 'queries.json'), 'utf8'));
mkdirSync(img, { recursive: true }); rmSync(sheets, { recursive: true, force: true }); mkdirSync(sheets, { recursive: true });

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const wait = ms => new Promise(r => setTimeout(r, ms));
// curl follows the machine's proxy settings by itself; node's fetch does not
const exec = promisify(execFile);
const get = async (url, out) => { try { return (await exec('curl', ['-sSfL', '-m', '30', '-A', UA, '-H', 'accept-language: en', ...(out ? ['-o', out] : []), url], { encoding: 'buffer', maxBuffer: 1 << 28 })).stdout; } catch { return null; } };
// eight downloads at a time; searches stay one after another so YouTube is not hammered
let free = 8; const queue = [];
const slot = async f => { if (!free) await new Promise(r => queue.push(r)); else free--; try { return await f(); } finally { queue.length ? queue.shift()() : free++; } };

// YouTube search filter: a small protobuf (field 1 sort, field 2 { 1 upload date, 2 type })
const WHEN = { day: 2, week: 3, month: 4, year: 5 }, KIND = { video: 1, shorts: 9 };
const sp = f => {
  const inner = [...(WHEN[f.when] ? [8, WHEN[f.when]] : []), ...(KIND[f.kind] ? [16, KIND[f.kind]] : [])];
  return Buffer.from([...(f.sort === 'views' ? [8, 3] : []), ...(inner.length ? [18, inner.length, ...inner] : [])]).toString('base64');
};
const num = t => { const m = String(t || '').replace(/,/g, '').match(/([\d.]+)\s*(thousand|million|billion|K|M|B)?/i); return m ? Math.round(+m[1] * ({ t: 1e3, k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '')[0]?.toLowerCase()] || 1)) : 0; };
const UNIT = { s: 1 / 86400, second: 1 / 86400, m: 1 / 1440, min: 1 / 1440, minute: 1 / 1440, h: 1 / 24, hour: 1 / 24, d: 1, day: 1, w: 7, week: 7, mo: 30.4, month: 30.4, y: 365, year: 365 };
const days = t => { const m = String(t || '').match(/(\d+)\s*(second|minute|hour|day|week|month|year|mo|min|[smhdwy])s?\s+ago/i); return m ? Math.max(1, +m[1] * UNIT[m[2].toLowerCase()]) : null; };

async function search(f) {
  const p = sp(f), page = await get(`https://www.youtube.com/results?search_query=${encodeURIComponent(f.q)}${p ? `&sp=${encodeURIComponent(p)}` : ''}&hl=en&gl=${f.gl || 'SA'}`);
  const m = page?.toString('utf8').match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) return null;
  const out = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    for (const k in o) {
      const v = o[k];
      if (k === 'videoRenderer') out.push({ id: v.videoId, title: v.title?.runs?.map(x => x.text).join('') || '', views: num(v.viewCountText?.simpleText), days: days(v.publishedTimeText?.simpleText), len: v.lengthText?.simpleText || '', by: v.ownerText?.runs?.[0]?.text || '', tall: false });
      else if (k === 'shortsLockupViewModel') {
        const id = v.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId, a = (v.accessibilityText || '').replace(/ - play Short$/, '').match(/^(.*), ([^,]*?views?), (.*? ago)$/s);
        if (id && a) out.push({ id, title: a[1], views: /^no/i.test(a[2]) ? 0 : num(a[2]), days: days(a[3]), len: '', by: '', tall: true });
      } else walk(v);
    }
  })(JSON.parse(m[1]));
  return out;
}

// a real picture or nothing: YouTube answers a missing frame with a tiny grey one, and sites serve webp, svg or tracking pixels
const grab = (url, name) => slot(async () => {
  const f = join(img, name), raw = f + '.raw';
  if (existsSync(f)) return name;
  if (await get(url, raw) === null || !existsSync(raw) || statSync(raw).size < 4000) { rmSync(raw, { force: true }); return null; }
  const ok = await exec('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-frames:v', '1', '-vf', "scale='min(1280,iw)':-2", '-q:v', '3', '-update', '1', f]).then(() => existsSync(f) && statSync(f).size > 3000, () => false);
  rmSync(raw, { force: true }); if (!ok) rmSync(f, { force: true });
  return ok ? name : null;
});
// a new run adds to the earlier ones: run it again with other questions and nothing is lost
const old = existsSync(join(dir, 'pool.json')) ? JSON.parse(readFileSync(join(dir, 'pool.json'), 'utf8')) : { videos: [], works: [] };
const pool = Object.fromEntries(old.videos.map(v => [v.id, v])), failed = [], jobs = [], picked = {};
for (const lane of lanes) {
  for (const f of lane.find) {
    let r = await search(f); if (!r) { await wait(4000); r = await search(f); }
    if (!r) { failed.push(f.q); continue; }
    for (const v of r) if (v.views && v.days && !(f.max && v.days > f.max)) {
      const o = pool[v.id] ??= { ...v, perDay: Math.round(v.views / v.days), url: v.tall ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`, lanes: [] };
      if (!o.lanes.includes(lane.id)) o.lanes.push(lane.id);
    }
    await wait(500);
  }
  // a clip from yesterday with 200 views has a fast rate and proves nothing: rank only what passed the floor, if enough did
  const all = Object.values(pool).filter(v => v.lanes.includes(lane.id)), seenBy = all.filter(v => v.views >= floor), mine = seenBy.length >= 5 ? seenBy : all;
  // half by total reach, half by speed: old classics and what is rising now
  const by = k => [...mine].sort((a, b) => b[k] - a[k]);
  const top = new Set(by('views').slice(0, Math.ceil(keep / 2)));
  for (const v of by('perDay')) if (top.size < keep) top.add(v);
  picked[lane.id] = top;
  for (const v of top) if (!v.job && !v.cover) jobs.push(v.job = (async () => {
    const at = n => `https://i.ytimg.com/vi/${v.id}/${n}.jpg`, first = async (names, out) => { for (const n of names) if (await grab(at(n), out)) return out; return null; };
    const [cover, ...frames] = await Promise.all([first([v.tall ? 'oar2' : 'maxresdefault', 'hqdefault'], `${v.id}.jpg`), ...[1, 2, 3].map(i => first([v.tall ? `oar${i}` : `maxres${i}`, `hq${i}`], `${v.id}-${i}.jpg`))]);
    v.cover = cover; v.frames = [...new Set(frames.filter(Boolean))].filter((_, i) => !(v.tall && cover && i === 1)); // a short's cover is its second frame
  })());
  console.log(`✓ ${lane.id}: ${mine.length} نتيجة، ${top.size} مختارة`);
}

const works = old.works.filter(w => !sites.some(s => s.id === w.site));
await Promise.all(sites.map(async s => {
  const h = (await get(s.url))?.toString('utf8');
  if (!h) { failed.push(s.url); return; }
  const seen = new Map(), at = u => { try { return new URL(u.replace(/&amp;/g, '&'), s.url).href; } catch { return null; } };
  for (const t of h.match(/<img\b[^>]*>/gi) || []) {
    const a = k => t.match(new RegExp(`\\b${k}=["']([^"']+)`, 'i'))?.[1];
    const set = (a('srcset') || a('data-srcset') || '').split(/,\s+/).map(x => x.trim().split(/\s+/)).filter(x => x[0]).sort((x, y) => parseFloat(y[1]) - parseFloat(x[1]));
    const u = at(set.find(x => parseFloat(x[1]) <= 1600)?.[0] || a('data-src') || a('src') || '');
    if (u && /^https/.test(u) && !/\.svg|\.gif|logo|avatar|icon|pixel|gravatar|facebook|linkedin|doubleclick/i.test(u) && seen.size < (s.max || 14)) seen.set(u, a('alt') || '');
  }
  const got = (await Promise.all([...seen].map(async ([src, title], i) => ({ site: s.id, name: s.name, title, url: s.url, src, cover: await grab(src, `${s.id}-${i}.jpg`) })))).filter(x => x.cover);
  works.push(...got); console.log(`✓ ${s.id}: ${got.length} صورة`);
}));
await Promise.all(jobs);
for (const v of Object.values(pool)) delete v.job;
writeFileSync(join(dir, 'pool.json'), JSON.stringify({ at: new Date().toISOString().slice(0, 10), videos: Object.values(pool).sort((a, b) => b.perDay - a.perDay), works, failed }, null, 1));

// contact sheets, so the researcher looks at the pictures instead of trusting the titles
const sheet = (id, files) => { if (!files.length) return; const n = files.length, cols = Math.min(8, n), rows = Math.ceil(n / cols);
  run('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', join(img, f)]), '-filter_complex', files.map((_, i) => `[${i}:v]scale=240:240:force_original_aspect_ratio=decrease,pad=240:240:(ow-iw)/2:(oh-ih)/2:0x222222,setsar=1,format=yuv420p,select=eq(n\\,0)[v${i}]`).join(';') + ';' + (n > 1 ? files.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${n}:fill=0x222222:layout=${files.map((_, i) => `${(i % cols) * 240}_${Math.floor(i / cols) * 240}`).join('|')}` : '[v0]null') + '[o]', '-map', '[o]', '-frames:v', '1', join(sheets, `${id}.jpg`)]); };
const legend = [];
for (const lane of lanes) { const v = [...(picked[lane.id] || [])].filter(v => v.cover); sheet(lane.id, v.flatMap(x => [x.cover, ...x.frames])); legend.push(`# ${lane.id}`, ...v.map((x, i) => `${i + 1}. ${x.id} | ${x.views} | ${x.perDay}/يوم | ${Math.round(x.days)}ي | ${x.frames.length + 1} صور | ${x.title.slice(0, 90)} | ${x.by}`)); }
for (const s of sites) { const w = works.filter(x => x.site === s.id); sheet(s.id, w.map(x => x.cover)); legend.push(`# ${s.id}`, ...w.map((x, i) => `${i + 1}. ${x.cover} | ${x.title.slice(0, 90)}`)); }
writeFileSync(join(sheets, 'legend.txt'), legend.join('\n'));
console.log(`✓ ${Object.keys(pool).length} فيديو، ${works.length} عمل استوديو${failed.length ? `\n! ما رد: ${failed.join('، ')}` : ''}`);
