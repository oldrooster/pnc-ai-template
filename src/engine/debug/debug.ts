// DEBUG TOOLS (open the game with ?debug):
//   D  overlay: walk areas (green), blocks (red), hotspots (yellow), triggers (cyan), spots (dots),
//      pointer coordinates and texture memory
//   T  teleport to any room       I  give/take any item       F  set/clear any flag
//   E  the geometry editor (src/engine/debug/editor.ts)
// Lists are plain HTML over the canvas: quick to build, and not part of the game's look.
import Phaser from 'phaser';
import type { RoomScene } from '../scenes/RoomScene';
import { DEPTH } from '../config';
import { game } from '../registry';
import { state, giveItem, removeItem } from '../state';
import { textureMB } from '../assets';
import { Editor } from './editor';

export function attachDebug(scene: RoomScene) {
  (window as unknown as { game: Phaser.Game }).game = scene.game;
  const g = scene.add.graphics().setDepth(DEPTH.debug);
  const info = scene.add.text(10, 10, '', { fontFamily: 'monospace', fontSize: '22px', color: '#0f0', backgroundColor: '#000a' })
    .setScrollFactor(0).setDepth(DEPTH.debug + 1);
  let on = sessionStorage.getItem('pnc:overlay') === '1';
  let editor: Editor | null = null;

  const draw = () => {
    g.clear();
    info.setVisible(on);
    if (!on || editor) return;
    const geo = scene.geo;
    const poly = (p: number[], color: number, alpha = 0.18) => {
      const pts = [];
      for (let i = 0; i < p.length; i += 2) pts.push(new Phaser.Math.Vector2(p[i], p[i + 1]));
      g.fillStyle(color, alpha).fillPoints(pts, true).lineStyle(3, color, 0.9).strokePoints(pts, true);
    };
    geo.walk.forEach((p) => poly(p, 0x00ff00));
    geo.blocks?.forEach((p) => poly(p, 0xff0000));
    Object.values(geo.hotspots).forEach((p) => poly(p, 0xffff00, 0.1));
    Object.values(geo.triggers ?? {}).forEach((p) => poly(p, 0x00ffff, 0.1));
    for (const s of Object.values(geo.spots)) g.fillStyle(0xff00ff, 1).fillCircle(s.x, s.y, 8);
  };
  draw();

  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (on) info.setText(`${state.room}  x ${Math.round(p.worldX)}  y ${Math.round(p.worldY)}  tex ${textureMB(scene).toFixed(0)} MB`);
  });

  const kb = scene.input.keyboard!;
  kb.on('keydown-D', () => { on = !on; sessionStorage.setItem('pnc:overlay', on ? '1' : '0'); draw(); });
  kb.on('keydown-T', () => list('Teleport', Object.keys(game().rooms), (id) => { closeList(); scene.goTo(id); }));
  kb.on('keydown-I', () => list('Items (click to toggle)', Object.keys(game().items), (id) => {
    if (state.inventory.includes(id)) removeItem(id); else giveItem(id);
    scene.refresh();
  }, (id) => state.inventory.includes(id)));
  kb.on('keydown-F', () => list('Flags (click to toggle)', allFlags(), (f) => {
    if (state.flags[f]) delete state.flags[f]; else state.flags[f] = true;
    scene.refresh();
  }, (f) => Boolean(state.flags[f])));
  kb.on('keydown-E', () => {
    if (editor) { editor.close(); editor = null; scene.editing = false; draw(); return; }
    scene.editing = true;
    editor = new Editor(scene);
    g.clear();
  });
  kb.on('keydown-ESC', closeList);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { closeList(); editor?.close(); });
}

/** Every flag any data mentions (a crude scan, good enough for a cheat list). */
function allFlags(): string[] {
  const json = JSON.stringify(game());
  const out = new Set<string>(Object.keys(state.flags));
  for (const m of json.matchAll(/"(?:if|unless|set|clear)":(\[[^\]]*\]|"[^"]*")/g)) {
    for (const f of m[1].matchAll(/"([^"]+)"/g)) out.add(f[1]);
  }
  return [...out].sort();
}

let listEl: HTMLDivElement | null = null;
function closeList() { listEl?.remove(); listEl = null; }

function list(title: string, entries: string[], pick: (id: string) => void, isOn?: (id: string) => boolean) {
  closeList();
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;top:10px;left:10px;max-height:90vh;overflow:auto;background:#111e;color:#eee;font:16px monospace;padding:10px;z-index:10;border:1px solid #666';
  const render = () => {
    el.innerHTML = `<b>${title}</b> <span style="float:right;cursor:pointer" data-x>✕</span><br>` + entries
      .map((e) => `<div data-id="${e}" style="cursor:pointer;padding:3px;${isOn?.(e) ? 'color:#6f6' : ''}">${isOn?.(e) ? '● ' : ''}${e}</div>`).join('');
  };
  render();
  el.onclick = (ev) => {
    const target = ev.target as HTMLElement;
    if (target.dataset.x !== undefined) return closeList();
    const id = target.dataset.id;
    if (id) { pick(id); if (listEl) render(); }
  };
  document.body.appendChild(el);
  listEl = el;
}
