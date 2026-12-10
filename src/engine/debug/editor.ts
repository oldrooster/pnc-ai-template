// THE GEOMETRY EDITOR (E, with ?debug on the dev server): draw and fix a room's walk areas, blocks,
// hotspot and trigger shapes and named spots over its painting, then save them to
// src/game/rooms/<room>.geo.json (through the dev server: vite.config.ts).
//
//   [ / ]       previous / next layer (walk 1, walk 2..., block 1..., hotspot:<id>, trigger:<id>, spots)
//   click       add a corner at the end of the current shape (or move a spot, on the spots layer)
//   drag        move a corner
//   right-click delete the corner under the pointer
//   N           new walk area      B  new block      P  add a named spot here
//   C           clear the current shape                S  save        E  leave
//   K           set the perspective: two clicks, far then near, each asking its scale
//
// Claude drafts these shapes from the painting (the pnc-room skill); this is for fine-tuning them.
import Phaser from 'phaser';
import type { RoomScene } from '../scenes/RoomScene';
import type { RoomGeo } from '../types';
import { DEPTH } from '../config';

type Layer = { label: string; get: () => number[]; set: (p: number[]) => void } | { label: 'spots' };

export class Editor {
  private g: Phaser.GameObjects.Graphics;
  private help: Phaser.GameObjects.Text;
  private layers: Layer[] = [];
  private index = 0;
  private dragging: number | null = null;
  private geo: RoomGeo;
  private perspective: { farY?: number } | null = null;
  private keys: [string, () => void][] = [];

  constructor(private scene: RoomScene) {
    this.geo = structuredClone(scene.geo);
    this.g = scene.add.graphics().setDepth(DEPTH.debug);
    this.help = scene.add.text(10, 10, '', { fontFamily: 'monospace', fontSize: '20px', color: '#fff', backgroundColor: '#000c' })
      .setScrollFactor(0).setDepth(DEPTH.debug + 1);
    for (const h of scene.room.hotspots ?? []) this.geo.hotspots[h.id] ??= [];
    for (const t of scene.room.triggers ?? []) (this.geo.triggers ??= {})[t.id] ??= [];
    this.buildLayers();
    scene.input.on('pointerdown', this.down, this);
    scene.input.on('pointermove', this.move, this);
    scene.input.on('pointerup', this.up, this);
    const on = (key: string, fn: () => void) => { scene.input.keyboard!.on(`keydown-${key}`, fn); this.keys.push([key, fn]); };
    on('OPEN_BRACKET', () => this.select(this.index - 1));
    on('CLOSED_BRACKET', () => this.select(this.index + 1));
    on('N', () => { this.geo.walk.push([]); this.buildLayers(); this.select(this.geo.walk.length - 1); });
    on('B', () => { (this.geo.blocks ??= []).push([]); this.buildLayers(); this.select(this.geo.walk.length + this.geo.blocks.length - 1); });
    on('C', () => { const l = this.layers[this.index]; if ('get' in l) l.set([]); this.draw(); });
    on('S', () => this.save());
    on('K', () => { this.perspective = {}; this.draw(); });
    this.draw();
  }

  private buildLayers() {
    const geo = this.geo;
    this.layers = [
      ...geo.walk.map((_, i) => ({ label: `walk ${i + 1}`, get: () => geo.walk[i], set: (p: number[]) => (geo.walk[i] = p) })),
      ...(geo.blocks ?? []).map((_, i) => ({ label: `block ${i + 1}`, get: () => geo.blocks![i], set: (p: number[]) => (geo.blocks![i] = p) })),
      ...Object.keys(geo.hotspots).map((id) => ({ label: `hotspot:${id}`, get: () => geo.hotspots[id], set: (p: number[]) => (geo.hotspots[id] = p) })),
      ...Object.keys(geo.triggers ?? {}).map((id) => ({ label: `trigger:${id}`, get: () => geo.triggers![id], set: (p: number[]) => (geo.triggers![id] = p) })),
      { label: 'spots' as const },
    ];
  }

  private select(i: number) {
    this.index = (i + this.layers.length) % this.layers.length;
    this.draw();
  }

