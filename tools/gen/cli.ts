// GENERATE ASSETS with whichever provider game.config.json names for each kind. Every result lands in
// art/takes/ and the manifest; paid requests go in the ledger; long ones are saved as jobs to collect later.
//
//   npm run gen -- image --kind background --id garden --prompt art/prompts/background/garden.txt --ref guide.png
//        kinds: background | edit | prop | item | character | draft   (--now: skip batch mode; --n 2: takes)
//        The style prompt (design/style.md) is appended and the style reference attached first, except
//        for `edit` (--no-style / --no-style-ref to turn off). Refs: layout guide LAST.
//        --transparent: a real alpha background (models that support it, e.g. gemini-nano-banana-3)
//   npm run gen -- layers --id garden --image <painting> --layer "hedge=the thick green hedge in the bottom left foreground" --layer ...
//        Split a painting into a clean background + one aligned transparent layer per named thing
//        (providers.layers; each layer is billed as an image). Then: npm run img -- layers <dir> --room garden
//   npm run gen -- batch --jobs art/jobs-in/rooms.json     [{ kind, id, prompt, refs, aspect, size }, ...]
//   npm run gen -- video --id pip-walk --image start.png [--end start.png] --prompt "..." [--seconds 2] [--model <id>]
//        --model tries another image-to-video model (it needs a `videoModels` profile and a cost in game.config.json)
//        --set key=value (repeatable) overrides one of the model's input fields, e.g. --set resolution=768P
//        --ref <picture> (repeatable): subject references, "Image 1", "Image 2"... in the prompt (models with a
//        `refs` profile: minimax/h3-max/reference-to-video keeps the start and end frames too)
//   npm run gen -- removebg --in x.png --out y.png
//   npm run gen -- sfx --id door-creak --prompt "..." --seconds 1.5 [--loop] [--n 5 variations, when asked]
//   npm run gen -- music --id garden --prompt "..." [--seconds 60] [--provider fal --model <id>] [--set k=v]
//        any fal model with an `audioModels` profile and a cost in game.config.json (music bake-off: docs/providers.md)
//   npm run gen -- voices                         the ElevenLabs voices on the account
//   npm run gen -- jobs | fetch [job-id]          list / collect work in flight (batches, videos)
//   npm run gen -- master --kind background --id garden [--take <file>]   approve a take (default: newest)
//   npm run gen -- cost                           spending so far, from the ledger
// Over the budget in game.config.json it stops with NEEDS CONFIRMATION (exit 3): ask, then add --yes.
// --dry-run on any paid command prints the plan and cost and sends nothing.
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, ROOT } from '../lib/config';
import { estimate, guard, ledger, p, promptFor, sniffExt, readJobs, readManifest, rel, saveTake, stylePrompt, styleReference, updateManifest, writeJob } from '../lib/art';
import { provider } from './providers';
import { parseArgs } from '../lib/args';
import { listVoices } from './providers/elevenlabs';
import type { AudioProfile, ImageRequest, VideoProfile } from './providers/types';

const [cmd, ...rest] = process.argv.slice(2);
const parsed = parseArgs(rest);
const args: Record<string, string> = new Proxy({}, { get: (_t, k: string) => parsed.opt(k) }) as Record<string, string>;
const refs = parsed.all('ref');
const flags = { has: (n: string) => parsed.has(n) };
const cfg = loadConfig();
const yes = flags.has('yes');
type Entry = { provider: string; model: string; batch?: boolean; size?: string; seconds?: number; input?: Record<string, unknown> };
const entry = (kind: string): Entry => {
  const e = (cfg.providers as unknown as Record<string, Entry>)[kind];
  if (!e) throw new Error(`No providers.${kind} in game.config.json`);
  return { ...e, provider: args.provider ?? e.provider, model: args.model ?? e.model };
};
const need = (name: string) => { if (!args[name]) { console.error(`--${name} is required`); process.exit(1); } return args[name]; };

