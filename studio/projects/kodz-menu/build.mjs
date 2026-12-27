// node build.mjs <client>  →  dist/<client>.html, one file with everything inside
import { build } from 'esbuild'; import { readFileSync as rd, writeFileSync, mkdirSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), c = process.argv[2], dir = path.join(here, 'clients', c), p = JSON.parse(rd(dir + '/page.json', 'utf8'));
const js = (await build({ entryPoints: [here + '/app.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', alias: { client: dir }, loader: { '.json': 'json' } })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const fonts = [['Alexandria', 500], ['Alexandria', 700], ['Alexandria', 800], ['Jost', 600], ['Riyal', 400]].map(([f, w]) => `@font-face{font-family:${f};font-weight:${w};src:url(data:font/woff2;base64,${rd(`${here}/fonts/${f}-${w}.woff2`, 'base64')}) format("woff2")}`).join('\n');
const v = { TITLE: p.title, BG: p.bg, PAPER: p.paper, ACCENT: p.accent, NOTE: p.note, ABOUT: p.about, FONTS: fonts, LOGO: rd(dir + '/logo.svg', 'utf8'), SCRIPT: js };
mkdirSync(here + '/dist', { recursive: true }); const out = rd(here + '/index.html', 'utf8').replace(/__([A-Z]+)__/g, (_, k) => v[k]); writeFileSync(`${here}/dist/${c}.html`, out); console.log(`dist/${c}.html`, (out.length / 1e6).toFixed(1), 'MB');