  private nearCorner(x: number, y: number): number | null {
    const l = this.layers[this.index];
    if (!('get' in l)) return null;
    const p = l.get();
    for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - x, p[i + 1] - y) < 16) return i;
    return null;
  }

  private down(p: Phaser.Input.Pointer) {
    const x = Math.round(p.worldX), y = Math.round(p.worldY);
    if (this.perspective) {
      const s = Number(prompt(`Character scale at y ${y}? (1 = full size)`, '1'));
      if (!s) { this.perspective = null; return this.draw(); }
      if (this.perspective.farY === undefined) {
        this.perspective.farY = y;
        this.geo.scale.farY = y; this.geo.scale.farScale = s;
      } else {
        this.geo.scale.nearY = y; this.geo.scale.nearScale = s;
        this.perspective = null;
      }
      return this.draw();
    }
    const l = this.layers[this.index];
    if (!('get' in l)) {
      const name = prompt('Spot name (existing name moves it):', 'start');
      if (name) this.geo.spots[name] = { ...this.geo.spots[name], x, y };
      return this.draw();
    }
    const c = this.nearCorner(x, y);
    if (p.rightButtonDown()) {
      if (c !== null) { const pts = l.get(); pts.splice(c, 2); }
      return this.draw();
    }
    if (c !== null) { this.dragging = c; return; }
    l.get().push(x, y);
    this.draw();
  }

  private move(p: Phaser.Input.Pointer) {
    if (this.dragging === null) return;
    const l = this.layers[this.index];
    if (!('get' in l)) return;
    const pts = l.get();
    pts[this.dragging] = Math.round(p.worldX);
    pts[this.dragging + 1] = Math.round(p.worldY);
    this.draw();
  }

  private up() { this.dragging = null; }

  private draw() {
    const g = this.g.clear();
    this.layers.forEach((l, i) => {
      if (!('get' in l)) return;
      const pts = l.get();
      if (!pts.length) return;
      const color = l.label.startsWith('walk') ? 0x00ff00 : l.label.startsWith('block') ? 0xff0000 : l.label.startsWith('trigger') ? 0x00ffff : 0xffff00;
      const active = i === this.index;
      g.lineStyle(active ? 4 : 2, color, active ? 1 : 0.5).beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
      g.closePath().strokePath();
      if (active) for (let k = 0; k < pts.length; k += 2) g.fillStyle(0xffffff, 1).fillCircle(pts[k], pts[k + 1], 7);
    });
    for (const [name, s] of Object.entries(this.geo.spots)) {
      g.fillStyle(0xff00ff, 1).fillCircle(s.x, s.y, 9);
      void name;
    }
    const s = this.geo.scale;
    g.lineStyle(2, 0xff8800, 0.8).lineBetween(0, s.farY, 4000, s.farY).lineBetween(0, s.nearY, 4000, s.nearY);
    const layer = this.layers[this.index].label;
    this.help.setText([
      `EDITOR  ${this.scene.room.id}   layer: ${layer}   ([ ] to change)`,
      this.perspective ? 'PERSPECTIVE: click the far line, then the near line' : 'click add  drag move  right-click delete  N walk  B block  P/spots layer  K perspective  C clear  S save  E exit',
      `scale: far y ${s.farY} x${s.farScale}, near y ${s.nearY} x${s.nearScale}   spots: ${Object.keys(this.geo.spots).join(', ')}`,
    ].join('\n'));
  }

  private async save() {
    const geo = { ...this.geo, walk: this.geo.walk.filter((p) => p.length >= 6), blocks: (this.geo.blocks ?? []).filter((p) => p.length >= 6) };
    const r = await fetch('/__editor/save-geo', { method: 'POST', body: JSON.stringify({ room: this.scene.room.id, geo }) });
    const res = await r.json().catch(() => ({ ok: false, error: 'no dev server' }));
    this.help.setText(res.ok ? `Saved ${res.file}` : `Save failed: ${res.error}`);
  }

  close() {
    const s = this.scene;
    s.input.off('pointerdown', this.down, this);
    s.input.off('pointermove', this.move, this);
    s.input.off('pointerup', this.up, this);
    for (const [k, fn] of this.keys) s.input.keyboard!.off(`keydown-${k}`, fn);
    this.g.destroy();
    this.help.destroy();
  }
}
