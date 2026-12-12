// THIS GAME: everything the engine needs, in one object. Optional modules are switched on by
// importing them here (src/engine/modules/README.md).
import type { GameData } from '../engine/types';
import { rooms } from './rooms';
import { characters } from './characters';
import { items, combinations } from './items';
import { dialogue } from './dialogue';

export const gameData: GameData = {
  rooms,
  characters,
  items,
  combinations,
  dialogue,
  player: 'pip',
  startRoom: 'garden',
  startItems: [],
  acts: { 1: { title: 'The Lantern' } },
  sounds: { pickup: 'pickup.mp3' }, // the user's own swipe (2026-12-12)
  fallback: {
    look: ["Nothing special.", "I've seen better.", "Hm."],
    use: ["I can't do anything with that.", "That won't work.", "Nope."],
    talk: ["It's not much of a talker.", "Hello? No? Fine."],
    useItem: ["That doesn't go there.", "I don't think so.", "Why would I do that?"],
  },
};
