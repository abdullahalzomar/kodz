// npm run cut -- <project> [--draft]
// Reads projects/<project>/cut.json and writes renders/cut.mp4
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, die, loudness, probe, project, run } from './lib.mjs';

const [name, ...flags] = process.argv.slice(2);
const dir = project(name), draft = flags.includes('--draft');
const c = JSON.parse(readFileSync(join(dir, 'cut.json'), 'utf8'));
const { size: [W, H], fps = 30, clips = [], music, voice, subs, lut, lufs = -14 } = c;
if (!clips.length) die('cut.json ما فيه لقطات');

const inputs = [], V = [], A = [];
const add = (...a) => inputs.push(a) - 1;
const snap = t => Math.round(t * fps) / fps; // whole frames, so picture and sound never drift
const file = f => join(dir, f);
const AF = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';

let total = 0;
clips.forEach((k, i) => {
  const src = probe(file(k.src)), speed = k.speed ?? 1, from = k.in ?? 0, still = /\.(png|jpe?g|webp)$/i.test(k.src);
  if (!src.v) die(`${k.src} ما فيه صورة`);
  if (still && !(k.out > from)) die(`${k.src} صورة ثابتة، حدد لها out`);
  const to = k.out ?? src.duration;
  if (!(to > from)) die(`اللقطة ${i + 1}: out لازم يكون بعد in`);
  if (!still && to > src.duration + 1 / fps) die(`اللقطة ${i + 1}: out (${to}) أطول من الملف (${src.duration.toFixed(2)})`);
  const d = snap((to - from) / speed);
  const fade = i ? snap(k.fade ?? 0) : 0;
  if (fade && fade >= Math.min(d, total)) die(`اللقطة ${i + 1}: fade أطول من اللقطة`);

  const n = still ? add('-loop', '1', '-framerate', `${fps}`, '-t', `${to - from}`, '-i', file(k.src))
                  : add('-ss', `${from}`, '-t', `${to - from}`, '-i', file(k.src));
  const fit = k.fit === 'contain'
    ? `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:-1:-1`
    : `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}`;
  V.push(`[${n}:v]setpts=(PTS-STARTPTS)/${speed},fps=${fps},${fit},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=1,trim=duration=${d},setpts=PTS-STARTPTS,settb=AVTB[v${i}]`);

  // atempo takes 0.5–100, so slower speeds are chained
  let tempo = '', s = speed;
  while (s < 0.5) { tempo += 'atempo=0.5,'; s /= 0.5; }
  if (s !== 1) tempo += `atempo=${s},`;
  A.push(src.audio
    ? `[${n}:a]${AF},${tempo}volume=${k.volume ?? 1},apad,atrim=duration=${d},asetpts=PTS-STARTPTS[a${i}]`
    : `anullsrc=r=48000:cl=stereo,atrim=duration=${d},${AF}[a${i}]`);

  if (i) {
    const pv = i === 1 ? 'v0' : `vj${i - 1}`, pa = i === 1 ? 'a0' : `aj${i - 1}`;
    V.push(fade
      ? `[${pv}][v${i}]xfade=transition=${k.transition ?? 'fade'}:duration=${fade}:offset=${snap(total - fade)},fps=${fps},settb=AVTB[vj${i}]`
      : `[${pv}][v${i}]concat=n=2:v=1:a=0,fps=${fps},settb=AVTB[vj${i}]`);
    A.push(fade ? `[${pa}][a${i}]acrossfade=d=${fade}[aj${i}]` : `[${pa}][a${i}]concat=n=2:v=0:a=1[aj${i}]`);
  }
  total = snap(total + d - fade);
});

const last = clips.length - 1;
let pic = last ? `vj${last}` : 'v0', snd = last ? `aj${last}` : 'a0';

