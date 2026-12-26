// npm run render -- <project> [any hyperframes option]
import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, project } from './lib.mjs';

const [cmd, name, ...rest] = process.argv.slice(2);
const env = { ...process.env };
// the cloud container ships a headless shell, which captures frames faster than full Chrome
const [shell] = globSync('/opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell');
if (shell && !env.HYPERFRAMES_BROWSER_PATH) env.HYPERFRAMES_BROWSER_PATH = shell;
const r = spawnSync(join(ROOT, 'node_modules/.bin/hyperframes'), [cmd, ...rest], { cwd: project(name), stdio: 'inherit', env });
process.exit(r.status ?? 1);
