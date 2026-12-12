// VALIDATE the game's data without running it: cheap, text-only, run after every change.
//   npm run validate            errors (broken references, unsolvable puzzles) and warnings
//   npm run validate -- --art   also list art and audio files the data names but that don't exist yet
// Exit code 1 if there are errors. Output is one line per problem.
import fs from 'node:fs';
import path from 'node:path';
import type { Choice, Cond, Step } from '../src/engine/types';
import { pointInPolygon } from '../src/engine/nav';
import { ROOT } from './lib/config';
import { allSteps, game } from './lib/gamedata';

const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);
const list = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

const flagsRead = new Map<string, string>();
const flagsSet = new Set<string>();
const itemsNeeded = new Map<string, string>();
const itemsGiven = new Set<string>(game.startItems ?? []);
const assets = new Map<string, string>();

function cond(where: string, c: Cond | undefined) {
  if (!c) return;
  for (const f of [...list(c.if), ...list(c.unless)]) if (!flagsRead.has(f)) flagsRead.set(f, where);
  for (const i of [...list(c.has), ...list(c.lacks)]) {
    if (!game.items[i]) err(`${where}: condition names unknown item "${i}"`);
  }
  for (const i of list(c.has)) if (!itemsNeeded.has(i)) itemsNeeded.set(i, where);
  for (const r of list(c.inRoom)) if (!game.rooms[r]) err(`${where}: inRoom names unknown room "${r}"`);
}
const spotIn = (room: string, spot: unknown, where: string) => {
  if (typeof spot === 'string' && game.rooms[room] && !game.rooms[room].geo.spots[spot]) err(`${where}: room ${room} has no spot "${spot}"`);
};

// ---- game-wide sounds
for (const [k, f] of Object.entries(game.sounds ?? {})) if (f) assets.set(`sfx/${f}`, `sounds.${k}`);

const fallbacks: string[] = []; // look/use responses nobody wrote (pnc-dialogue: every one deserves a line)

// ---- rooms
for (const [id, { room, geo }] of Object.entries(game.rooms)) {
  const w = `room ${id}`;
  if (room.id !== id) err(`${w}: its id is "${room.id}"`);
  assets.set(room.background, w);
  if (room.music) assets.set(`music/${room.music}`, w);
  if (room.ambience) assets.set(`sfx/${room.ambience}`, w);
  if (!geo.walk?.length) err(`${w}: no walk area`);
  for (const p of geo.walk ?? []) if (p.length < 6 || p.length % 2) err(`${w}: a walk polygon needs 3+ points`);
  if (!geo.spots?.start) err(`${w}: no "start" spot`);
  const walkable = (x: number, y: number) => geo.walk.some((p) => pointInPolygon(x, y, p)) && !(geo.blocks ?? []).some((p) => pointInPolygon(x, y, p));
  for (const [name, s] of Object.entries(geo.spots ?? {})) if (!walkable(s.x, s.y)) warn(`${w}: spot "${name}" is off the walk area`);
  const hotspotIds = new Set<string>();
  for (const c of room.characters ?? []) if (!c.look) fallbacks.push(`${w} / ${c.id}: look`);
  for (const h of room.hotspots ?? []) {
    const hw = `${w} / ${h.id}`;
    if (hotspotIds.has(h.id)) err(`${hw}: duplicate hotspot id`);
    hotspotIds.add(h.id);
    if (!geo.hotspots[h.id]) err(`${hw}: no shape in ${id}.geo.json`);
    // Lines left to the game's random fallbacks (exits and pickups need no use line).
    if (!h.look) fallbacks.push(`${hw}: look`);
    if (!h.use && !h.pickup && !h.exit) fallbacks.push(`${hw}: use`);
    cond(hw, h);
    if (h.pickup) { if (!game.items[h.pickup]) err(`${hw}: pickup of unknown item "${h.pickup}"`); itemsGiven.add(h.pickup); }
    if (h.exit) { if (!game.rooms[h.exit.to]) err(`${hw}: exit to unknown room "${h.exit.to}"`); spotIn(h.exit.to, h.exit.at ?? 'start', hw); }
    if (typeof h.walkTo === 'string' && !['none', 'tap'].includes(h.walkTo)) spotIn(id, h.walkTo, hw);
    for (const u of h.uses ?? []) { if (!game.items[u.item]) err(`${hw}: uses unknown item "${u.item}"`); itemsNeeded.set(u.item, hw); cond(hw, u); }
  }
  for (const k of Object.keys(geo.hotspots)) if (!hotspotIds.has(k)) warn(`${w}: shape "${k}" in the geo file has no hotspot`);
  for (const c of room.characters ?? []) {
    if (!game.characters[c.id]) err(`${w}: unknown character "${c.id}"`);
    if (c.talk && !game.dialogue[c.talk]) err(`${w} / ${c.id}: unknown dialogue "${c.talk}"`);
    spotIn(id, c.at, `${w} / ${c.id}`);
    cond(`${w} / ${c.id}`, c);
    for (const u of c.uses ?? []) { if (!game.items[u.item]) err(`${w} / ${c.id}: uses unknown item "${u.item}"`); itemsNeeded.set(u.item, `${w} / ${c.id}`); }
  }
  for (const p of room.props ?? []) { assets.set(p.image, `${w} / prop ${p.id}`); cond(`${w} / prop ${p.id}`, p); }
  for (const t of room.triggers ?? []) if (!geo.triggers?.[t.id]) err(`${w} / trigger ${t.id}: no shape in the geo file`);
  for (const [cid, c] of Object.entries(room.clips ?? {})) {
    assets.set(c.atlas, `${w} / clip ${cid}`);
    // Its memory: the atlas pages' sizes (the JSON lists them).
    const file = path.join(ROOT, 'public/assets', c.atlas);
    if (fs.existsSync(file)) {
      const pages = (JSON.parse(fs.readFileSync(file, 'utf8')) as { textures: { size: { w: number; h: number } }[] }).textures;
      const mb = pages.reduce((t, p) => t + p.size.w * p.size.h * 4, 0) / 1048576;
      if (mb > 150) warn(`${w} / clip ${cid}: ~${mb.toFixed(0)} MB of texture: make it smaller (img scene-clip --scale, --fps, --from/--to)`);
    }
  }
}

