// TITLE: Continue (the newest save), New game, Load. The painting is public/assets/ui/title.jpg
// (the game's name painted in); without it, the title is written over a plain background. The buttons start at
// game.config.json `titleMenuY` (a fraction of the height; default 0.58), set to keep the painting's focal point clear.
import Phaser from 'phaser';
import { WIDTH, HEIGHT, UI, config } from '../config';
import { hasTexture } from '../assets';
import { newestSlot, load, saveSlots, slotInfo } from '../save';
import { resetState } from '../state';
import { textButton } from '../ui/widgets';
import { theme } from '../ui/theme';
import { t } from '../i18n';

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  create() {
    this.backdrop();
    this.menu();
  }

  private backdrop() {
    if (hasTexture(this, 'title')) this.add.image(0, 0, 'title').setOrigin(0).setDisplaySize(WIDTH, HEIGHT);
    else {
      this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x14202b).setOrigin(0);
      this.add.text(WIDTH / 2, HEIGHT * 0.3, config.title, { fontFamily: theme.font, fontSize: `${Math.round(96 * UI)}px`, color: theme.text, align: 'center', wordWrap: { width: WIDTH * 0.8 } }).setOrigin(0.5);
    }
  }

  private menu() {
    let y = HEIGHT * ((config as { titleMenuY?: number }).titleMenuY ?? 0.58);
    const gap = 105 * UI;
    const newest = newestSlot();
    if (newest) { textButton(this, WIDTH / 2, y, t('Continue'), () => this.start(newest)); y += gap; }
    textButton(this, WIDTH / 2, y, t('New game'), () => this.start(null)); y += gap;
    if (newest) textButton(this, WIDTH / 2, y, t('Load'), () => this.loadList());
  }

  private loadList() {
    this.children.removeAll(true);
    this.backdrop();
    let y = HEIGHT * 0.45;
    for (const slot of ['auto', ...saveSlots()]) {
      const info = slotInfo(slot);
      if (!info) continue;
      textButton(this, WIDTH / 2, y, `${slot === 'auto' ? t('Autosave') : `${t('Slot')} ${slot}`}: ${info.room}, ${info.when}`, () => this.start(slot), 900 * UI, 60000);
      y += 100 * UI;
    }
    textButton(this, WIDTH / 2, y + 20 * UI, t('Back'), () => { this.children.removeAll(true); this.create(); });
  }

  private start(slot: string | null) {
    if (!slot || !load(slot)) resetState();
    this.scene.start('Room', {});
  }
}
