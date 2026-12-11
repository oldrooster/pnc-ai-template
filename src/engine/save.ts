// SAVES: the whole State in localStorage. Numbered slots (three, plus a new empty one whenever all are
// used) and an autosave each time a room is ready. Each slot keeps a small screenshot, kept apart so
// listing saves never unpacks pictures. Bump VERSION when State's shape changes incompatibly.
import { config } from './config';
import { state, resetState, freshState, type State } from './state';
import { game } from './registry';

const VERSION = 1;
const MIN_SLOTS = 3;
const prefix = config.saveKeyPrefix || config.id;
const key = (slot: string) => `${prefix}:save:${slot}`;

interface SaveFile { version: number; savedAt: number; state: State }

function read(slot: string): SaveFile | null {
  try {
    const s = JSON.parse(localStorage.getItem(key(slot)) ?? 'null');
    return s && s.version === VERSION ? s : null;
  } catch {
    return null;
  }
}

/** The player's slot names: at least three, and always one empty one once all are used. */
export function saveSlots(): string[] {
  let n = 1;
  while (read(String(n))) n++;
  return Array.from({ length: Math.max(MIN_SLOTS, n) }, (_, i) => String(i + 1));
}

export function save(slot: string, thumbnail?: string): boolean {
  try {
    localStorage.setItem(key(slot), JSON.stringify({ version: VERSION, savedAt: Date.now(), state } satisfies SaveFile));
    if (thumbnail) localStorage.setItem(`${key(slot)}:thumb`, thumbnail);
    return true;
  } catch {
    return false; // private browsing or storage full
  }
}

export function load(slot: string): boolean {
  const s = read(slot);
  if (!s) return false;
  // Start from a fresh state so fields added since the save get their defaults.
  resetState({ ...freshState(), ...s.state });
  return true;
}

export function newestSlot(): string | null {
  let best: { slot: string; at: number } | null = null;
  for (const slot of [...saveSlots(), 'auto']) {
    const s = read(slot);
    if (s && (!best || s.savedAt > best.at)) best = { slot, at: s.savedAt };
  }
  return best?.slot ?? null;
}

export function slotInfo(slot: string) {
  const s = read(slot);
  if (!s) return null;
  const when = new Date(s.savedAt);
  return {
    room: game().rooms[s.state.room]?.room.name ?? s.state.room,
    act: s.state.act,
    when: when.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
    thumbnail: localStorage.getItem(`${key(slot)}:thumb`),
  };
}

export function deleteSave(slot: string) {
  localStorage.removeItem(key(slot));
  localStorage.removeItem(`${key(slot)}:thumb`);
}

// Options (volumes, text size, language, game speed) are kept apart from saves.
export interface Options { music: number; sfx: number; voice: number; textScale: number; locale: string; reduceFlashing: boolean; speed: number }
const OPTIONS_KEY = `${prefix}:options`;
export function loadOptions(): Options {
  const defaults: Options = { music: 0.6, sfx: 0.9, voice: 1, textScale: 1, locale: config.locales[0], reduceFlashing: false, speed: 1 };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}
export function saveOptions(o: Options) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(o)); } catch { /* ignore */ }
}
