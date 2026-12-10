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
    scale: 0.56, // sheets are ~640 px tall; 0.56 keeps Pip the placeholder's 360 px on screen
    // Walk measured 2026-12-11: the planted foot moves ~22 px a frame; at 15 fps x 0.56 that's ~185 px/s.
    walkSpeed: 190,
    artFacing: 'right',
    placeholder: { body: '#c0563b', head: '#f0c9a0', height: 360 },
    animations: {
      // idle: the three-quarter master, one frame (scale matches the walk's figure height)
      idle: { sheet: 'characters/pip/idle.png', frameWidth: 247, frameHeight: 670, frames: 1, frameRate: 12, feetY: 665, scale: 0.962 },
      // walk: side-on, MiniMax H3 turbo 480P portrait clip, frames 7-19 (one cycle; docs/providers.md)
      walk: { sheet: 'characters/pip/walk.png', frameWidth: 337, frameHeight: 648, frames: 13, frameRate: 15, feetY: 643 },
    },
  },
  gnome: {
    id: 'gnome',
    name: 'the gnome',
    color: '#9fe0ff',
    scale: 0.6,
    artFacing: 'left',
    placeholder: { body: '#2f6fb3', head: '#f2c7a5', height: 300 },
  },
};
