// BOOT: load what every scene needs (the title art, the voice index), then the title screen.
import Phaser from 'phaser';
import { loadVoiceManifest, setVolumes } from '../audio';
import { loadOptions } from '../save';
import { setGameSpeed } from '../speed';
import { setLocale } from '../i18n';
import { trackMissing } from '../assets';
import { TEST } from '../config';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    trackMissing(this);
    this.load.image('title', 'assets/ui/title.jpg');
  }
  async create() {
    const o = loadOptions();
    setVolumes(o);
    setGameSpeed(this.game, o.speed);
    setLocale(o.locale);
    await loadVoiceManifest();
    this.scene.start(TEST ? 'Room' : 'Title');
  }
}
