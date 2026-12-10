// Split one full-canvas RGBA layer into its separate pieces ("islands"), so a grouped layer such as
// "foreground" (a hedge on the left + a tree on the right) becomes small, trimmed props instead of one
// mostly-empty, screen-sized texture. Works on a coarse grid for speed: alpha is sampled into cells, the
// cells are grown (dilated) so a tree's loose leaves join its trunk, then joined into connected groups.
// Tiny groups (specks, stray pixels) are dropped. Each island keeps only its own pixels.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/config';

export type Raw = { data: Buffer; width: number; height: number };
export interface Island { raw: Raw; x: number; y: number; w: number; h: number; area: number }

export function islands(r: Raw, opts: { cell?: number; grow?: number; minArea?: number } = {}): Island[] {
  const { width: W, height: H, data } = r;
  const cell = opts.cell ?? Math.max(4, Math.round(W / 320)); // ~320 cells across
  const grow = opts.grow ?? 3; // cells: joins gaps up to ~2*grow*cell px
  const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
  // Opaque pixel count per cell.
  const count = new Uint32Array(gw * gh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (data[(y * W + x) * 4 + 3] > 24) count[((y / cell) | 0) * gw + ((x / cell) | 0)]++;
  }
  const solid = new Uint8Array(gw * gh);
  for (let i = 0; i < solid.length; i++) solid[i] = count[i] > 0 ? 1 : 0;
  // Dilate (square) so nearby bits join.
  const grown = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!solid[y * gw + x]) continue;
    for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < gw && Y < gh) grown[Y * gw + X] = 1;
    }
  }
  // Label connected groups (8-connected) with a stack flood fill.
  const label = new Int32Array(gw * gh).fill(-1);
  const groups: number[] = []; // opaque pixel total per group
  for (let s = 0; s < grown.length; s++) {
    if (!grown[s] || label[s] >= 0) continue;
    const id = groups.length; let total = 0;
    const stack = [s]; label[s] = id;
    while (stack.length) {
      const i = stack.pop()!; total += count[i];
      const x = i % gw, y = (i / gw) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, j = Y * gw + X;
        if (X >= 0 && Y >= 0 && X < gw && Y < gh && grown[j] && label[j] < 0) { label[j] = id; stack.push(j); }
      }
    }
    groups.push(total);
  }
  const minArea = opts.minArea ?? W * H * 0.0005; // drop specks under 0.05% of the canvas
  const out: Island[] = [];
  for (const [id, area] of groups.entries()) {
    if (area < minArea) continue;
    const buf = Buffer.alloc(data.length);
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (label[((y / cell) | 0) * gw + ((x / cell) | 0)] !== id) continue;
      const i = (y * W + x) * 4;
      if (data[i + 3] <= 8) continue;
      data.copy(buf, i, i, i + 4);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 >= 0) out.push({ raw: { data: buf, width: W, height: H }, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area });
  }
  return out.sort((p, q) => p.x - q.x); // left to right
}