mkdirSync(file('renders'), { recursive: true });
const finish = [];
if (lut) finish.push(`lut3d=file='${lut}'`);
if (subs) {
  if (!existsSync(file(subs))) die(`ملف الترجمة غير موجود: ${subs}`);
  writeFileSync(file('renders/subs.ass'), toAss(readFileSync(file(subs), 'utf8')));
  finish.push(`ass=renders/subs.ass:fontsdir='${relative(dir, join(ROOT, 'fonts'))}'`);
}
V.push(`[${pic}]${finish.concat('format=yuv420p').join(',')}[vout]`);

if (voice) {
  const n = add('-i', file(voice.src)); probe(file(voice.src));
  const ms = Math.round((voice.at ?? 0) * 1000);
  A.push(`[${n}:a]${AF},volume=${voice.volume ?? 1},adelay=${ms}:all=1,apad,atrim=duration=${total}[vo]`);
  A.push(`[${snd}][vo]amix=inputs=2:duration=first:normalize=0[talk]`);
  snd = 'talk';
}
if (music) {
  const n = add('-stream_loop', '-1', '-i', file(music.src)); probe(file(music.src));
  const out = Math.min(music.fadeOut ?? 1.5, total);
  A.push(`[${n}:a]${AF},atrim=duration=${total},volume=${music.volume ?? 0.35},afade=t=out:st=${total - out}:d=${out}[mu]`);
  if (music.duck ?? true) {
    A.push(`[${snd}]asplit[fg][key]`, `[mu][key]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[bed]`);
    A.push(`[fg][bed]amix=inputs=2:duration=first:normalize=0[mix]`);
  } else A.push(`[${snd}][mu]amix=inputs=2:duration=first:normalize=0[mix]`);
  snd = 'mix';
}

const ff = args => run('ffmpeg', ['-hide_banner', '-y', ...inputs.flat(), ...args], { cwd: dir });
const target = `loudnorm=I=${lufs}:TP=-1.5:LRA=11`;

// first pass measures the mix, second applies a clean gain to reach the target
const m = loudness(ff(['-filter_complex', [...A, `[${snd}]${target}:print_format=json[o]`].join(';'), '-map', '[o]', '-f', 'null', '-']).stderr);
const tail = Number.isFinite(+m.input_i) && +m.input_i > -60
  ? `${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`
  : 'anull'; // silent film

const out = file('renders/cut.mp4');
ff(['-filter_complex', [...V, ...A, `[${snd}]${tail}[aout]`].join(';'), '-map', '[vout]', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '26' : '16', '-r', `${fps}`,
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:a', 'aac', '-b:a', '256k', '-t', `${total}`, '-movflags', '+faststart', out]);
rmSync(file('renders/subs.ass'), { force: true });
console.log(`✓ ${relative(process.cwd(), out)}  ${W}×${H}  ${total.toFixed(2)}s`);

function toAss(srt) {
  const px = Math.round(Math.min(W, H) * 0.08), side = Math.round(W * (H > W ? 0.178 : 0.1));
  const low = Math.round(H * (H > W ? 0.35 : 0.08)); // on vertical, clear of the platform's own buttons and caption
  const t = s => { const [h, mm, r] = s.trim().split(':'); return `${+h}:${mm}:${r.replace(',', '.').slice(0, 5)}`; };
  const lines = srt.replace(/^\uFEFF/, '').replace(/\r/g, '').trim().split(/\n\s*\n/).map(b => {
    const l = b.split('\n'), i = l.findIndex(x => x.includes('-->'));
    if (i < 0) die(`سطر ترجمة بدون توقيت: ${l[0]}`);
    const [a, z] = l[i].split('-->');
    return `Dialogue: 0,${t(a)},${t(z)},S,,0,0,0,,${l.slice(i + 1).join('\\N').replace(/<[^>]+>|[{}]/g, '')}`;
  });
  // Encoding -1 lets libass pick the direction from the text, which Arabic punctuation needs
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,Alexandria,${px},&H00ECEFF1,&H00ECEFF1,&H00080708,&H80000000,-1,0,0,0,100,100,0,0,1,${(px * 0.09).toFixed(1)},0,2,${side},${side},${low},-1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join('\n')}
`;
}
