// VOICES: record every spoken line, a chunk at a time. A recording is found by who says it and its exact
// words, so writing can change freely until it's recorded (a changed line just needs recording again).
//
//   npm run voice -- status                          recorded / missing, per character
//   npm run voice -- chunks [--who pip,gnome] [--where "room garden"] [--size 20]
//        -> art/voice/chunks/cNN.json: { who, text, spoken, voice, speed, file } for each unrecorded line.
//        Edit `spoken` to add delivery tags ("[whispers] Hello?") before recording; text stays as shown.
//   npm run voice -- record c01 [--yes]              generate by API (providers.voice), process, add to manifest
//   npm run voice -- import c01 <urls.txt>           the same from URLs made elsewhere (e.g. the ElevenLabs MCP),
//                                                    one per line, in the chunk's order
//   npm run voice -- prune                           drop manifest entries for lines that no longer exist
// Voice ids: `voice` on each character (src/game/characters.ts); the narrator's: game.config.json audio.narratorVoice.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadConfig, ROOT } from '../lib/config';
import { parseArgs } from '../lib/args';
import { estimate, guard, ledger, p, saveTake } from '../lib/art';
import { game, hash, spokenLines } from '../lib/gamedata';
import { provider } from '../gen/providers';

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opt, has } = parseArgs(rest);
const cfg = loadConfig();
const MANIFEST = path.join(ROOT, 'public/assets/voice/manifest.json');
const CHUNKS = p('voice', 'chunks');

interface ChunkLine { who: string; text: string; spoken: string; voice: string; speed?: number; file: string }

const readManifest = (): Record<string, string> => (fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {});
const writeManifest = (m: Record<string, string>) => {
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(m).sort()), null, 1) + '\n');
};
function voiceOf(who: string): { voice?: string; speed?: number } {
  if (who === 'narrator') return { voice: (cfg.audio as { narratorVoice?: string }).narratorVoice };
  const c = game.characters[who] as { voice?: string; voiceSpeed?: number } | undefined;
  return { voice: c?.voice, speed: c?.voiceSpeed };
}

function chunkFile(name: string) {
  const f = path.join(CHUNKS, `${name.replace(/\.json$/, '')}.json`);
  if (!fs.existsSync(f)) throw new Error(`No chunk ${f} (npm run voice -- chunks)`);
  return f;
}

/** Process one raw recording into the game and the manifest. */
function install(line: ChunkLine, raw: string, manifest: Record<string, string>) {
  const out = path.join(ROOT, 'public/assets/voice', line.file);
  execFileSync('npx', ['tsx', path.join(ROOT, 'tools/audio/cli.ts'), 'voice', raw, out, '--speed', String(line.speed ?? 1)], { stdio: 'ignore' });
  manifest[`${line.who}|${line.text}`] = line.file;
}

