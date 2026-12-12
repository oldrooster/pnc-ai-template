// THE WALKTHROUGH: the whole game played from start to finish, as data. `npm test` plays it in
// headless Chrome (tools/test/run.ts) and fails at the first step that doesn't work, so a change that
// breaks a puzzle is caught. Keep it updated as puzzles are added (the pnc-playtest skill).
import type { Cond, Verb } from '../engine/types';

export type WalkStep =
  | { interact: string; verb?: Verb | 'exit' } // a hotspot or person in the current room
  | { use: string; on: string } // an item from the bag on a hotspot or person
  | { combine: [string, string] }
  | { choose: string } // a dialogue choice, by the start of its text
  | { expect: Cond & { room?: string } } // check the state
  | { shot: string }; // save a screenshot (only with --shots)

export const walkthrough: WalkStep[] = [
  { expect: { room: 'garden' } },
  { interact: 'rake', verb: 'use' },
  { expect: { has: 'rake' } },
  { use: 'rake', on: 'pond' },
  { interact: 'gnome', verb: 'talk' },
  { choose: 'Seen anything' }, // the hint (repeatable)
  { choose: "My rake won't" }, // appears only after the rake was tried on the pond
  { choose: 'Bye' },
  { expect: { has: 'broom-handle', if: 'gotHandle' } },
  { combine: ['rake', 'broom-handle'] },
  { expect: { has: 'long-rake', lacks: ['rake', 'broom-handle'] } },
  { use: 'long-rake', on: 'pond' },
  { expect: { has: 'key' } },
  { use: 'key', on: 'shed-door' },
  { expect: { if: 'shedUnlocked' } },
  { interact: 'shed-door', verb: 'use' },
  { expect: { room: 'shed' } },
  { shot: 'shed' },
  { interact: 'pots', verb: 'use' },
  { interact: 'twine', verb: 'use' },
  { interact: 'trowel', verb: 'use' },
  { interact: 'watering-can', verb: 'use' },
  { expect: { has: 'pots' } },
  { expect: { has: 'twine' } },
  { expect: { has: 'trowel' } },
  { expect: { has: 'watering-can' } },
  { shot: 'shed-cleared' },
  { interact: 'lantern', verb: 'use' },
  { expect: { if: 'gotLantern' } },
];
