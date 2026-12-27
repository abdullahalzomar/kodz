// node 3d/render.mjs <out dir> [--from 0] [--to 900] [--step 1] [--at 1.2,3.4] [--size 720] [--passes 8]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildSync } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const { values: o, positionals: [out] } = parseArgs({ allowPositionals: true, options: { from: { type: 'string', default: '0' }, to: { type: 'string', default: '900' }, step: { type: 'string', default: '1' }, at: { type: 'string' }, size: { type: 'string', default: '720' }, passes: { type: 'string', default: '8' } } });
const js = buildSync({ entryPoints: [join(import.meta.dirname, 'film.js')], bundle: true, write: false, format: 'iife', loader: { '.json': 'json' } }).outputFiles[0].text, w = +o.size;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] }), p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 700)));
const html = join(import.meta.dirname, 'page.html'); writeFileSync(html, '<style>' + [500, 700, 800].map(k => `@font-face{font-family:Alexandria;font-weight:${k};src:url(../assets/fonts/Alexandria-${k}.ttf)}`).join('') + '</style>');
await p.goto('file://' + html); await p.addScriptTag({ content: js }); await p.evaluate(([w, h]) => window.start(w, h), [w, w * 16 / 9]);
const list = o.at ? o.at.split(',').map(t => Math.round(t * 30)) : [...Array(Math.ceil((o.to - o.from) / o.step)).keys()].map(i => +o.from + i * o.step);
for (const f of list) { const file = join(out, String(f).padStart(4, '0') + '.jpg'); if (existsSync(file)) continue; const t = Date.now(), u = await p.evaluate(([f, n]) => window.render(f, 30, n), [f, +o.passes]); writeFileSync(file, Buffer.from(u.split(',')[1], 'base64')); console.log(f, ((Date.now() - t) / 1000).toFixed(1) + 's'); }
await b.close();
