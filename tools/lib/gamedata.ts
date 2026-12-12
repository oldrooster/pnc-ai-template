// The game's data, loaded for the tools (validator, voice, strings), and a walker over every step.
import type { GameData, Response, Step, Branch, Cond } from '../../src/engine/types';
import { gameData } from '../../src/game';

export const game: GameData = gameData;

export interface Visit { where: string; step?: Step; cond?: Cond }

/** Every step anywhere in the game, with where it lives ("room garden / hotspot pond / look"). */
export function* allSteps(): Generator<{ where: string; step: Step }> {
  function* resp(where: string, r: Response | undefined): Generator<{ where: string; step: Step }> {
    if (r === undefined) return;
    if (typeof r === 'string') { yield { where, step: { say: r } }; return; }
    for (const x of r as (Step | Branch)[]) {
      if ('steps' in x && !('say' in x)) { yield branchCond(where, x as Branch); yield* steps(where, (x as Branch).steps); }
      else yield* steps(where, [x as Step]);
    }
  }
  function* steps(where: string, list: Step[] | undefined): Generator<{ where: string; step: Step }> {
    for (const s of list ?? []) {
      yield { where, step: s };
      if ('oneOf' in s) for (const b of s.oneOf) { yield branchCond(where, b); yield* steps(where, b.steps); }
      if ('anyOf' in s) for (const l of s.anyOf) yield* steps(where, l);
    }
  }
  for (const { room } of Object.values(game.rooms)) {
    const r = `room ${room.id}`;
    for (const h of room.hotspots ?? []) {
      yield* resp(`${r} / ${h.id} / look`, h.look);
      yield* resp(`${r} / ${h.id} / use`, h.use);
      yield* resp(`${r} / ${h.id} / talk`, h.talk);
      for (const u of h.uses ?? []) yield* steps(`${r} / ${h.id} / uses ${u.item}`, u.steps);
    }
    for (const c of room.characters ?? []) {
      yield* resp(`${r} / ${c.id} / look`, c.look);
      for (const u of c.uses ?? []) yield* steps(`${r} / ${c.id} / uses ${u.item}`, u.steps);
    }
    for (const t of room.triggers ?? []) yield* steps(`${r} / trigger ${t.id}`, t.steps);
    yield* resp(`${r} / onEnter`, room.onEnter);
    yield* steps(`${r} / firstVisit`, room.firstVisit);
    for (const [name, s] of Object.entries(room.scripts ?? {})) yield* steps(`${r} / script ${name}`, s);
  }
  for (const it of Object.values(game.items)) yield* resp(`item ${it.id} / look`, it.look);
  for (const c of game.combinations) yield* steps(`combine ${c.items.join('+')}`, c.steps);
  for (const d of Object.values(game.dialogue)) {
    for (const [id, n] of Object.entries(d.nodes)) {
      yield* steps(`dialogue ${d.id} / ${id}`, n.steps);
      for (const ch of n.choices ?? []) if (!ch.silent) yield { where: `dialogue ${d.id} / ${id} / choice`, step: { say: ch.text } };
    }
  }
  for (const [k, lines] of Object.entries(game.fallback)) for (const l of lines) yield { where: `fallback ${k}`, step: { say: l } };
}

/** A branch's condition, as a do-nothing step, so condition checks see it. */
function branchCond(where: string, b: Branch): { where: string; step: Step } {
  const { steps: _steps, ...c } = b;
  void _steps;
  return { where, step: { ...c, wait: 0 } };
}

export interface Line { who: string; text: string; where: string; places: string[] } // where: the first place; places: all

/** Every spoken line (say and narrate), once each. */
export function spokenLines(): Line[] {
  const seen = new Map<string, Line>();
  for (const { where, step } of allSteps()) {
    let who: string, text: string;
    if ('say' in step) { who = step.who ?? game.player; text = step.say; if (step.at && !step.who) who = 'thing'; }
    else if ('narrate' in step) { who = 'narrator'; text = step.narrate; }
    else continue;
    if (!text.trim() || /^\.+$/.test(text.trim())) continue;
    const key = `${who}|${text}`;
    const had = seen.get(key);
    if (had) { if (!had.places.includes(where)) had.places.push(where); } else seen.set(key, { who, text, where, places: [where] });
  }
  return [...seen.values()];
}

/** Short stable hash for file names (FNV-1a). */
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
