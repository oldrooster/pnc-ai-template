// SPEECH: a line shown above the speaker's head in their colour (narration at the top of the screen),
// kept on screen while they're in view. RoomScene decides how long it stays (the voice, or the text length).
import Phaser from 'phaser';
import { DEPTH, WIDTH, HEIGHT, UI } from '../config';
import { theme } from './theme';

export class SpeechText {
  text: Phaser.GameObjects.Text;
  constructor(private scene: Phaser.Scene, line: string, color: string, private anchor: (() => { x: number; y: number }) | null, textScale = 1) {
    const px = Math.round(theme.speechPx * textScale);
    this.text = scene.add.text(0, 0, line, {
      fontFamily: theme.font, fontSize: `${px}px`, color,
      stroke: theme.stroke, strokeThickness: Math.max(3, px * 0.18), align: 'center',
      wordWrap: { width: WIDTH * 0.46 },
      fontStyle: anchor ? 'normal' : 'italic',
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH.speech);
    this.place();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.place, this);
  }

  private place() {
    const cam = this.scene.cameras.main;
    const t = this.text;
    if (!this.anchor) { t.setPosition(WIDTH / 2, 40 * UI + t.height); return; }
    const a = this.anchor();
    // Screen position of the anchor, kept fully on screen.
    const x = a.x - cam.scrollX, y = a.y - cam.scrollY - 24 * UI;
    const half = t.width / 2 + 16 * UI;
    t.setPosition(Phaser.Math.Clamp(x, half, WIDTH - half), Phaser.Math.Clamp(y, t.height + 16 * UI, HEIGHT - 16 * UI));
  }

  destroy() {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.place, this);
    this.text.destroy();
  }
}

/** How long a line stays up when there's no recording: about reading speed, never too short. */
export const readingMs = (line: string) => Math.max(1400, 500 + line.length * 55);
