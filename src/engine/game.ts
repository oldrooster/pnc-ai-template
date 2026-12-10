// Starts Phaser with the game's settings. src/main.ts calls this after registering the game data.
import Phaser from 'phaser';
import { WIDTH, HEIGHT, config } from './config';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { RoomScene } from './scenes/RoomScene';
import { resetState } from './state';

export function startGame(parent = 'game') {
  resetState();
  const pixel = config.pixelArt;
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#000000',
    pixelArt: pixel,
    roundPixels: pixel,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    audio: { disableWebAudio: false },
    scene: [BootScene, TitleScene, RoomScene],
  });
}
