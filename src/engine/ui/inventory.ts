// THE BAG: a panel of item icons.
//   Tap an item: look at it. Hold: the verb coin (Look / Use). "Use" then waits for a tap on the target.
//   Drag an item onto the room: use it there. Onto another item: combine them.
//   A label shows "Use X on Y" while dragging.
import Phaser from 'phaser';
import { DEPTH, UI, WIDTH, HEIGHT, HOLD_MS, DRAG_PX } from '../config';
import { theme } from './theme';
import { openVerbCoin } from './verbcoin';
import { fmt } from '../i18n';
import type { Verb } from '../types';

export interface BagCallbacks {
  items: () => string[];
  icon: (id: string) => string;
  name: (id: string) => string;
  look: (id: string) => void;
  select: (id: string) => void; // "Use" chosen from the coin: the next tap picks the target
  combine: (a: string, b: string) => void;
  useAt: (id: string, worldX: number, worldY: number) => void;
  targetName: (worldX: number, worldY: number) => string | null; // what's under the pointer in the room
}

const CELL = 170 * UI;

export class Bag {
  private parts: Phaser.GameObjects.GameObject[] = [];
  private cells: { id: string; x: number; y: number }[] = [];
  open = false;
  private top = 0;

  constructor(private scene: Phaser.Scene, private cb: BagCallbacks) {}

  toggle() { if (this.open) this.close(); else this.show(); }

  show() {
    this.close();
    this.open = true;
    const items = this.cb.items();
    const cols = Math.max(1, Math.floor((WIDTH - 200 * UI) / CELL));
    const rows = Math.max(1, Math.ceil(items.length / cols));
    const h = rows * CELL + 60 * UI;
    this.top = HEIGHT - h - 150 * UI;
    const bg = this.scene.add.rectangle(100 * UI, this.top, WIDTH - 200 * UI, h, theme.panel, theme.panelAlpha)
      .setOrigin(0).setStrokeStyle(4 * UI, theme.rim).setScrollFactor(0).setDepth(DEPTH.modal).setInteractive();
    bg.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
    bg.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation());
    this.parts.push(bg);
    if (!items.length) {
      this.parts.push(this.scene.add.text(WIDTH / 2, this.top + h / 2, 'Empty', { fontFamily: theme.uiFont, fontSize: `${Math.round(36 * UI)}px`, color: theme.textDim })
        .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH.modal + 1));
    }
    this.cells = items.map((id, i) => {
      const x = 100 * UI + 30 * UI + (i % cols) * CELL + CELL / 2;
      const y = this.top + 30 * UI + Math.floor(i / cols) * CELL + CELL / 2;
      const img = this.scene.add.image(x, y, this.cb.icon(id)).setScrollFactor(0).setDepth(DEPTH.modal + 1);
      img.setScale((CELL * 0.8) / Math.max(img.width, img.height));
      img.setInteractive({ useHandCursor: true });
      img.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.press(id, img, p);
      });
      this.parts.push(img);
      return { id, x, y };
    });
  }

  close() {
    this.open = false;
    this.parts.forEach((p) => p.destroy());
    this.parts = [];
    this.cells = [];
  }

  private itemAt(x: number, y: number): string | null {
    return this.cells.find((c) => Math.abs(c.x - x) < CELL / 2 && Math.abs(c.y - y) < CELL / 2)?.id ?? null;
  }

  private press(id: string, img: Phaser.GameObjects.Image, p: Phaser.Input.Pointer) {
    const scene = this.scene;
    const startX = p.x, startY = p.y;
    let dragging = false;
    let leftPanel = false; // once a drag leaves the bag, the bag stays hidden and the whole screen is the room
    let ghost: Phaser.GameObjects.Image | null = null;
    let label: Phaser.GameObjects.Text | null = null;
    const hold = scene.time.delayedCall(HOLD_MS, () => {
      cleanup();
      const verbs = [{ id: 'look' as Verb, label: fmt('Look at {a}', { a: this.cb.name(id) }) }, { id: 'use' as Verb, label: fmt('Use {a}...', { a: this.cb.name(id) }) }];
      openVerbCoin(scene, startX, startY, verbs, (v) => (v === 'look' ? this.cb.look(id) : (this.close(), this.cb.select(id))));
    });
    const onMove = (q: Phaser.Input.Pointer) => {
      if (!dragging && Math.hypot(q.x - startX, q.y - startY) > DRAG_PX) {
        dragging = true;
        hold.remove();
        img.setAlpha(0.35);
        ghost = scene.add.image(q.x, q.y, img.texture.key).setScale(img.scale).setScrollFactor(0).setDepth(DEPTH.modal + 10);
        label = scene.add.text(q.x, q.y, '', { fontFamily: theme.uiFont, fontSize: `${Math.round(38 * UI)}px`, color: '#fff', stroke: '#000', strokeThickness: 8 * UI })
          .setOrigin(0.5, 1).setScrollFactor(0).setDepth(DEPTH.modal + 11);
      }
      if (!dragging || !ghost || !label) return;
      ghost.setPosition(q.x, q.y);
      if (q.y < this.top && !leftPanel) {
        leftPanel = true;
        // Leaving the panel hides it for the rest of the drag, so things in the room under it can be targets.
        for (const part of this.parts) (part as unknown as Phaser.GameObjects.Components.Visible).setVisible?.(false);
      }
      const overPanel = !leftPanel;
      const other = overPanel ? this.itemAt(q.x, q.y) : null;
      const target = overPanel ? (other && other !== id ? this.cb.name(other) : null) : this.cb.targetName(q.worldX, q.worldY);
      label.setText(target ? fmt('Use {a} on {b}', { a: this.cb.name(id), b: target }) : fmt('Use {a}...', { a: this.cb.name(id) }));
      label.setPosition(q.x, q.y - ghost.displayHeight / 2 - 8 * UI);
    };
    const onUp = (q: Phaser.Input.Pointer) => {
      const wasDragging = dragging;
      if (hold.getProgress() < 1) hold.remove();
      cleanup();
      if (!wasDragging) {
        if (hold.getProgress() < 1) this.cb.look(id);
        return;
      }
      if (!leftPanel) {
        for (const part of this.parts) (part as unknown as Phaser.GameObjects.Components.Visible).setVisible?.(true);
        img.setAlpha(1);
        const other = this.itemAt(q.x, q.y);
        if (other && other !== id) { this.close(); this.cb.combine(id, other); }
      } else {
        this.close();
        this.cb.useAt(id, q.worldX, q.worldY);
      }
    };
    const cleanup = () => {
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
      ghost?.destroy();
      label?.destroy();
      img.setAlpha(1);
    };
    scene.input.on('pointermove', onMove);
    scene.input.on('pointerup', onUp);
  }
}