/** --set key=value (repeatable): override one of the model's input fields (numbers and true/false converted). */
function setArgs() {
  const set: Record<string, unknown> = {};
  for (const kv of parsed.all('set')) {
    const [k, ...v] = kv.split('='); const val = v.join('=');
    set[k] = val === 'true' ? true : val === 'false' ? false : val !== '' && !isNaN(Number(val)) ? Number(val) : val;
  }
  return set;
}

const IMAGE_KINDS = ['background', 'edit', 'prop', 'item', 'character', 'draft'];

function imageRequest(job: { kind: string; id: string; prompt: string; refs?: string[]; aspect?: string; size?: string }, e: Entry): ImageRequest {
  const pr = promptFor(job.kind, job.id, job.prompt);
  const styled = job.kind !== 'edit' && !flags.has('no-style');
  const style = styled ? stylePrompt() : '';
  const styleRef = styled && !flags.has('no-style-ref') ? styleReference() : null;
  const allRefs = [...(styleRef ? [styleRef] : []), ...(job.refs ?? [])].map((r) => path.resolve(r));
  for (const r of allRefs) if (!fs.existsSync(r)) throw new Error(`Missing reference ${r}`);
  updateManifest(job.kind, job.id, (m) => { m.prompt = pr.file; m.refs = allRefs.map(rel); m.provider = e.provider; m.model = e.model; });
  return {
    key: `${job.kind}__${job.id}`,
    prompt: style ? `${pr.text}\n\nStyle: ${style}` : pr.text,
    refs: allRefs,
    aspect: job.aspect ?? (job.kind === 'background' || job.kind === 'edit' ? '16:9' : '1:1'),
    size: job.size ?? e.size,
    model: e.model,
    n: Number(args.n ?? 1),
    input: e.input,
    transparent: flags.has('transparent') || Boolean((e as { transparent?: boolean }).transparent),
  };
}

async function images(jobs: { kind: string; id: string; prompt: string; refs?: string[]; aspect?: string; size?: string }[]) {
  // Group by provider+model (a batch is one model).
  const groups = new Map<string, { e: Entry; reqs: ImageRequest[]; kinds: Record<string, string> }>();
  for (const j of jobs) {
    if (!IMAGE_KINDS.includes(j.kind)) throw new Error(`Unknown kind "${j.kind}" (${IMAGE_KINDS.join(', ')})`);
    const e = entry(j.kind);
    const k = `${e.provider}|${e.model}`;
    const g = groups.get(k) ?? { e, reqs: [], kinds: {} };
    const req = imageRequest(j, e);
    g.reqs.push(req);
    g.kinds[req.key] = j.kind;
    groups.set(k, g);
  }
  for (const { e, reqs } of groups.values()) {
    const prov = provider(e.provider);
    const batch = Boolean(e.batch) && !flags.has('now') && Boolean(prov.imageBatch);
    const count = reqs.reduce((n, r) => n + (r.n ?? 1), 0);
    const usd = reqs.reduce((t, r) => t + estimate(e.model, r.n ?? 1, batch, r.size), 0);
    guard({ what: `${e.provider} ${e.model}${batch ? ' (batch)' : ''}`, count, usd }, yes);
    ledger({ kind: 'image', provider: e.provider, model: e.model, batch, keys: reqs.map((r) => r.key), units: count, estUsd: usd });
    if (batch) {
      const job = await prov.imageBatch!(reqs);
      const id = `${new Date().toISOString().slice(0, 10)}-${reqs[0].key}${reqs.length > 1 ? `-and-${reqs.length - 1}` : ''}`;
      writeJob({ id, kind: 'image', created: new Date().toISOString(), job, ids: Object.fromEntries(reqs.map((r) => [r.key, r.key])), state: 'pending' });
      console.log(`Batch submitted: art/jobs/${id}.json. Collect with: npm run gen -- fetch ${id}  (minutes to hours)`);
    } else {
      for (const r of reqs) {
        if (!prov.image) throw new Error(`${e.provider} can't make images`);
        const outs = await prov.image(r);
        const [kind, id] = r.key.split('__');
        for (const buf of outs) console.log(`Saved ${rel(saveTake(kind, id, buf, '.png'))}`);
      }
    }
  }
}

