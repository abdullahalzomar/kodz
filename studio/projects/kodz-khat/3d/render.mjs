// node 3d/render.mjs <out dir> [shot:frames ...] [--size 720] [--passes 12]     e.g. build:0,60,120  or  build  or nothing for everything
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildSync } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const { values: o, positionals: [out, ...want] } = parseArgs({ allowPositionals: true, options: { size: { type: 'string', default: '720' }, passes: { type: 'string', default: '12' } } });
const js = buildSync({ entryPoints: [join(import.meta.dirname, 'shots.js')], bundle: true, write: false, format: 'iife' }).outputFiles[0].text;
const LEN = { tube: 120, build: 180, drops: 40, brake: 40, engine: 40 }, w = +o.size, h = w * 16 / 9;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.setContent('<body></body>'); await p.addScriptTag({ content: js }); await p.evaluate(([w, h]) => window.init(w, h), [w, h]);
for (const j of want.length ? want : Object.keys(LEN)) {
  const [s, fr] = j.split(':'), list = fr ? fr.split(',').map(Number) : [...Array(LEN[s]).keys()];
  for (const f of list) { const file = join(out, `${s}_${String(f).padStart(4, '0')}.jpg`); if (!fr && existsSync(file)) continue; const t = Date.now(), u = await p.evaluate(([s, f, n]) => window.render(s, f, n), [s, f, +o.passes]); writeFileSync(file, Buffer.from(u.split(',')[1], 'base64')); console.log(s, f, ((Date.now() - t) / 1000).toFixed(1) + 's'); }
}
await b.close();
