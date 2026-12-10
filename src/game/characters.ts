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
    scale: 1,
    walkSpeed: 420,
    artFacing: 'right',
    placeholder: { body: '#c0563b', head: '#f0c9a0', height: 360 },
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