/** Write a layer split to art/takes/layers/<id>/<stamp>/ as 0-background.png, 1-<name>.png... */
function saveLayers(id: string, bufs: Buffer[], names: string[], source: string, model: string) {
  const dir = p('takes', 'layers', id, new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
  fs.mkdirSync(dir, { recursive: true });
  bufs.forEach((b, i) => fs.writeFileSync(path.join(dir, `${i}-${names[i] ?? `extra-${i}`}${sniffExt(b, '.png')}`), b));
  fs.writeFileSync(path.join(dir, 'layers.json'), JSON.stringify({ source, model, layers: names.slice(0, bufs.length) }, null, 2) + '\n');
  updateManifest('layers', id, (m) => m.takes.push(rel(dir)));
  if (bufs.length !== names.length) console.log(`Note: asked for ${names.length} layers, got ${bufs.length}`);
  console.log(`Saved ${bufs.length} layers in ${rel(dir)}\nNext: npm run img -- layers ${rel(dir)} --room ${id}`);
}

async function fetchJobs(only?: string) {
  const jobs = readJobs().filter((j) => j.state === 'pending' && (!only || j.id === only));
  if (!jobs.length) return console.log(only ? `No pending job ${only}` : 'Nothing in flight.');
  for (const j of jobs) {
    const prov = provider(j.job.provider);
    const r = await prov.fetch!(j.job);
    if (r.state === 'pending') { console.log(`${j.id}: still running`); continue; }
    if (r.state === 'failed') { j.state = 'failed'; j.note = r.error; writeJob(j); console.log(`${j.id}: FAILED ${r.error}`); continue; }
    // Layer splits: gather each split's pictures into one folder.
    const splits = new Map<string, Buffer[]>();
    for (const res of r.results.filter((x) => x.key.startsWith('layers__'))) {
      const base = res.key.split('#')[0];
      if (res.error || !res.data) { console.log(`${base}: ${res.error ?? 'nothing returned'}`); continue; }
      splits.set(base, [...(splits.get(base) ?? []), res.data]);
    }
    for (const [base, bufs] of splits) {
      const info = JSON.parse(j.ids[base] ?? '{}') as { names?: string[]; source?: string };
      saveLayers(base.slice('layers__'.length), bufs, info.names ?? [], info.source ?? '', j.job.model);
    }
    for (const res of r.results.filter((x) => !x.key.startsWith('layers__'))) {
      const key = res.key.replace(/~\d+$/, ''); // extra takes of one request (--n)
      const [kind, id] = key.includes('__') ? key.split('__') : [j.kind, key];
      if (res.error || !res.data) console.log(`${res.key}: ${res.error ?? 'nothing returned'}`);
      else console.log(`Saved ${rel(saveTake(kind, id, res.data, res.ext))}`);
    }
    j.state = 'done';
    writeJob(j);
  }
}

async function main() {
  switch (cmd) {
    case 'image':
      return images([{ kind: need('kind'), id: need('id'), prompt: need('prompt'), refs, aspect: args.aspect, size: args.size }]);
    case 'batch':
      return images(JSON.parse(fs.readFileSync(need('jobs'), 'utf8')));
    case 'layers': {
      const e = entry('layers');
      const id = need('id');
      const image = path.resolve(need('image'));
      const layers = parsed.all('layer').map((l) => {
        const [name, ...d] = l.split('=');
        if (!d.length) throw new Error(`--layer "name=description" (got "${l}")`);
        return { name: name.trim(), description: d.join('=').trim() };
      });
      if (!layers.length) throw new Error('Name at least one --layer "name=description" (foreground things, bottom to top)');
      const count = layers.length + 1;
      const prov = provider(e.provider);
      const batch = Boolean(e.batch) && !flags.has('now') && Boolean(prov.layersBatch);
      guard({ what: `${e.provider} ${e.model} layers${batch ? ' (batch)' : ''} (${layers.map((l) => l.name).join(', ')} + background)`, count, usd: estimate(e.model, count, batch, args.size ?? e.size) }, yes);
      const req = { key: id, image, layers, aspect: args.aspect, size: args.size ?? e.size, model: e.model };
      const names = ['background', ...layers.map((l) => l.name)];
      ledger({ kind: 'layers', provider: e.provider, model: e.model, batch, keys: [id], units: count, estUsd: estimate(e.model, count, batch, args.size ?? e.size) });
      updateManifest('layers', id, (m) => { m.provider = e.provider; m.model = e.model; m.refs = [rel(image)]; });
      if (batch) {
        const job = await prov.layersBatch!(req);
        const jobId = `${new Date().toISOString().slice(0, 10)}-layers-${id}`;
        writeJob({ id: jobId, kind: 'layers', created: new Date().toISOString(), job, ids: { [`layers__${id}`]: JSON.stringify({ names, source: rel(image) }) }, state: 'pending' });
        return console.log(`Batch submitted: art/jobs/${jobId}.json. Collect with: npm run gen -- fetch ${jobId}  (a few minutes, up to 24 h)`);
      }
      if (!prov.layers) throw new Error(`${e.provider} can't split layers`);
      saveLayers(id, await prov.layers(req), names, rel(image), e.model);
      return;
    }
    case 'video': {
      const e = { ...entry('animation') };
      if (args.model) e.model = args.model; // try another model (it needs a videoModels profile and a cost)
      const profile = (loadConfig() as unknown as { videoModels?: Record<string, VideoProfile> }).videoModels?.[e.model];
      if (args.model && !profile) throw new Error(`No videoModels profile for ${e.model} in game.config.json`);
      const seconds = Number(args.seconds ?? e.seconds ?? 5);
      const id = need('id');
      // --set key=value overrides the model's input (numbers and true/false are converted)
      const set = setArgs();
      const input = { ...profile?.input, ...e.input, ...set };
      const res = typeof input.resolution === 'string' ? input.resolution : undefined; // priced by costs[model].bySize
      const unit = (loadConfig().costs as Record<string, { unit?: string }>)[e.model]?.unit;
      const units = unit === 'second' ? seconds : 1;
      const usd = estimate(e.model, units, false, res);
      guard({ what: `${e.provider} ${e.model} video${res ? ` ${res}` : ''}`, count: 1, usd }, yes);
      const prov = provider(e.provider);
      if (!prov.video) throw new Error(`${e.provider} can't make video`);
      const pr = promptFor('animation', id, need('prompt'));
      // refs: --ref (repeatable), subject pictures the prompt calls Image 1, Image 2...
      if (refs.length && !profile?.refs) throw new Error(`${e.model} takes no reference pictures (its videoModels profile has no "refs")`);
      for (const r of refs) if (!fs.existsSync(r)) throw new Error(`Missing reference ${r}`);
      const job = await prov.video({ refs, key: `animation__${id}`, prompt: pr.text, image: need('image'), endImage: args.end, seconds, model: e.model, input: { ...e.input, ...set }, profile });
      ledger({ kind: 'video', provider: e.provider, model: e.model, keys: [id], units, estUsd: usd });
      updateManifest('animation', id, (m) => { m.prompt = pr.file; m.refs = [args.image, args.end, ...refs].filter(Boolean).map((f) => rel(path.resolve(f))); m.provider = e.provider; m.model = e.model; });
      const jobId = `${new Date().toISOString().slice(0, 10)}-animation-${id}`;
      writeJob({ id: jobId, kind: 'animation', created: new Date().toISOString(), job, ids: { [id]: id }, state: 'pending' });
      return console.log(`Video queued: art/jobs/${jobId}.json. Collect with: npm run gen -- fetch ${jobId}`);
    }
    case 'removebg': {
      const e = entry('removeBg');
      const prov = provider(e.provider);
      const out = need('out');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, await prov.removeBackground!(need('in'), e.model));
      ledger({ kind: 'removebg', provider: e.provider, model: e.model, keys: [args.in], units: 1, estUsd: estimate(e.model, 1) });
      return console.log(`Saved ${out}`);
    }
    case 'sfx':
    case 'music': {
      const e = entry(cmd);
      const id = need('id');
      const seconds = Number(args.seconds ?? (cmd === 'music' ? cfg.audio.musicSeconds : NaN));
      if (!Number.isFinite(seconds)) throw new Error('--seconds is required for sfx (without it clips come out 0.5-2 s)');
      // --model tries another model on the provider (fal: it needs an `audioModels` profile and a cost; --loop
      // uses the model's own seamless-loop switch if its profile names one)
      const profile = (cfg as unknown as { audioModels?: Record<string, AudioProfile> }).audioModels?.[e.model];
      if (args.model && e.provider === 'fal' && !profile) throw new Error(`No audioModels profile for ${e.model} in game.config.json`);
      const set = setArgs();
      const unit = (cfg.costs as Record<string, { unit?: string }>)[e.model]?.unit;
      const units = unit === 'second' || unit === undefined ? seconds : 1;
      const n = Math.max(1, Number(args.n ?? 1)); // variations to choose from (one take is the rule unless asked)
      const usd = e.provider === 'local' ? 0 : n * estimate(e.model, units); // a self-hosted server costs nothing
      guard({ what: `${e.provider} ${e.model} ${cmd}`, count: n, usd }, yes);
      const pr = promptFor(cmd, id, need('prompt'));
      const prov = provider(e.provider);
      const fn = cmd === 'sfx' ? prov.sfx : prov.music;
      if (!fn) throw new Error(`${e.provider} can't make ${cmd}`);
      for (let i = 0; i < n; i++) {
        const buf = await fn({ key: id, model: e.model, prompt: pr.text, seconds, loop: flags.has('loop'), input: { ...e.input, ...set }, profile });
        ledger({ kind: cmd, provider: e.provider, model: e.model, keys: [id], units, estUsd: usd / n });
        updateManifest(cmd, id, (m) => { m.prompt = pr.file; m.provider = e.provider; m.model = e.model; });
        const head = buf.subarray(0, 8).toString('latin1');
        const ext = head.startsWith('RIFF') ? '.wav' : head.slice(4) === 'ftyp' ? '.m4a' : head.startsWith('OggS') ? '.ogg' : head.startsWith('fLaC') ? '.flac' : '.mp3';
        console.log(`Saved ${rel(saveTake(cmd, id, buf, ext))}`);
      }
      return;
    }
    case 'voices': {
      for (const v of await listVoices()) console.log(`${v.voice_id}  ${v.name}  ${Object.values(v.labels ?? {}).join(', ')}`);
      return;
    }
    case 'jobs':
      for (const j of readJobs()) console.log(`${j.id}  ${j.state}  ${j.job.provider} ${j.job.model}  ${j.job.keys.join(', ')}${j.note ? `  (${j.note})` : ''}`);
      return;
    case 'fetch':
      return fetchJobs(parsed.pos[0]);
    case 'master': {
      const kind = need('kind'), id = need('id');
      const m = readManifest()[`${kind}/${id}`];
      const take = args.take ?? m?.takes.at(-1);
      if (!take) throw new Error(`No takes for ${kind}/${id}`);
      const src = path.resolve(ROOT, take);
      const dest = p('masters', kind, `${id}${path.extname(src)}`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      updateManifest(kind, id, (e) => (e.master = rel(dest)));
      return console.log(`Master: ${rel(dest)}`);
    }
    case 'cost': {
      const f = p('ledger.jsonl');
      if (!fs.existsSync(f)) return console.log('No spending yet.');
      const rows = fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      const by: Record<string, number> = {};
      for (const r of rows) by[`${r.provider} ${r.model}`] = (by[`${r.provider} ${r.model}`] ?? 0) + (Number.isFinite(r.estUsd) ? r.estUsd : 0);
      for (const [k, v] of Object.entries(by)) console.log(`${k}: ~$${v.toFixed(2)}`);
      return console.log(`Total: ~$${Object.values(by).reduce((a, b) => a + b, 0).toFixed(2)} over ${rows.length} requests (estimates)`);
    }
    default:
      console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  }
}

main().catch((e) => { console.error(`ERROR ${(e as Error).message}`); process.exit(1); });
