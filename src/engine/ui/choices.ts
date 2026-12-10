// DIALOGUE CHOICES: a list along the bottom of the screen. Resolves with the index chosen.
// (The validator warns if a node can show more than four: group extras under a silent "Ask about...".)
import Phaser from 'phaser';
import { DEPTH, UI, WIDTH, HEIGHT } from '../config';
import { theme } from './theme';

export function showChoices(scene: Phaser.Scene, texts: string[], textScale = 1): Promise<number> {
  return new Promise((resolve) => {
    const px = Math.round(40 * UI * textScale);
    const lineH = px * 1.6;
    const h = texts.length * lineH + 40 * UI;
    const bg = scene.add.rectangle(0, HEIGHT - h, WIDTH, h, theme.panel, theme.panelAlpha).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.modal);
    const rows = texts.map((text, i) => {
      const t = scene.add.text(60 * UI, HEIGHT - h + 20 * UI + i * lineH, text, {
        fontFamily: theme.font, fontSize: `${px}px`, color: theme.text, wordWrap: { width: WIDTH - 120 * UI },
      }).setScrollFactor(0).setDepth(DEPTH.modal + 1).setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor('#ffd76a'));
      t.on('pointerout', () => t.setColor(theme.text));
      t.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        bg.destroy();
        rows.forEach((r) => r.destroy());
        (scene as unknown as { pendingChoice?: null }).pendingChoice = null;
        resolve(i);
      });
      t.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
      return t;
    });
    // For tests: choose by index without clicking.
    (scene as unknown as { pendingChoice?: (i: number) => void }).pendingChoice = (i: number) => rows[i]?.emit('pointerup', null, 0, 0, { stopPropagation() {} });
  });
}