/** Point in polygon (flat [x,y,x,y...] list), as in the engine's nav.ts. */
function inside(x: number, y: number, p: number[]): boolean {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [p[i], p[i + 1], p[j], p[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** The room's hotspot polygons from its .geo.json (room coordinates), or none. */
export function roomHotspots(room: string): Record<string, number[]> {
  const f = path.join(ROOT, 'src/game/rooms', `${room}.geo.json`);
  if (!fs.existsSync(f)) return {};
  return (JSON.parse(fs.readFileSync(f, 'utf8')).hotspots ?? {}) as Record<string, number[]>;
}

/**
 * The hotspot an island covers best: sampled opaque pixels (scaled into room coordinates) that fall in each
 * hotspot, as a share of the island. (ox, oy) is where the canvas's corner lands in the room. Returns the best id if it holds at least `min` of the island.
 */
export function bestHotspot(is: Island, hotspots: Record<string, number[]>, scale: number, min = 0.3, ox = 0, oy = 0): string | undefined {
  const ids = Object.keys(hotspots);
  if (!ids.length) return undefined;
  const hits = new Map<string, number>(); let n = 0;
  const step = Math.max(2, Math.round(Math.sqrt((is.w * is.h) / 4000))); // ~4000 samples
  const { data, width } = is.raw;
  for (let y = is.y; y < is.y + is.h; y += step) for (let x = is.x; x < is.x + is.w; x += step) {
    if (data[(y * width + x) * 4 + 3] <= 24) continue;
    n++;
    for (const id of ids) if (inside(ox + x * scale, oy + y * scale, hotspots[id])) hits.set(id, (hits.get(id) ?? 0) + 1);
  }
  let best: string | undefined, top = 0;
  for (const [id, k] of hits) if (k > top) { top = k; best = id; }
  return best && n && top / n >= min ? best : undefined;
}

/**
 * Pull apart things that touch only by something thin (a loose thread of twine touching a trowel): erode the
 * island's mask by `r` pixels so thin links break, find the solid parts left, then give every pixel to the
 * nearest part (growing through the original mask). Returns the island itself if it stays in one piece.
 */
export function detach(is: Island, r: number, minArea = 200): Island[] {
  const { width: W, data } = is.raw;
  const w = is.w, h = is.h, at = (x: number, y: number) => ((is.y + y) * W + is.x + x) * 4 + 3;
  const solid = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) solid[y * w + x] = data[at(x, y)] > 24 ? 1 : 0;
  // Erode: keep a pixel only if its whole (2r+1)^2 square is solid.
  const core = new Uint8Array(w * h);
  for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
    let ok = solid[y * w + x] === 1;
    for (let dy = -r; ok && dy <= r; dy++) for (let dx = -r; ok && dx <= r; dx++) ok = solid[(y + dy) * w + x + dx] === 1;
    core[y * w + x] = ok ? 1 : 0;
  }
  // Label the solid parts left.
  const label = new Int32Array(w * h).fill(-1);
  let parts = 0;
  const sizes: number[] = [];
  for (let s = 0; s < core.length; s++) {
    if (!core[s] || label[s] >= 0) continue;
    const stack = [s]; label[s] = parts; let n = 0;
    while (stack.length) {
      const i = stack.pop()!; n++;
      const x = i % w, y = (i / w) | 0;
      for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const j = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && core[j] && label[j] < 0) { label[j] = parts; stack.push(j); }
      }
    }
    sizes.push(n); parts++;
  }
  const keep = sizes.map((n) => n >= minArea);
  if (keep.filter(Boolean).length < 2) return [is];
  // Grow the kept parts back through the original mask (breadth first = nearest part wins).
  const owner = new Int32Array(w * h).fill(-1);
  let queue: number[] = [];
  for (let i = 0; i < label.length; i++) if (label[i] >= 0 && keep[label[i]]) { owner[i] = label[i]; queue.push(i); }
  while (queue.length) {
    const next: number[] = [];
    for (const i of queue) {
      const x = i % w, y = (i / w) | 0;
      for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1]]) {
        const j = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && solid[j] && owner[j] < 0) { owner[j] = owner[i]; next.push(j); }
      }
    }
    queue = next;
  }
  // Faint pixels (alpha 9-24: soft edges) take their nearest owned neighbour's part.
  const out: Island[] = [];
  for (let p = 0; p < parts; p++) {
    if (!keep[p]) continue;
    const buf = Buffer.alloc(data.length);
    let x0 = W, y0 = Infinity, x1 = -1, y1 = -1, area = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (data[i] <= 8) continue; // i is the alpha byte
      let o = owner[y * w + x];
      if (o < 0) for (let d = 1; d <= 2 && o < 0; d++) for (const [X, Y] of [[x + d, y], [x - d, y], [x, y + d], [x, y - d]]) if (o < 0 && X >= 0 && Y >= 0 && X < w && Y < h) o = owner[Y * w + X];
      if (o !== p) continue;
      data.copy(buf, i - 3, i - 3, i + 1); area++;
      const gx = is.x + x, gy = is.y + y;
      if (gx < x0) x0 = gx; if (gx > x1) x1 = gx; if (gy < y0) y0 = gy; if (gy > y1) y1 = gy;
    }
    if (x1 >= 0) out.push({ raw: { data: buf, width: W, height: is.raw.height }, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area });
  }
  return out.sort((a, b) => a.x - b.x);
}
