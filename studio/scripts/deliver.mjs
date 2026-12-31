// npm run deliver -- <project> [file] [--loop 2-9.6] [--master]
// Writes the files the portfolio page uses: <name>.mp4, loop-<name>.mp4, loop-<name>.jpg
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { die, loudness, probe, project, run } from './lib.mjs';

const { values: o, positionals: [name, given] } = parseArgs({ allowPositionals: true, options: { loop: { type: 'string' }, master: { type: 'boolean' } } });
const dir = project(name), renders = join(dir, 'renders');
let src = given && join(dir, given);
if (!src) {
  let all = []; try { all = readdirSync(renders).filter(f => /\.(mp4|mov)$/.test(f)); } catch {}
  if (!all.length) die('ما فيه تصدير بعد، شغّل render أو cut');
  src = all.map(f => join(renders, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}
const p = probe(src), out = join(dir, 'out');
const [a, z] = o.loop ? o.loop.split('-').map(Number) : [0, Math.min(8, p.duration)];
if (!(z > a) || z > p.duration + 0.05) die(`مدى اللوب غلط، طول الفيلم ${p.duration.toFixed(2)}s`);
mkdirSync(out, { recursive: true });

const ff = (...args) => run('ffmpeg', ['-hide_banner', '-y', ...args]);
const x264 = crf => ['-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
const small = p.v.width >= p.v.height ? 'scale=-2:540' : 'scale=540:-2';
const film = join(out, `${name}.mp4`), loop = join(out, `loop-${name}.mp4`), still = join(out, `loop-${name}.jpg`);

ff('-i', src, ...x264('20'), '-c:a', 'aac', '-b:a', '192k', film);
ff('-ss', `${a}`, '-t', `${z - a}`, '-i', src, '-an', '-vf', small, ...x264('25'), loop);
ff('-i', loop, '-frames:v', '1', '-q:v', '3', '-update', '1', still);
const files = [film, loop, still];
if (o.master) {
  const mov = join(out, `${name}-master.mov`);
  ff('-i', src, '-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', '-c:a', 'pcm_s24le', mov);
  files.push(mov);
}
for (const f of files) console.log(`✓ ${f}  ${(statSync(f).size / 1e6).toFixed(2)}MB`);
if (p.audio) {
  const m = loudness(run('ffmpeg', ['-hide_banner', '-i', film, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-']).stderr);
  console.log(`  الصوت ${m.input_i} LUFS، الذروة ${m.input_tp} dBTP`);
} else console.log('  الفيلم بدون صوت');
