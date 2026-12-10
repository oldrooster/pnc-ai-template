// GAME STATE: everything that changes as you play, in one plain object so it can be saved whole.
import type { Cond, Point, Facing } from './types';
import { game } from './registry';

export interface State {
  room: string;
  position: Point | null; // null = the room's 'start' spot
  facing: Facing;
  inventory: string[];
  flags: Record<string, boolean>;
  pickedUp: Record<string, boolean>; // `${room}:${hotspot}`
  visited: Record<string, boolean>;
  chosen: Record<string, boolean>; // `${dialogue}:${node}:${choiceIndex}` for `once` choices
  act: number;
  playMs: number;
}

export function freshState(): State {
  return {
    room: game().startRoom,
    position: null,
    facing: 'right',
    inventory: [...(game().startItems ?? [])],
    flags: {},
    pickedUp: {},
    visited: {},
    chosen: {},
    act: 1,
    playMs: 0,
  };
}

export let state: State = null as unknown as State;
export function resetState(next?: State) {
  state = next ?? freshState();
}

const list = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function setFlag(name: string) { state.flags[name] = true; }
export function clearFlag(name: string) { delete state.flags[name]; }
export const flag = (name: string) => Boolean(state.flags[name]);
export const hasItem = (id: string) => state.inventory.includes(id);

export function giveItem(id: string) {
  if (!hasItem(id)) state.inventory.push(id);
}
export function removeItem(id: string) {
  state.inventory = state.inventory.filter((i) => i !== id);
}

/** Does an entry's condition hold? No condition = always. */
export function met(c: Cond | undefined): boolean {
  if (!c) return true;
  if (list(c.if).some((f) => !flag(f))) return false;
  if (list(c.unless).some((f) => flag(f))) return false;
  if (list(c.has).some((i) => !hasItem(i))) return false;
  if (list(c.lacks).some((i) => hasItem(i))) return false;
  if (c.inRoom !== undefined && !list(c.inRoom).includes(state.room)) return false;
  if (c.act !== undefined && !list(c.act).includes(state.act)) return false;
  if (c.fromAct !== undefined && state.act < c.fromAct) return false;
  return true;
}
