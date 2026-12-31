import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');
export const die = m => { console.error('✗ ' + m); process.exit(1); };

export function project(name) {
  if (!name) die('اكتب اسم المشروع');
  const dir = join(ROOT, 'projects', name);
  if (!/^[\w-]+$/.test(name) || !existsSync(dir)) die(`ما فيه مشروع بهذا الاسم: ${name}`);
  return dir;
}

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.error) die(r.error.message);
  if (r.status !== 0) die(`${cmd} فشل:\n${(r.stderr || '').trim().split('\n').slice(-15).join('\n')}`);
  return r;
}

export function probe(file) {
  if (!existsSync(file)) die(`الملف غير موجود: ${file}`);
  const j = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).stdout);
  const v = j.streams.find(s => s.codec_type === 'video');
  return { v, audio: j.streams.some(s => s.codec_type === 'audio'), duration: +j.format.duration, size: +j.format.size };
}

// loudnorm prints its measurement as the last JSON block on stderr
export const loudness = stderr => JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
