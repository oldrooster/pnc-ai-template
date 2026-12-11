// GAME SPEED (the Options slider): one number for how fast the world moves. 1 = as authored.
// It scales every sprite animation (Phaser's global animation time scale: characters, props, scene clips)
// and walking speed together, so feet keep matching the ground at any setting. Speech, sounds and timed
// `wait` steps are not affected.
import type Phaser from 'phaser';

export const SPEED = { min: 0.5, max: 2, step: 0.1 };
let speed = 1;

/** The current game speed (walking multiplies by it). */
export const gameSpeed = () => speed;

export function setGameSpeed(game: Phaser.Game, s: number) {
  speed = Math.min(SPEED.max, Math.max(SPEED.min, s || 1));
  game.anims.globalTimeScale = speed;
}
