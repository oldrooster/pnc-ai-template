// LOCALISATION: keep src/game/locales/<lang>.json in step with the game's text. Each file maps the
// default-language text to its translation. Run after writing; translate the empty ones (Claude can).
//   npm run strings              add missing strings (as ""), report missing and stale per language
//   npm run strings -- --prune   also remove strings the game no longer uses
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, ROOT } from './lib/config';
import { allSteps, game } from './lib/gamedata';

const cfg = loadConfig();
const strings = new Set<string>();
for (const { step } of allSteps()) {
  if ('say' in step) strings.add(step.say);
  if ('narrate' in step) strings.add(step.narrate);
  if ('theEnd' in step) strings.add(step.theEnd);
}
for (const d of Object.values(game.dialogue)) for (const n of Object.values(d.nodes)) for (const c of n.choices ?? []) strings.add(c.text);
for (const { room } of Object.values(game.rooms)) { strings.add(room.name); for (const h of room.hotspots ?? []) strings.add(h.name); }
for (const c of Object.values(game.characters)) strings.add(c.name);
for (const i of Object.values(game.items)) strings.add(i.name);
// The engine's own interface text (keep in step with t()/fmt() calls in src/engine).
const UI = ['Look at {a}', 'Use {a}', 'Use {a}...', 'Use {a} on {b}', 'Pick up {a}', 'Talk to {a}', 'Go to {a}', "It's {a}.", 'Empty',
  'Paused', 'Resume', 'Save', 'Load', 'Options', 'Title screen', 'Autosave', 'Slot', 'empty', 'Back', 'Music', 'Sounds', 'Voices',
  'Text size', 'Speed', 'Language', 'Continue', 'New game'];
UI.forEach((s) => strings.add(s));

const dir = path.join(ROOT, 'src/game/locales');
fs.mkdirSync(dir, { recursive: true });
for (const lang of cfg.locales.slice(1)) {
  const file = path.join(dir, `${lang}.json`);
  const table: Record<string, string> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  let added = 0;
  for (const s of strings) if (!(s in table)) { table[s] = ''; added++; }
  const stale = Object.keys(table).filter((k) => !strings.has(k));
  if (process.argv.includes('--prune')) stale.forEach((k) => delete table[k]);
  fs.writeFileSync(file, JSON.stringify(table, null, 1) + '\n');
  const empty = Object.values(table).filter((v) => !v).length;
  console.log(`${lang}: ${strings.size} strings, ${empty} untranslated (${added} new), ${stale.length} stale${process.argv.includes('--prune') ? ' (removed)' : ''}`);
}
if (cfg.locales.length < 2) console.log(`${strings.size} strings. Only one locale in game.config.json: add e.g. "fr" to locales to start a translation.`);
