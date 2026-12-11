// THE SETTINGS MENU (cog, top right): Resume, Save, Load, Options (volumes, text size, game speed, language),
// Title screen. Saves show a thumbnail, the room and when.
import Phaser from 'phaser';
import { DEPTH, UI, WIDTH, HEIGHT, config } from '../config';
import { theme } from './theme';
import { panel, slider, textButton } from './widgets';
import { SPEED, setGameSpeed } from '../speed';
import { saveSlots, slotInfo, save, load, saveOptions, type Options } from '../save';
import { setVolumes } from '../audio';
import { setLocale, t } from '../i18n';

export interface MenuHost {
  options: Options;
  thumbnail: string | null; // taken as the menu opened
  afterLoad: () => void;
  toTitle: () => void;
  onClose: () => void;
}

export class Menu {
  private parts: { destroy: () => void }[] = [];
  constructor(private scene: Phaser.Scene, private host: MenuHost) { this.main(); }

  private clear() { this.parts.forEach((p) => p.destroy()); this.parts = []; }
  close() { this.clear(); this.host.onClose(); }

  private frame(title: string, h = 760 * UI) {
    this.clear();
    const w = 900 * UI;
    const shade = this.scene.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.55).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.modal - 1).setInteractive();
    shade.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
    shade.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
    const box = panel(this.scene, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
    const head = this.scene.add.text(WIDTH / 2, (HEIGHT - h) / 2 + 60 * UI, t(title), { fontFamily: theme.font, fontSize: `${Math.round(56 * UI)}px`, color: theme.text })
      .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH.modal + 1);
    this.parts.push(shade, box, head);
    return (HEIGHT - h) / 2 + 160 * UI;
  }

  private button(y: number, label: string, fn: () => void, x = WIDTH / 2, w?: number) {
    this.parts.push(textButton(this.scene, x, y, t(label), fn, w));
  }

  main() {
    let y = this.frame('Paused');
    const gap = 100 * UI;
    this.button(y, 'Resume', () => this.close()); y += gap;
    this.button(y, 'Save', () => this.slots('save')); y += gap;
    this.button(y, 'Load', () => this.slots('load')); y += gap;
    this.button(y, 'Options', () => this.optionsPage()); y += gap;
    this.button(y, 'Title screen', () => { this.clear(); this.host.toTitle(); });
  }

  private slots(mode: 'save' | 'load') {
    let y = this.frame(mode === 'save' ? 'Save' : 'Load', 900 * UI);
    const list = saveSlots().filter((s) => mode === 'save' || slotInfo(s));
    if (mode === 'load' && slotInfo('auto')) list.unshift('auto');
    for (const slot of list.slice(0, 5)) {
      const info = slotInfo(slot);
      const name = slot === 'auto' ? t('Autosave') : `${t('Slot')} ${slot}`;
      const label = info ? `${name}: ${info.room}, ${info.when}` : `${name}: ${t('empty')}`;
      this.button(y, label, () => {
        if (mode === 'save') { save(slot, this.host.thumbnail ?? undefined); this.slots('save'); }
        else if (load(slot)) { this.clear(); this.host.afterLoad(); }
      }, WIDTH / 2, 780 * UI);
      y += 100 * UI;
    }
    this.button(y + 20 * UI, 'Back', () => this.main());
  }

  private optionsPage() {
    let y = this.frame('Options', 980 * UI);
    const o = this.host.options;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const cycle = (v: number) => (v >= 1 ? 0 : Math.round((v + 0.25) * 100) / 100);
    const apply = () => { saveOptions(o); setVolumes(o); this.optionsPage(); };
    this.button(y, `${t('Music')}: ${pct(o.music)}`, () => { o.music = cycle(o.music); apply(); }); y += 100 * UI;
    this.button(y, `${t('Sounds')}: ${pct(o.sfx)}`, () => { o.sfx = cycle(o.sfx); apply(); }); y += 100 * UI;
    this.button(y, `${t('Voices')}: ${pct(o.voice)}`, () => { o.voice = cycle(o.voice); apply(); }); y += 100 * UI;
    this.button(y, `${t('Text size')}: ${pct(o.textScale)}`, () => { o.textScale = o.textScale >= 1.5 ? 1 : o.textScale + 0.25; apply(); }); y += 110 * UI;
    // Game speed: animations and walking together (src/engine/speed.ts). Live while dragging, saved on release.
    this.parts.push(slider(this.scene, WIDTH / 2, y, {
      label: (v) => `${t('Speed')}: ${pct(v)}`, value: o.speed, ...SPEED,
      onChange: (v) => { o.speed = v; setGameSpeed(this.scene.game, v); },
      onDone: () => saveOptions(o),
    }));
    y += 120 * UI;
    if (config.locales.length > 1) {
      this.button(y, `${t('Language')}: ${o.locale}`, () => {
        const i = config.locales.indexOf(o.locale);
        o.locale = config.locales[(i + 1) % config.locales.length];
        setLocale(o.locale);
        apply();
      });
      y += 100 * UI;
    }
    this.button(y + 20 * UI, 'Back', () => this.main());
  }
}
