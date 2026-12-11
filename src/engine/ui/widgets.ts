// Small building blocks for the interface: buttons, panels and text, all pinned to the screen
// (they don't scroll with wide rooms) and sized for touch (at least ~64 px).
import Phaser from 'phaser';
import { DEPTH, UI } from '../config';
import { theme } from './theme';

export function uiText(scene: Phaser.Scene, x: number, y: number, text: string, px = theme.labelPx, color = theme.text) {
  return scene.add.text(x, y, text, {
    fontFamily: theme.uiFont, fontSize: `${Math.round(px)}px`, color,
    stroke: theme.stroke, strokeThickness: Math.max(2, px * 0.16), align: 'center',
  }).setScrollFactor(0).setDepth(DEPTH.ui + 5);
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, depth = DEPTH.modal) {
  return scene.add.rectangle(x, y, w, h, theme.panel, theme.panelAlpha)
    .setStrokeStyle(4 * UI, theme.rim).setScrollFactor(0).setDepth(depth).setOrigin(0);
}

/** A round icon button: the art if it exists, else a disc with a short label. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, art: string, label: string, onClick: () => void, size = theme.icon) {
  const c = scene.add.container(x, y).setScrollFactor(0).setDepth(DEPTH.ui);
  if (scene.textures.exists(art)) {
    const img = scene.add.image(0, 0, art);
    img.setScale(size / Math.max(img.width, img.height));
    c.add(img);
  } else {
    c.add(scene.add.circle(0, 0, size / 2, theme.panel, 0.85).setStrokeStyle(4 * UI, theme.rim));
    c.add(scene.add.text(0, 0, label, { fontFamily: theme.uiFont, fontSize: `${Math.round(size * 0.3)}px`, color: theme.text }).setOrigin(0.5));
  }
  c.setSize(size, size);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
    e.stopPropagation();
    onClick();
  });
  c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
  return c;
}

/** A text button in a menu. */
export function textButton(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, w = 420 * UI, depth = DEPTH.modal + 1) {
  const h = 84 * UI;
  const bg = scene.add.rectangle(x, y, w, h, 0x2c2742, 1).setStrokeStyle(3 * UI, theme.rim).setScrollFactor(0).setDepth(depth);
  const t = scene.add.text(x, y, label, { fontFamily: theme.uiFont, fontSize: `${Math.round(theme.buttonPx)}px`, color: theme.text })
    .setOrigin(0.5).setScrollFactor(0).setDepth(depth + 1);
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerover', () => bg.setStrokeStyle(3 * UI, theme.rimHot));
  bg.on('pointerout', () => bg.setStrokeStyle(3 * UI, theme.rim));
  bg.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); onClick(); });
  bg.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
  return { bg, t, destroy: () => { bg.destroy(); t.destroy(); } };
}

/** A slider in a menu: a label with the value, a track and a knob. Drag or tap anywhere on the track; the
 *  value snaps to `step`. `onChange` runs while dragging (live), `onDone` when the finger lifts. */
export function slider(scene: Phaser.Scene, x: number, y: number, o: {
  label: (v: number) => string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; onDone?: (v: number) => void; w?: number; depth?: number;
}) {
  const w = o.w ?? 620 * UI, depth = o.depth ?? DEPTH.modal + 1;
  const left = x - w / 2, ty = y + 26 * UI;
  const text = scene.add.text(x, y - 22 * UI, o.label(o.value), { fontFamily: theme.uiFont, fontSize: `${Math.round(theme.buttonPx)}px`, color: theme.text })
    .setOrigin(0.5).setScrollFactor(0).setDepth(depth + 1);
  const track = scene.add.rectangle(left, ty, w, 10 * UI, 0x2c2742, 1).setOrigin(0, 0.5).setStrokeStyle(2 * UI, theme.rim).setScrollFactor(0).setDepth(depth);
  const fill = scene.add.rectangle(left, ty, 1, 10 * UI, theme.rim, 1).setOrigin(0, 0.5).setScrollFactor(0).setDepth(depth);
  const knob = scene.add.circle(left, ty, 22 * UI, theme.rimHot, 1).setStrokeStyle(3 * UI, 0x000000).setScrollFactor(0).setDepth(depth + 1);
  // A tall invisible hit area, so it's easy to grab on a touch screen.
  const hit = scene.add.rectangle(left, ty, w, 90 * UI, 0, 0).setOrigin(0, 0.5).setScrollFactor(0).setDepth(depth + 2).setInteractive({ useHandCursor: true });
  let value = o.value, dragging = false;
  const show = () => {
    const f = (value - o.min) / (o.max - o.min);
    knob.x = left + f * w; fill.width = Math.max(1, f * w); text.setText(o.label(value));
  };
  const setFrom = (px: number) => {
    const f = Math.min(1, Math.max(0, (px - left) / w));
    const v = Math.round((o.min + f * (o.max - o.min)) / o.step) * o.step;
    const nv = Math.round(v * 1000) / 1000;
    if (nv !== value) { value = nv; show(); o.onChange(value); }
  };
  const stop = (e?: Phaser.Types.Input.EventData) => { e?.stopPropagation(); if (dragging) { dragging = false; o.onDone?.(value); } };
  hit.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); dragging = true; setFrom(p.x); });
  hit.on('pointermove', (p: Phaser.Input.Pointer) => { if (dragging && p.isDown) setFrom(p.x); });
  hit.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => stop(e));
  hit.on('pointerout', () => stop());
  show();
  return { destroy: () => { [text, track, fill, knob, hit].forEach((g) => g.destroy()); } };
}
