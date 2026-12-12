// Engine settings come from game.config.json (shared with the tools), plus a few engine-only
// constants. Query flags: ?debug (overlays, cheats, editor), ?test (fast speech/walks for tests).
import raw from '../../game.config.json';

export const config = raw as typeof raw & { art: { pixel: null | { baseWidth: number; baseHeight: number } } };
export const WIDTH = config.resolution.width;
export const HEIGHT = config.resolution.height;
/** Scale UI by screen size, so a 320x180 pixel game and a 1920x1080 painted one share one layout. */
export const UI = HEIGHT / 1080;

const params = new URLSearchParams(globalThis.location?.search ?? '');
export const DEBUG = params.has('debug') || import.meta.env?.DEV === true && params.has('dev');
export const TEST = params.has('test');

export const DEPTH = {
  background: 0,
  back: 1, // props just over the background
  world: 10, // + y: characters and baseline props sort by their feet
  front: 20000, // foreground cut-outs
  speech: 30000,
  ui: 40000,
  modal: 50000,
  debug: 60000,
};

export const HOLD_MS = 380; // press-and-hold time that opens the verb coin
export const DRAG_PX = 18 * UI; // movement that turns a press into a drag
export const MUSIC_FADE_MS = 1200; // the new track fading in
export const MUSIC_OUT_MS = 700; // the old track fading out first: no overlap, which muddied both (2026-12-12)
