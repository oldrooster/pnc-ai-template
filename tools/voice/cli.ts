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
//   npm run voice -- script                          every spoken line, for any TTS (or a voice actor):
//       art/voice/script.json and script.csv { id, who, voice, text, file, recorded, places } and script.md
//       (by character). `file` is where the recording goes: name a recording made anywhere <id> or <hash>.
//   npm run voice -- import-dir <folder>             install every audio file whose name has a line's id
//                                                    (pip-1a2b3c4d.wav) or hash: recordings from any TTS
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
    case 'script': {
      // Provider-neutral: what to say, who says it, and where its recording goes. Regenerate any time.
      const lines = spokenLines().map((l) => {
        const h = hash(`${l.who}|${l.text}`);
        return { id: `${l.who}-${h}`, who: l.who, voice: voiceOf(l.who).voice ?? '', text: l.text, file: `${l.who}/${h}.mp3`, recorded: Boolean(manifest[`${l.who}|${l.text}`]), places: l.places };
      });
      const dir = p('voice');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'script.json'), JSON.stringify(lines, null, 1) + '\n');
      const q = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
      fs.writeFileSync(path.join(dir, 'script.csv'), ['id,who,voice,text,file,recorded,places', ...lines.map((l) => [l.id, l.who, l.voice, l.text, l.file, l.recorded ? 'yes' : 'no', l.places.join('; ')].map(q).join(','))].join('\n') + '\n');
      const md = ['# Voice script', '', 'Every spoken line, by character (generated by `npm run voice -- script`; do not edit: change the game data).',
        'Name each recording by its id (e.g. `pip-1a2b3c4d.wav`) and run `npm run voice -- import-dir <folder>`.', ''];
      const whos = [...new Set(lines.map((l) => l.who))];
      for (const who of whos) {
        const mine = lines.filter((l) => l.who === who);
        const name = (game.characters[who] as { name?: string } | undefined)?.name ?? who;
        const design = fs.existsSync(path.join(ROOT, 'design/characters', `${who}.md`)) ? ` How they talk: design/characters/${who}.md.` : '';
        md.push(`## ${name} (\`${who}\`): ${mine.length} lines, ${mine.reduce((n, l) => n + l.text.length, 0)} characters`, '',
          `Voice: ${voiceOf(who).voice || '(not chosen yet)'}.${design}`, '');
        for (const l of mine) md.push(`- \`${l.id}\`${l.recorded ? ' (recorded)' : ''} ${l.text}  _(${l.places.join('; ')})_`);
        md.push('');
      }
      fs.writeFileSync(path.join(dir, 'script.md'), md.join('\n'));
      const chars = lines.reduce((n, l) => n + l.text.length, 0);
      return console.log(`${lines.length} lines (${whos.map((w) => `${w} ${lines.filter((l) => l.who === w).length}`).join(', ')}), ~${chars} characters, ${lines.filter((l) => l.recorded).length} recorded -> art/voice/script.{json,csv,md}`);
    }
    case 'import-dir': {
      // Recordings made anywhere (another TTS, a voice actor): matched to lines by the id or hash in the file name.
      const dir = pos[0];
      if (!dir || !fs.existsSync(dir)) throw new Error('import-dir <folder> (files named by line id, e.g. pip-1a2b3c4d.wav)');
      const byHash = new Map(spokenLines().map((l) => [hash(`${l.who}|${l.text}`), l]));
      const files = (fs.readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.(mp3|wav|m4a|ogg|flac|opus)$/i.test(f));
      let n = 0;
      for (const f of files) {
        const h = path.basename(f).match(/[0-9a-f]{8}/i)?.[0]?.toLowerCase();
        const l = h ? byHash.get(h) : undefined;
        if (!l) { console.log(`skip ${f}: no line with that id (renamed or reworded? npm run voice -- script)`); continue; }
        const v = voiceOf(l.who);
        const line: ChunkLine = { who: l.who, text: l.text, spoken: l.text, voice: v.voice ?? '', speed: v.speed, file: `${l.who}/${h}.mp3` };
        const raw = saveTake('voice', `${l.who}-${h}`, fs.readFileSync(path.join(dir, f)), path.extname(f).toLowerCase());
        install(line, raw, manifest);
        n++;
        console.log(`ok ${l.who}: ${l.text.slice(0, 60)}`);
      }
      writeManifest(manifest);
      return console.log(`${n} of ${files.length} file(s) installed`);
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
