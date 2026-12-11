// THE DIRECTOR: runs steps (src/engine/types.ts, Step) one after another, and dialogue trees.
// Every interaction, cutscene and conversation goes through here. The room it plays on is a Stage
// (RoomScene implements it), so this file is the whole "scripting language" in one place.
import type { Branch, Choice, DialogueNode, Facing, Point, Response, Step } from './types';
import { game } from './registry';
import { met, setFlag, clearFlag, giveItem, removeItem, state } from './state';

export interface Stage {
  readonly leaving: boolean;
  say(who: string, text: string, at?: Point, anim?: string): Promise<void>;
  narrate(text: string): Promise<void>;
  walk(who: string, to: string | Point): Promise<void>;
  face(who: string, to: Facing | string): void;
  place(who: string, at: string | Point, face?: Facing): void;
  anim(who: string, anim: string, once: boolean): Promise<void>;
  setVisible(id: string, on: boolean): void;
  goTo(room: string, at?: string | Point, walkIn?: Point, face?: Facing): void;
  refresh(): void; // flags changed: show/hide props, hotspots, people
  itemGained(id: string): void;
  sfx(path: string, volume?: number): void;
  setMusic(path: string | null): void;
  choose(texts: string[]): Promise<number>;
  shake(ms: number, strength?: number): void;
  fade(dir: 'in' | 'out', ms?: number): Promise<void>;
  theEnd(text: string): void;
  script(name: string): Step[] | undefined;
  module(step: Step & { module: string }): Promise<void>;
  clip(id: string, hide?: string[]): Promise<void>;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isBranches = (r: unknown[]): r is Branch[] => r.length > 0 && r.every((x) => typeof x === 'object' && x !== null && 'steps' in x);

/** A Response as plain steps: a line, a list of steps, or the first branch whose condition holds. */
export function stepsOf(r: Response | undefined): Step[] | null {
  if (r === undefined) return null;
  if (typeof r === 'string') return [{ say: r }];
  if (isBranches(r)) return r.find((b) => met(b))?.steps ?? null;
  return r as Step[];
}

export class Director {
  busy = 0;
  constructor(private stage: Stage) {}

  async run(steps: Step[] | null | undefined): Promise<void> {
    if (!steps) return;
    this.busy++;
    try {
      for (const step of steps) {
        if (this.stage.leaving) return;
        if (!met(step)) continue;
        const p = this.step(step);
        if (!step.together) await p;
      }
    } finally {
      this.busy--;
    }
  }

  private async step(s: Step): Promise<void> {
    const st = this.stage;
    const player = game().player;
    if ('say' in s) return st.say(s.who ?? player, s.say, s.at, s.anim);
    if ('narrate' in s) return st.narrate(s.narrate);
    if ('set' in s) { [s.set].flat().forEach(setFlag); return st.refresh(); }
    if ('clear' in s) { [s.clear].flat().forEach(clearFlag); return st.refresh(); }
    if ('giveItem' in s) { giveItem(s.giveItem); st.itemGained(s.giveItem); return st.refresh(); }
    if ('removeItem' in s) { removeItem(s.removeItem); return st.refresh(); }
    if ('goTo' in s) return st.goTo(s.goTo, s.at, s.walkIn, s.face);
    if ('walkTo' in s) return st.walk(s.who ?? player, s.walkTo);
    if ('anim' in s) return st.anim(s.who ?? player, s.anim, s.once ?? false);
    if ('place' in s) return st.place(s.place, s.at, s.face);
    if ('face' in s) return st.face(s.who ?? player, s.face);
    if ('show' in s) return st.setVisible(s.show, true);
    if ('hide' in s) return st.setVisible(s.hide, false);
    if ('sound' in s) {
      if (s.delay) { setTimeout(() => st.sfx(s.sound, s.volume), s.delay); return; }
      return st.sfx(s.sound, s.volume);
    }
    if ('music' in s) return st.setMusic(s.music);
    if ('wait' in s) return wait(s.wait);
    if ('talk' in s) return this.dialogue(s.talk, s.node);
    if ('run' in s) return this.run(st.script(s.run));
    if ('oneOf' in s) return this.run(s.oneOf.find((b) => met(b))?.steps);
    if ('anyOf' in s) return this.run(s.anyOf[Math.floor(Math.random() * s.anyOf.length)]);
    if ('shake' in s) return st.shake(s.shake, s.strength);
    if ('fade' in s) return st.fade(s.fade, s.duration);
    if ('startAct' in s) { state.act = s.startAct; return st.refresh(); }
    if ('theEnd' in s) return st.theEnd(s.theEnd);
    if ('clip' in s) return st.clip(s.clip, s.hiding);
    if ('module' in s) return st.module(s as Step & { module: string });
    console.warn('Unknown step', s);
  }

  /** Play a conversation until it reaches 'end'. */
  async dialogue(id: string, startNode?: string): Promise<void> {
    const d = game().dialogue[id];
    if (!d) return console.warn(`No dialogue "${id}"`);
    this.busy++;
    try {
      let nodeId: string | undefined = startNode ?? d.start;
      while (nodeId && nodeId !== 'end' && !this.stage.leaving) {
        const node: DialogueNode | undefined = d.nodes[nodeId];
        if (!node) { console.warn(`Dialogue ${id}: no node "${nodeId}"`); break; }
        await this.run(node.steps);
        if (!node.choices?.length) { nodeId = node.next ?? 'end'; continue; }
        const open: { c: Choice; key: string }[] = node.choices
          .map((c, i) => ({ c, key: `${id}:${nodeId}:${i}` }))
          .filter(({ c, key }) => met(c) && !(c.once && state.chosen[key]));
        if (!open.length) { nodeId = node.next ?? 'end'; continue; }
        const pick: { c: Choice; key: string } = open[await this.stage.choose(open.map(({ c }) => c.text))];
        if (pick.c.once) state.chosen[pick.key] = true;
        if (!pick.c.silent) await this.stage.say(game().player, pick.c.text);
        nodeId = pick.c.next;
      }
    } finally {
      this.busy--;
    }
  }
}
