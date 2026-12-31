// What the deck and the storyboard share: fonts, material filters, numbers, and Chrome.
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { ROOT } from '../scripts/lib.mjs';

export const exec = promisify(execFile);
export const ar = t => String(t).replace(/\d/g, c => '٠١٢٣٤٥٦٧٨٩'[c]).replace(/(?<=[٠-٩])\.(?=[٠-٩])/g, '٫');
export const h = t => String(t ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`).replace(/\*([^*]+)\*/g, '<b>$1</b>');
export const logo = '<svg class="lg" viewBox="0 0 206 56"><path d="M6 52V4M38 5L10 28L39 51M72 8A20 20 0 1 1 71.9 8H73M108 48V8H122A20 20 0 0 1 122 48H104M160 8H196L164 48H202"/></svg>';

const face = (fam, f, w) => `@font-face{font-family:'${fam}';font-weight:${w};src:url(${pathToFileURL(f).href})}`, disp = join(ROOT, 'fonts/display');
// Alexandria for reading, and the display faces by file name: aref-ruqaa, lalezar, kufam, rakkas, jomhuria, baloo-bhaijaan-2, marhey, reem-kufi, changa, el-messiri
export const fonts = [400, 500, 700, 800].map(w => face('Alexandria', join(ROOT, `fonts/Alexandria-${w}.ttf`), w)).join('')
  + readdirSync(disp).filter(f => f.endsWith('.woff2')).map(f => face(f.split('-arabic')[0], join(disp, f), '100 900')).join('');

// materials for a big word or a drawn shape: filter:url(#clay), #fuzz or #ink
export const filters = `<svg width="0" height="0" style="position:absolute"><defs>
<filter id="clay" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="13" result="s"/><feGaussianBlur in="s" stdDeviation="9" result="b"/><feTurbulence type="fractalNoise" baseFrequency=".012 .16" numOctaves="2" seed="9" result="g"/><feColorMatrix in="g" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .22 0 0 0 0" result="ga"/><feComposite in="b" in2="ga" operator="arithmetic" k2="1" k3=".5" result="m"/><feDiffuseLighting in="m" surfaceScale="9" diffuseConstant="1.05" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting><feComposite in="s" in2="l" operator="arithmetic" k1="1.18" k2=".08" result="c"/><feComposite in="c" in2="s" operator="in" result="body"/><feDropShadow in="body" dx="8" dy="16" stdDeviation="9" flood-color="#000" flood-opacity=".38"/></filter>
<filter id="fuzz" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".22" numOctaves="3" seed="7" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="34" xChannelSelector="R" yChannelSelector="G" result="s"/><feColorMatrix in="t" values=".9 0 0 0 .32 .9 0 0 0 .32 .9 0 0 0 .32 0 0 0 0 1" result="g"/><feBlend in="s" in2="g" mode="multiply" result="c"/><feComposite in="c" in2="s" operator="in" result="body"/><feDropShadow in="body" dx="4" dy="12" stdDeviation="10" flood-color="#17265A" flood-opacity=".3"/></filter>
<filter id="ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="3" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="9"/></filter></defs></svg>`;

export const chrome = (...args) => exec(process.env.CHROME_PATH || 'google-chrome', ['--headless', '--no-sandbox', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--allow-file-access-from-files', '--hide-scrollbars', ...args], { maxBuffer: 1 << 28 });