// ---- every step
const roomOf = (where: string) => where.match(/^room ([\w-]+)/)?.[1];
for (const { where, step } of allSteps()) {
  cond(where, step);
  const s = step as Step & Record<string, unknown>;
  if ('set' in s) list(s.set as string | string[]).forEach((f) => flagsSet.add(f));
  if ('giveItem' in s) { if (!game.items[s.giveItem as string]) err(`${where}: giveItem unknown "${s.giveItem}"`); itemsGiven.add(s.giveItem as string); }
  if ('removeItem' in s && !game.items[s.removeItem as string]) err(`${where}: removeItem unknown "${s.removeItem}"`);
  if ('goTo' in s) { if (!game.rooms[s.goTo as string]) err(`${where}: goTo unknown room "${s.goTo}"`); else spotIn(s.goTo as string, s.at ?? 'start', where); }
  if ('talk' in s && !game.dialogue[s.talk as string]) err(`${where}: unknown dialogue "${s.talk}"`);
  if ('who' in s && s.who && !['narrator', 'player'].includes(s.who as string) && !game.characters[s.who as string]) err(`${where}: unknown speaker "${s.who}"`);
  if ('sound' in s) assets.set(`sfx/${s.sound}`, where);
  const r = roomOf(where);
  if (r && 'walkTo' in s) spotIn(r, s.walkTo, where);
  if (r && 'run' in s && !game.rooms[r].room.scripts?.[s.run as string]) err(`${where}: no script "${s.run}" in room ${r}`);
  if (r && 'clip' in s && !game.rooms[r].room.clips?.[s.clip as string]) err(`${where}: no clip "${s.clip}" in room ${r}`);
}
game.combinations.forEach((c) => c.items.forEach((i) => { if (!game.items[i]) err(`combination ${c.items.join('+')}: unknown item "${i}"`); else itemsNeeded.set(i, `combination ${c.items.join('+')}`); }));

// ---- dialogue
/** The most choices that can show at once: every combination of the flags and items they depend on is tried,
 *  so choices on `if: X` and `unless: X` never count together. (Acts and rooms are assumed to match.) */
