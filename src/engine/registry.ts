// Where the engine finds the game's data. src/main.ts registers src/game/index.ts at start-up.
import type { GameData } from './types';

let data: GameData | null = null;
export function registerGame(d: GameData) { data = d; }
export function game(): GameData {
  if (!data) throw new Error('No game registered (src/main.ts)');
  return data;
}
