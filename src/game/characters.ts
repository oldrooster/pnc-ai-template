// Everyone in the game. Personalities, looks and voice choices live in design/characters/<id>.md;
// this is only what the engine needs. Without sheets, a placeholder person is drawn.
//
// With art (the pnc-character skill writes these):
//   animations: {
//     idle: { sheet: 'characters/pip/idle.png', frameWidth: 512, frameHeight: 512, frames: 25, frameRate: 12, feetY: 470 },
//     walk: { ... }, walkUp: { ... }, walkDown: { ... }, talk: { ... },
//   },
import type { Character } from '../engine/types';

export const characters: Record<string, Character> = {
  pip: {
    id: 'pip',
    name: 'Pip',
    color: '#ffe9a8',
    // Sheets are built at --scale 0.6 (frames ~392 px tall, the most the screen shows): 0.933 keeps Pip
    // the placeholder's 360 px on screen.
    scale: 0.933,
    // Walk measured 2026-12-11: the planted foot moves ~22 px a frame (full-size frames); at 15 fps x 0.56
    // that's ~185 px/s.
    walkSpeed: 250, // planted toe ~18.5 px/frame x 15 fps x 0.933 (img sheet frames; see pnc-character)
    artFacing: 'right',
    placeholder: { body: '#c0563b', head: '#f0c9a0', height: 360 },
    // All from MiniMax H3 turbo portrait clips, every pose padded to 75% of the frame (so all the same size).
    animations: {
      idle: { sheet: 'characters/pip/idle.png', frameWidth: 178, frameHeight: 393, frames: 26, frameRate: 12, feetY: 388 },
      talk: { sheet: 'characters/pip/talk.png', frameWidth: 198, frameHeight: 394, frames: 26, frameRate: 12, feetY: 389 },
      walk: { sheet: 'characters/pip/walk.png', frameWidth: 214, frameHeight: 392, frames: 13, frameRate: 15, feetY: 387 },
      // walkUp/walkDown: --feet median (the stepping boot travels down the picture), and scaled to idle's height
      walkUp: { sheet: 'characters/pip/walkUp.png', frameWidth: 178, frameHeight: 415, frames: 12, frameRate: 14, feetY: 398, scale: 0.984 },
      walkDown: { sheet: 'characters/pip/walkDown.png', frameWidth: 176, frameHeight: 407, frames: 12, frameRate: 14, feetY: 397, scale: 0.982 },
    },
  },
  gnome: {
    id: 'gnome',
    name: 'the gnome',
    color: '#9fe0ff',
    scale: 0.84, // ~60% of Pip's height (sheets at --scale 0.4)
    artFacing: 'right', // drawn facing right; faces left at his spot (the engine mirrors him)
    placeholder: { body: '#2f6fb3', head: '#f2c7a5', height: 300 },
    // Green-keyed (pink cheeks and nose: design/characters/gnome.md). MiniMax H3 turbo, 2026-12-11.
    animations: {
      idle: { sheet: 'characters/gnome/idle.png', frameWidth: 120, frameHeight: 269, frames: 24, frameRate: 12, feetY: 264 },
      talk: { sheet: 'characters/gnome/talk.png', frameWidth: 122, frameHeight: 269, frames: 26, frameRate: 12, feetY: 264 },
    },
  },
};