async function main() {
  const manifest = readManifest();
  switch (cmd) {
    case 'status': {
      const by: Record<string, { done: number; all: number }> = {};
      for (const l of spokenLines()) {
        const b = (by[l.who] ??= { done: 0, all: 0 });
        b.all++;
        if (manifest[`${l.who}|${l.text}`]) b.done++;
      }
      for (const [who, b] of Object.entries(by)) console.log(`${who.padEnd(14)} ${b.done}/${b.all} recorded${voiceOf(who).voice ? '' : '  (no voice id yet)'}`);
      return;
    }
    case 'chunks': {
      const who = opt('who')?.split(',');
      const where = opt('where');
      const size = Number(opt('size', '20'));
      let skipped = 0;
      const todo = spokenLines().filter((l) => !manifest[`${l.who}|${l.text}`] && (!who || who.includes(l.who)) && (!where || l.where.includes(where)))
        .filter((l) => (voiceOf(l.who).voice ? true : (skipped++, false)));
      fs.rmSync(CHUNKS, { recursive: true, force: true });
      fs.mkdirSync(CHUNKS, { recursive: true });
      for (let i = 0; i < todo.length; i += size) {
        const lines: ChunkLine[] = todo.slice(i, i + size).map((l) => ({ who: l.who, text: l.text, spoken: l.text, ...voiceOf(l.who) as { voice: string; speed?: number }, file: `${l.who}/${hash(`${l.who}|${l.text}`)}.mp3` }));
        fs.writeFileSync(path.join(CHUNKS, `c${String(i / size + 1).padStart(2, '0')}.json`), JSON.stringify(lines, null, 1) + '\n');
      }
      const chars = todo.reduce((n, l) => n + l.text.length, 0);
      return console.log(`${todo.length} lines in ${Math.ceil(todo.length / size)} chunk(s) in ${path.relative(ROOT, CHUNKS)}, ~${chars} characters${skipped ? `; ${skipped} skipped (speaker has no voice id)` : ''}`);
    }
    case 'record': {
      const file = chunkFile(pos[0] ?? '');
      const lines: ChunkLine[] = JSON.parse(fs.readFileSync(file, 'utf8'));
      const e = cfg.providers.voice;
      const chars = lines.reduce((n, l) => n + l.spoken.length, 0);
      guard({ what: `voice ${path.basename(file)} (${e.provider} ${e.model}, ${chars} characters)`, count: lines.length, usd: estimate(e.model, chars) }, has('yes'));
      const prov = provider(e.provider);
      if (!prov.speech) throw new Error(`${e.provider} can't do speech`);
      for (const l of lines) {
        if (manifest[`${l.who}|${l.text}`]) continue;
        const buf = await prov.speech({ key: l.file, model: e.model, prompt: l.spoken, voice: l.voice });
        const raw = saveTake('voice', l.file.replace(/\.mp3$/, '').replace('/', '-'), buf, '.mp3');
        install(l, raw, manifest);
        writeManifest(manifest);
        console.log(`ok ${l.who}: ${l.text.slice(0, 60)}`);
      }
      ledger({ kind: 'voice', provider: e.provider, model: e.model, keys: [path.basename(file)], units: chars, estUsd: estimate(e.model, chars) });
      return markDone(file);
    }
    case 'import': {
      const file = chunkFile(pos[0] ?? '');
      const lines: ChunkLine[] = JSON.parse(fs.readFileSync(file, 'utf8'));
      const urls = fs.readFileSync(pos[1], 'utf8').split('\n').map((u) => u.trim()).filter(Boolean);
      if (urls.length !== lines.length) throw new Error(`${urls.length} URLs for ${lines.length} lines: they must match, in order`);
      for (const [i, l] of lines.entries()) {
        const r = await fetch(urls[i]);
        if (!r.ok) { console.log(`FAILED ${l.who}: ${l.text.slice(0, 50)} (${r.status})`); continue; }
        const raw = saveTake('voice', l.file.replace(/\.mp3$/, '').replace('/', '-'), Buffer.from(await r.arrayBuffer()), '.mp3');
        install(l, raw, manifest);
        console.log(`ok ${l.who}: ${l.text.slice(0, 60)}`);
      }
      writeManifest(manifest);
      return markDone(file);
    }
    case 'prune': {
      const live = new Set(spokenLines().map((l) => `${l.who}|${l.text}`));
      const stale = Object.keys(manifest).filter((k) => !live.has(k));
      for (const k of stale) { console.log(`stale: ${k} -> ${manifest[k]}`); delete manifest[k]; }
      writeManifest(manifest);
      return console.log(`${stale.length} stale entr${stale.length === 1 ? 'y' : 'ies'} removed from the manifest (files left in place)`);
    }
    default:
      console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  }
}

function markDone(file: string) {
  const done = p('voice', 'done');
  fs.mkdirSync(done, { recursive: true });
  const name = `${new Date().toISOString().slice(0, 10)}-${path.basename(file)}`;
  fs.copyFileSync(file, path.join(done, name));
  console.log(`Chunk done: kept as art/voice/done/${name}`);
}

main().catch((e) => { console.error(`ERROR ${(e as Error).message}`); process.exit(1); });
