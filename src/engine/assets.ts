// LOADING: a room loads only what it uses (its background, props, the animations of the people in it
// and any animation its scripts name), then frees textures the previous room used that this one
// doesn't. This keeps iPad Safari well under its silent ~1-1.5 GB reload limit (docs/lessons.md).
//
// A missing file is not an error: it's recorded and a placeholder is drawn instead (placeholders.ts),
// so every room is playable before its art exists. Texture keys are the asset paths.
import Phaser from 'phaser';
import type { Character, Room, AnimDef } from './types';
import { game } from './registry';
import { state } from './state';

export const ASSET_ROOT = 'assets/';
export const missing = new Set<string>();
const roomOwned = new Set<string>();

/** The engine's own animation names that every character gets loaded with. */
const BASE_ANIMS = ['idle', 'walk', 'walkUp', 'walkDown', 'talk', 'idleBack', 'talkBack'];

export function charactersIn(room: Room): string[] {
  const ids = new Set([game().player, ...(room.characters ?? []).map((c) => c.id)]);
  return [...ids];
}

/** Animation names a room's data mentions (`anim: 'wave'`), so special clips load only where used. */
function animsNamedIn(room: Room): Set<string> {
  const out = new Set<string>();
  const json = JSON.stringify(room);
  for (const m of json.matchAll(/"anim":"([^"]+)"/g)) out.add(m[1]);
  return out;
}

export function animsToLoad(room: Room, ch: Character): [string, AnimDef][] {
  const named = animsNamedIn(room);
  return Object.entries(ch.animations ?? {}).filter(([name]) => BASE_ANIMS.includes(name) || named.has(name));
}

export const sheetKey = (a: AnimDef) => `${a.sheet}#${a.frameWidth}x${a.frameHeight}`;

/** Queue everything a room needs on the scene's loader. */
export function queueRoom(scene: Phaser.Scene, roomId: string): string[] {
  const { room } = game().rooms[roomId];
  const keys: string[] = [];
  const image = (path: string) => {
    keys.push(path);
    if (!scene.textures.exists(path) && !missing.has(path)) scene.load.image(path, ASSET_ROOT + path);
  };
  image(room.background);
  for (const p of room.props ?? []) image(p.image);
  for (const id of charactersIn(room)) {
    const ch = game().characters[id];
    for (const [, a] of animsToLoad(room, ch)) {
      const k = sheetKey(a);
      keys.push(k);
      if (!scene.textures.exists(k) && !missing.has(k)) {
        scene.load.spritesheet(k, ASSET_ROOT + a.sheet, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
      }
    }
  }
  // Scene clips: their atlases (one or more pages, frames trimmed: see pnc-scene-clip) load with the room.
  for (const c of Object.values(room.clips ?? {})) {
    keys.push(c.atlas);
    if (!scene.textures.exists(c.atlas) && !missing.has(c.atlas)) {
      scene.load.multiatlas(c.atlas, ASSET_ROOT + c.atlas, ASSET_ROOT + c.atlas.replace(/[^/]*$/, ''));
    }
  }
  // Item icons are small: load the bag's and this room's pickups.
  const items = new Set([...state.inventory, ...(room.hotspots ?? []).map((h) => h.pickup).filter(Boolean) as string[]]);
  for (const id of items) {
    const it = game().items[id];
    if (it) image(it.icon);
  }
  return keys;
}

/** An item's icon, loaded now if the room didn't (rooms load the bag's and their pickups' icons; an item given by
 *  dialogue, a combination or a `giveItem` step arrives mid-room). Resolves when it's there or known missing. */
export function loadItemIcon(scene: Phaser.Scene, id: string): Promise<void> {
  const icon = game().items[id]?.icon;
  if (!icon || scene.textures.exists(icon) || missing.has(icon)) return Promise.resolve();
  return new Promise((resolve) => {
    scene.load.image(icon, ASSET_ROOT + icon);
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
    scene.load.start();
  });
}

/** Remember loader failures (the key is the path we asked for). Call once per scene. */
export function trackMissing(scene: Phaser.Scene) {
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
    missing.add(file.key);
    if (scene.textures.exists(file.key)) scene.textures.remove(file.key);
  });
}

/** After a room has loaded: free textures the last room owned that this one doesn't use. */
export function releaseUnused(scene: Phaser.Scene, keep: string[]) {
  const keepSet = new Set(keep);
  for (const k of roomOwned) {
    if (!keepSet.has(k) && scene.textures.exists(k)) {
      // Animations built on that texture go too.
      for (const anim of scene.anims.toJSON().anims) {
        if (anim.frames.some((f) => f.key === k)) scene.anims.remove(anim.key);
      }
      scene.textures.remove(k);
    }
  }
  roomOwned.clear();
  for (const k of keep) roomOwned.add(k);
}

/** Texture memory in MB (width x height x 4 for every texture). The playtest checks this. */
export function textureMB(scene: Phaser.Scene): number {
  let bytes = 0;
  for (const k of scene.textures.getTextureKeys()) {
    for (const src of scene.textures.get(k).source) bytes += src.width * src.height * 4;
  }
  return bytes / 1048576;
}

export const hasTexture = (scene: Phaser.Scene, key: string) => scene.textures.exists(key) && !missing.has(key);
