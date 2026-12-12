// DOCTOR: is this machine ready? Checks tools and keys (names only, never values).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, loadEnv, ROOT } from './lib/config';

loadEnv();
let bad = 0;
const ok = (good: boolean, label: string, fix = '') => { console.log(`${good ? 'ok  ' : 'MISS'} ${label}${good || !fix ? '' : `  -> ${fix}`}`); if (!good) bad++; };
const runs = (cmd: string, args: string[]) => !spawnSync(cmd, args, { stdio: 'ignore' }).error && spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;

ok(Number(process.versions.node.split('.')[0]) >= 20, `Node ${process.versions.node}`, 'Node 20+');
ok(fs.existsSync(path.join(ROOT, 'node_modules/phaser')), 'npm packages', 'npm install');
ok(runs('ffmpeg', ['-version']), 'ffmpeg (audio processing, video frames)', 'sudo apt install ffmpeg');
ok(runs('git', ['lfs', 'version']), 'git-lfs (art masters, game assets)', 'sudo apt install git-lfs && git lfs install');
const pw = path.join(process.env.HOME ?? '', '.cache/ms-playwright');
ok(fs.existsSync(pw) && fs.readdirSync(pw).some((d) => d.startsWith('chromium')), 'Playwright Chromium (npm test)', 'npx playwright install --only-shell chromium');
const cfg = loadConfig();
const used = new Set(Object.values(cfg.providers as Record<string, { provider?: string }>).map((p) => p.provider).filter(Boolean));
const keyFor: Record<string, string> = { gemini: 'GEMINI_API_KEY', fal: 'FAL_KEY', elevenlabs: 'ELEVENLABS_API_KEY' };
for (const prov of [...used].filter((p) => p !== 'local')) ok(Boolean(process.env[keyFor[prov!]]), `${keyFor[prov!]} (providers using ${prov})`, 'add it to .env (never paste keys in chat)');
if (used.has('local')) { // a self-hosted audio server: no key, but it must answer
  const url = process.env.LOCAL_AUDIO_URL ?? (cfg as unknown as { local?: { url?: string } }).local?.url ?? '';
  const up = spawnSync('curl', ['-sf', '-m', '10', `${url.replace(/\/$/, '')}/health`]).status === 0;
  ok(up, `local audio server ${url} (providers using local)`, 'start the server, or point local.url / LOCAL_AUDIO_URL at it');
}
ok(fs.existsSync(path.join(ROOT, cfg.art.styleReference)), `style reference ${cfg.art.styleReference}`, 'make one with the pnc-style skill');
console.log(bad ? `${bad} thing(s) to fix.` : 'All good.');
