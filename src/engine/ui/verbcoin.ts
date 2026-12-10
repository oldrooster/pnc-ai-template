// THE VERB COIN: press and hold on something and its verbs arc out above the finger (Look, Use or
// Pick up, Talk). Slide onto one and let go to choose it; let go elsewhere to cancel. A label says
// what will happen ("Look at rake"). Near the top of the screen it opens below the finger.
import Phaser from 'phaser';
import { DEPTH, UI, WIDTH, HEIGHT } from '../config';
import { theme, UI_ART } from './theme';
import type { Verb } from '../types';

const RADIUS = 150 * UI;
const ICON = 112 * UI;
const SPREAD = 50; // degrees between icons

export interface CoinVerb { id: Verb; label: string }

export function openVerbCoin(scene: Phaser.Scene, x: number, y: number, verbs: CoinVerb[], onChoose: (v: Verb) => void, onCancel?: () => void) {
  const half = ICON / 2 + 4 * UI;
  const up = y - RADIUS - half >= 10 * UI;
  const reach = RADIUS * Math.sin(Phaser.Math.DegToRad(SPREAD)) + half;
  const cx = Phaser.Math.Clamp(x, reach + 10, WIDTH - reach - 10);
  const cy = up ? y : Math.min(y, HEIGHT - RADIUS - half - 10);
  const parts: Phaser.GameObjects.GameObject[] = [];
  const icons = verbs.map((verb, i) => {
    const a = Phaser.Math.DegToRad((i - (verbs.length - 1) / 2) * SPREAD);
    const ix = cx + RADIUS * Math.sin(a), iy = cy + (up ? -1 : 1) * RADIUS * Math.cos(a);
    const back = scene.add.circle(ix, iy, half, theme.panel, 0.92).setStrokeStyle(6 * UI, theme.rim).setScrollFactor(0).setDepth(DEPTH.modal);
    const art = UI_ART[verb.id];
    const icon: Phaser.GameObjects.Image | Phaser.GameObjects.Text = scene.textures.exists(art)
      ? scene.add.image(ix, iy, art).setDisplaySize(ICON, ICON)
      : scene.add.text(ix, iy, verb.id === 'look' ? 'Look' : verb.id === 'talk' ? 'Talk' : 'Use', {
        fontFamily: theme.uiFont, fontSize: `${Math.round(30 * UI)}px`, color: theme.text }).setOrigin(0.5);
    icon.setScrollFactor(0).setDepth(DEPTH.modal + 1);
    parts.push(back, icon);
    back.setScale(0);
    scene.tweens.add({ targets: back, scale: 1, duration: 140, ease: 'Back.easeOut', delay: i * 30 });
    return { verb, x: ix, y: iy, back };
  });
  const label = scene.add.text(cx, up ? cy - RADIUS - half - 40 * UI : cy + RADIUS + half + 40 * UI, '', {
    fontFamily: theme.uiFont, fontSize: `${Math.round(42 * UI)}px`, fontStyle: 'bold', color: '#fff', stroke: '#000', strokeThickness: 9 * UI,
  }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH.modal + 2);
  parts.push(label);

  let selected: (typeof icons)[number] | null = null;
  const onMove = (p: Phaser.Input.Pointer) => {
    let best: typeof selected = null;
    let bestD = half + 20 * UI;
    for (const ic of icons) {
      const d = Math.hypot(p.x - ic.x, p.y - ic.y);
      if (d < bestD) { best = ic; bestD = d; }
    }
    if (best === selected) return;
    selected = best;
    for (const ic of icons) ic.back.setStrokeStyle(6 * UI, ic === best ? theme.rimHot : theme.rim).setScale(ic === best ? 1.15 : 1);
    label.setText(best ? best.verb.label : '');
    label.x = Phaser.Math.Clamp(cx, label.width / 2 + 20, WIDTH - label.width / 2 - 20);
  };
  const onUp = () => {
    close();
    if (selected) onChoose(selected.verb.id);
    else onCancel?.();
  };
  const close = () => {
    scene.input.off('pointermove', onMove);
    scene.input.off('pointerup', onUp);
    parts.forEach((p) => p.destroy());
  };
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  return { close };
}
