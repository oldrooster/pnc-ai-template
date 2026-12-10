// ART BOOKKEEPING, so any asset can be traced, regenerated or collected by a later session:
//   art/prompts/<kind>/<id>.txt   the exact prompt sent (git)
//   art/takes/<kind>/<id>/...      every generation, kept locally (gitignored)
//   art/masters/<kind>/<id>.<ext>  the approved original, full size (Git LFS)
//   art/manifest.json              per asset: prompt, refs, provider, model, takes, master, game file (git)
//   art/ledger.jsonl               one line per paid request, with its estimated cost (git)
//   art/jobs/<job>.json            work still in flight (a batch, a queued video): `npm run gen -- fetch`
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadConfig } from './config';

export const ART = path.join(ROOT, 'art');
export const p = (...parts: string[]) => path.join(ART, ...parts);
export const rel = (f: string) => path.relative(ROOT, f);

export interface ManifestEntry {
  kind: string;
  id: string;
  prompt?: string;
  refs?: string[];
  provider?: string;
  model?: string;
  takes: string[];
  master?: string;
  output?: string[];
  notes?: string;
  updated: string;
}

const manifestFile = p('manifest.json');
export function readManifest(): Record<string, ManifestEntry> {
  return fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
}
export function updateManifest(kind: string, id: string, change: (e: ManifestEntry) => void) {
  const m = readManifest();
  const key = `${kind}/${id}`;
  const e = (m[key] ??= { kind, id, takes: [], updated: '' });
  change(e);
  e.updated = new Date().toISOString();
  fs.mkdirSync(ART, { recursive: true });
  fs.writeFileSync(manifestFile, JSON.stringify(sortKeys(m), null, 2) + '\n');
}
const sortKeys = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

export function ledger(entry: Record<string, unknown>) {
  fs.mkdirSync(ART, { recursive: true });
  fs.appendFileSync(p('ledger.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

/** Estimated USD for some units of a model (from game.config.json costs), by image size where priced so. */
export function estimate(model: string, units: number, batch = false, size?: string): number {
  const c = (loadConfig().costs as Record<string, { usd: number; batchUsd?: number; bySize?: Record<string, number>; batchFactor?: number } | string>)[model];
  if (!c || typeof c === 'string') return NaN;
  const each = (size ? c.bySize?.[size] : undefined) ?? c.usd;
  if (!batch) return units * each;
  return units * (c.batchFactor !== undefined ? each * c.batchFactor : c.batchUsd ?? each);
}

/** The budget guard: stop and ask before a request over the limits, unless --yes. */
export function guard(plan: { what: string; count: number; usd: number }, yes: boolean) {
  const b = loadConfig().budget;
  if (process.argv.includes('--dry-run')) {
    console.log(`DRY RUN: ${plan.what}: ${plan.count} item(s), ${Number.isFinite(plan.usd) ? `~$${plan.usd.toFixed(2)}` : 'unknown cost'}. Nothing sent.`);
    process.exit(0);
  }
  const over = plan.count > b.confirmAboveCount || (Number.isFinite(plan.usd) ? plan.usd > b.confirmAboveUsd : plan.count > 1);
  const cost = Number.isFinite(plan.usd) ? `~$${plan.usd.toFixed(2)}` : 'unknown cost (add the model to game.config.json costs)';
  if (over && !yes) {
    console.log(`NEEDS CONFIRMATION: ${plan.what}: ${plan.count} item(s), ${cost}.\nAsk the user, then rerun with --yes.`);
    process.exit(3);
  }
  console.log(`${plan.what}: ${plan.count} item(s), ${cost}`);
}

/** The real file type from its first bytes (providers sometimes send JPEG when PNG was expected). */
export function sniffExt(data: Buffer, fallback: string): string {
  if (data[0] === 0xff && data[1] === 0xd8) return '.jpg';
  if (data[0] === 0x89 && data[1] === 0x50) return '.png';
  if (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return '.webp';
  return fallback;
}

export function saveTake(kind: string, id: string, data: Buffer, ext: string): string {
  if (['.png', '.jpg', '.webp'].includes(ext)) ext = sniffExt(data, ext);
  const dir = p('takes', kind, id);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  let n = 1;
  let file: string;
  do file = path.join(dir, `${stamp}-${n++}${ext}`); while (fs.existsSync(file));
  fs.writeFileSync(file, data);
  updateManifest(kind, id, (e) => e.takes.push(rel(file)));
  return file;
}

/** Write a prompt to art/prompts/<kind>/<id>.txt (if given as text) and return its text and file. */
export function promptFor(kind: string, id: string, given: string): { text: string; file: string } {
  if (fs.existsSync(given)) return { text: fs.readFileSync(given, 'utf8').trim(), file: rel(path.resolve(given)) };
  const file = p('prompts', kind, `${id}.txt`);
  if (!process.argv.includes('--dry-run')) { // a dry run writes nothing
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, given.trim() + '\n');
  }
  return { text: given.trim(), file: rel(file) };
}

/** The style prompt: the text between <!-- style:start --> and <!-- style:end --> in the style doc. */
export function stylePrompt(): string {
  const doc = path.join(ROOT, loadConfig().art.styleDoc);
  if (!fs.existsSync(doc)) return '';
  const m = fs.readFileSync(doc, 'utf8').match(/<!-- style:start -->([\s\S]*?)<!-- style:end -->/);
  return m ? m[1].replace(/^>\s?/gm, '').replace(/\s+/g, ' ').trim() : '';
}

export function styleReference(): string | null {
  const f = path.join(ROOT, loadConfig().art.styleReference);
  return fs.existsSync(f) ? f : null;
}

// ---- jobs in flight
export interface JobFile { id: string; kind: string; created: string; job: import('../gen/providers/types').PendingJob; ids: Record<string, string>; state: 'pending' | 'done' | 'failed'; note?: string }
export function writeJob(j: JobFile) {
  fs.mkdirSync(p('jobs'), { recursive: true });
  fs.writeFileSync(p('jobs', `${j.id}.json`), JSON.stringify(j, null, 2) + '\n');
}
export function readJobs(): JobFile[] {
  const dir = p('jobs');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}