function mostVisible(choices: Choice[]): number {
  const list = (v?: string | string[]) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const vars = [...new Set(choices.flatMap((c) => [...list(c.if), ...list(c.unless)].map((f) => `f:${f}`).concat([...list(c.has), ...list(c.lacks)].map((i) => `i:${i}`))))];
  if (vars.length > 14) return choices.filter((c) => !c.if && !c.unless && !c.has && !c.lacks).length; // too many to try: the sure ones
  let most = 0;
  for (let m = 0; m < 1 << vars.length; m++) {
    const on = (v: string) => Boolean(m & (1 << vars.indexOf(v)));
    const shown = choices.filter((c) => list(c.if).every((f) => on(`f:${f}`)) && list(c.unless).every((f) => !on(`f:${f}`))
      && list(c.has).every((i) => on(`i:${i}`)) && list(c.lacks).every((i) => !on(`i:${i}`))).length;
    most = Math.max(most, shown);
  }
  return most;
}

for (const d of Object.values(game.dialogue)) {
  if (!game.characters[d.with]) err(`dialogue ${d.id}: unknown character "${d.with}"`);
  if (!d.nodes[d.start]) err(`dialogue ${d.id}: no start node "${d.start}"`);
  for (const [nid, n] of Object.entries(d.nodes)) {
    const w = `dialogue ${d.id} / ${nid}`;
    for (const next of [n.next, ...(n.choices ?? []).map((c) => c.next)]) if (next && next !== 'end' && !d.nodes[next]) err(`${w}: next "${next}" doesn't exist`);
    const most = mostVisible(n.choices ?? []);
    if (most > 4) err(`${w}: up to ${most} choices at once: never more than four; group extras under a silent "Ask about..." (or make them exclusive: if/unless the same flag)`);
    (n.choices ?? []).forEach((c) => cond(w, c));
  }
}

// ---- items
for (const [id, it] of Object.entries(game.items)) {
  if (it.id !== id) err(`item ${id}: its id is "${it.id}"`);
  assets.set(it.icon, `item ${id}`);
  if (!itemsGiven.has(id)) warn(`item ${id}: nothing gives it (pickup, giveItem or startItems)`);
}
for (const [id, where] of itemsNeeded) if (game.items[id] && !itemsGiven.has(id)) err(`${where}: needs item "${id}", which nothing gives: unsolvable`);

// ---- puzzle flags
const engineFlags = /^(trigger:|__)/;
for (const [f, where] of flagsRead) if (!flagsSet.has(f) && !engineFlags.test(f)) err(`${where}: reads flag "${f}", which nothing sets: that branch can never change`);
for (const f of flagsSet) if (!flagsRead.has(f)) warn(`flag "${f}" is set but never read`);

// ---- characters
for (const c of Object.values(game.characters)) for (const a of Object.values(c.animations ?? {})) assets.set(a.sheet, `character ${c.id}`);
if (!game.characters[game.player]) err(`player "${game.player}" isn't a character`);
if (!game.rooms[game.startRoom]) err(`startRoom "${game.startRoom}" isn't a room`);

// ---- art and audio still to make
const missingAssets = [...assets].filter(([f]) => !fs.existsSync(path.join(ROOT, 'public/assets', f)));
for (const e of errors) console.log(`ERROR ${e}`);
for (const w of warnings) console.log(`warn  ${w}`);
if (process.argv.includes('--lines')) for (const f of fallbacks) console.log(`line  ${f}  (falls back to a random default)`);
if (process.argv.includes('--art')) for (const [f, where] of missingAssets) console.log(`todo  ${f}  (${where})`);
console.log(`${errors.length} errors, ${warnings.length} warnings, ${missingAssets.length} assets still placeholder${process.argv.includes('--art') ? '' : ' (--art to list)'}. ${Object.keys(game.rooms).length} rooms, ${Object.keys(game.items).length} items, ${Object.keys(game.dialogue).length} dialogues. ${fallbacks.length} hotspot lines left to the fallbacks${process.argv.includes('--lines') ? '' : ' (--lines to list)'}.`);
process.exit(errors.length ? 1 : 0);
