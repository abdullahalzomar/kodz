// npm run new -- <name> [tall|wide|square]
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, die } from './lib.mjs';

const SIZES = { tall: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] };
const [name, shape = 'tall'] = process.argv.slice(2);
if (!name || !/^[\w-]+$/.test(name)) die('الاسم بحروف إنجليزية وأرقام وشرطات فقط');
if (!SIZES[shape]) die('المقاس: tall أو wide أو square');
const dir = join(ROOT, 'projects', name);
if (existsSync(dir)) die(`المشروع موجود: ${name}`);

const [w, h] = SIZES[shape];
// vertical text sits in the area TikTok, Reels and Shorts all leave clear (`npm run check` enforces it)
const place = shape === 'tall' ? 'align-content:start;padding:290px 192px 0 96px' : 'align-content:center;padding:0 8%';
cpSync(join(ROOT, 'template'), dir, { recursive: true });
cpSync(join(ROOT, 'fonts'), join(dir, 'assets/fonts'), { recursive: true });
cpSync(join(ROOT, 'node_modules/gsap/dist/gsap.min.js'), join(dir, 'assets/gsap.min.js'));
mkdirSync(join(dir, 'footage'));
for (const f of ['index.html', 'cut.json']) {
  const p = join(dir, f);
  writeFileSync(p, readFileSync(p, 'utf8').replaceAll('{{W}}', w).replaceAll('{{H}}', h).replaceAll('{{PLACE}}', place));
}
console.log(`✓ projects/${name} (${w}×${h})`);
