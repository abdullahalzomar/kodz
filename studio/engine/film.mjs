// A film is one file, projects/<project>/films/<film>.js, that draws any moment: export const dur, fps, draw(t) on a 2D canvas,
// or dur, fps, build() -> a three.js film for scripts/kit.js, with over(t) for what is written on top of it.
// passes, a number or passes(t), asks for more accumulation where things move fast; shutter is how much of the frame stays open (.5, or 1 at 60 frames).
// stills(file, times, name => path) saves full-size frames, movie(file, out, {h, fps, blur, wav}) renders it, four pages at a time.
// node engine/film.mjs <project> <film> at 0,1.5,3     -> films/.<film>/sheet.png, to look at while drawing
// node engine/film.mjs <project> <film> look|draft|final    -> films/.<film>/<film>.mp4
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { ROOT, die, project } from '../scripts/lib.mjs';
import { exec, fonts } from '../agent/look.mjs';
const g = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
const { chromium } = createRequire(existsSync(join(g, 'playwright')) ? g + '/' : import.meta.url)('playwright');

const run3 = `import * as K from ${JSON.stringify(join(ROOT, 'scripts/kit.js'))};import * as L from ${JSON.stringify(join(ROOT, 'engine/l2.js'))};let m,a,x;const {w,h,n}=window.Q;window.setup=async()=>{await Promise.all([...document.fonts].map(f=>f.load()));await document.fonts.ready;K.init(w,h);m=await F.build();m.fade??=()=>1;a=L.mk(w,h);x=a.getContext('2d');return{dur:F.dur,fps:F.fps||30}};window.seek=t=>{x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.drawImage(K.frame(m,t,1/(F.fps||30),Math.round(n*(typeof F.passes==='function'?F.passes(t):F.passes||1)),1),0,0);x.setTransform(w/1080,0,0,w/1080,0,0);x.save();if(F.over)L.on(x,()=>F.over(t));x.restore();return a.toDataURL('image/jpeg',.94)};`;
async function open(file, blur = 1, ss = 1, q = { w: 1080, h: 1920, n: 10 }) {
  const dir = mkdtempSync(join(tmpdir(), 'film-')), js = join(dir, 'f.js');
  const text = readFileSync(file, 'utf8'), solid = /export const build\b/.test(text), heavy = solid || /export const load\b/.test(text);
  await build({ stdin: { contents: solid ? `import * as F from ${JSON.stringify(file)};${run3}` : `import * as F from ${JSON.stringify(file)};import {film} from ${JSON.stringify(join(ROOT, 'engine/l2.js'))};window.HERE=${JSON.stringify(pathToFileURL(dirname(file)).href)};film(F.dur,F.draw,{fps:F.fps||30,load:F.load,shutter:F.shutter??.5,mb:F.passes?(${blur}>1?F.passes:t=>Math.min(3,F.passes(t))):${blur},grain:F.grain??.05,ss:${ss}});window.fps=F.fps||30`, resolveDir: ROOT }, bundle: true, format: 'iife', loader: { '.json': 'json' }, outfile: js, logLevel: 'error' });
  const html = join(dir, 'f.html'); writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>${fonts}</style><script>window.Q=${JSON.stringify(q)}</script><body>${'<span style="font-family:Alexandria">ن</span>'}<script src="f.js"></script>`);
  const open1 = () => chromium.launch({ args: ['--allow-file-access-from-files', ...(heavy ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [])] });
  // pages of one browser share one graphics process, so a 3D film opens a browser per core
  const Bs = heavy ? await Promise.all([0, 1, 2, 3].map(open1)) : [await open1()], pages = await Promise.all([0, 1, 2, 3].map(async k => { const p = await Bs[k % Bs.length].newPage(); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 600))); p.on('pageerror', e => die(e.stack.split('\n').slice(0, 4).join('\n'))); await p.goto(pathToFileURL(html).href); p.info = await p.evaluate(() => setup()); return p; }));
  const each = async (list, f) => { let i = 0; await Promise.all(pages.map(async p => { while (i < list.length) { const k = i++; await f(k, Buffer.from((await p.evaluate(t => seek(t), list[k])).split(',')[1], 'base64')); } })); };
  return { ...pages[0].info, each, close: async () => { await Promise.all(Bs.map(b => b.close())); rmSync(dir, { recursive: true }); } };
}
export async function stills(file, times, path, q, blur = 1) { const F = await open(file, blur, 1, q); await F.each(times, async (k, b) => { const o = path(k); if (!o.endsWith('.png')) return writeFileSync(o, b); writeFileSync(o + '.jpg', b); await exec('ffmpeg', ['-v', 'error', '-y', '-i', o + '.jpg', '-update', '1', o]); rmSync(o + '.jpg'); }); await F.close(); return F.dur; }
export async function movie(file, out, { h = 1920, fps, blur = 1, wav, crf = 18, n = 4 } = {}) {
  const F = await open(file, blur, 1, { w: Math.round(h * 9 / 16), h, n }), r = fps || F.fps, count = Math.round(F.dur * r), dir = mkdtempSync(join(tmpdir(), 'mov-'));
  await F.each(Array.from({ length: count }, (_, i) => i / r), (k, b) => writeFileSync(join(dir, `${String(k).padStart(5, '0')}.jpg`), b)); await F.close();
  await exec('ffmpeg', ['-v', 'error', '-y', '-framerate', String(r), '-i', join(dir, '%05d.jpg'), ...(wav && existsSync(wav) ? ['-i', wav, '-af', 'lowpass=13500,aresample=192000,alimiter=limit=0.7:level=false:attack=1:release=60,aresample=48000', '-c:a', 'aac', '-aac_coder', 'fast', '-aac_tns', '0', '-aac_pns', '0', '-aac_is', '0', '-b:a', '320k'] : []), '-vf', `scale=-2:${h}:out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-preset', 'fast', '-crf', String(crf), '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-t', String(F.dur), out]);
  rmSync(dir, { recursive: true }); return F.dur;
}
export const source = (name, film) => { const f = join(project(name), 'films', film + '.js'); if (!existsSync(f)) die(`ما فيه films/${film}.js`); return f; };
if (process.argv[1] && basename(process.argv[1]) === 'film.mjs') {
  const [, , name, film, mode, list = ''] = process.argv, f = source(name, film), dir = join(dirname(f), '.' + film); mkdirSync(dir, { recursive: true }); const t0 = Date.now(), wav = join(dir, 'mix.wav');
  if (mode === 'at') { const T = list.split(',').map(Number), c = Math.min(T.length, 6); await stills(f, T, k => join(dir, `s${k}.jpg`), { w: 540, h: 960, n: 3 });
    await exec('ffmpeg', ['-v', 'error', '-y', '-start_number', '0', '-i', join(dir, 's%d.jpg'), '-vf', `scale=${T.length <= 4 ? 540 : 400}:-1,tile=${c}x${Math.ceil(T.length / c)}:padding=8`, '-frames:v', '1', '-update', '1', join(dir, 'sheet.png')]); T.forEach((_, k) => rmSync(join(dir, `s${k}.jpg`))); console.log(join(dir, 'sheet.png')); }
  else await movie(f, join(dir, `${film}.mp4`), mode === 'final' ? { wav, blur: 4, crf: 16, n: +list || 8 } : mode === 'look' ? { wav, h: 960, crf: 24, fps: 15, n: 3 } : { wav, h: 1280, crf: 21 });
  console.log(((Date.now() - t0) / 1e3).toFixed(1) + 's');
}
