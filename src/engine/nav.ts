// WALKING: where characters can go and the shortest way there. Pure geometry, no Phaser (unit-testable).
//
// The walkable area is a set of polygons (they may overlap or touch) minus `blocks` (holes). The
// route is found on a visibility graph: the corners of the area plus start and end, joined wherever a
// straight line between them stays on walkable ground, then Dijkstra. This is the classic adventure-game
// walkbox approach; rooms have tens of corners, so it's instant.
import type { Point, Polygon } from './types';

const SAMPLE_PX = 6; // how finely a straight line is checked for leaving the area
const INSET_PX = 3; // corners are nudged this far inside so lines between them are walkable

export function pointInPolygon(x: number, y: number, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function closestOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return { x: a.x + t * dx, y: a.y + t * dy };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class NavMesh {
  private nodes: Point[] = [];
  private edges: number[][] = [];

  constructor(private walk: Polygon[], private blocks: Polygon[] = []) {
    // Graph nodes: every corner, nudged just inside the walkable area.
    for (const poly of [...walk, ...blocks]) {
      for (let i = 0; i < poly.length; i += 2) {
        const p = this.nudgeInside({ x: poly[i], y: poly[i + 1] });
        if (p) this.nodes.push(p);
      }
    }
    this.edges = this.nodes.map(() => []);
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        if (this.clearLine(this.nodes[i], this.nodes[j])) {
          this.edges[i].push(j);
          this.edges[j].push(i);
        }
      }
    }
  }

  isWalkable(x: number, y: number): boolean {
    return this.walk.some((p) => pointInPolygon(x, y, p)) && !this.blocks.some((p) => pointInPolygon(x, y, p));
  }

  /** Is the straight line from a to b on walkable ground all the way? */
  clearLine(a: Point, b: Point): boolean {
    const steps = Math.max(1, Math.ceil(dist(a, b) / SAMPLE_PX));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      if (!this.isWalkable(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
  }

  /** The nearest walkable point (the point itself if it's walkable). */
  nearestWalkable(p: Point): Point {
    if (this.isWalkable(p.x, p.y)) return p;
    let best: Point | null = null;
    let bestD = Infinity;
    for (const poly of [...this.walk, ...this.blocks]) {
      for (let i = 0; i < poly.length; i += 2) {
        const j = (i + 2) % poly.length;
        const c = closestOnSegment(p, { x: poly[i], y: poly[i + 1] }, { x: poly[j], y: poly[j + 1] });
        const inside = this.nudgeInside(c);
        if (inside) {
          const d = dist(p, inside);
          if (d < bestD) { bestD = d; best = inside; }
        }
      }
    }
    return best ?? p;
  }

  /** The route from a to b (a list of points ending at b, or at the nearest walkable point to b). */
  findPath(from: Point, to: Point): Point[] {
    const start = this.nearestWalkable(from);
    const end = this.nearestWalkable(to);
    if (this.clearLine(start, end)) return [end];

    // Dijkstra over corners, with start (index n) and end (index n+1) linked in for this query.
    const n = this.nodes.length;
    const pts = [...this.nodes, start, end];
    const link = (p: Point) => this.nodes.map((q, i) => (this.clearLine(p, q) ? i : -1)).filter((i) => i >= 0);
    const fromStart = link(start);
    const toEnd = new Set(link(end));
    const neighbours = (i: number): number[] => {
      if (i === n) return fromStart;
      const out = i < n ? [...this.edges[i]] : [];
      if (toEnd.has(i)) out.push(n + 1);
      return out;
    };
    const best = new Array(n + 2).fill(Infinity);
    const prev = new Array(n + 2).fill(-1);
    const done = new Array(n + 2).fill(false);
    best[n] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < n + 2; i++) if (!done[i] && best[i] < Infinity && (u < 0 || best[i] < best[u])) u = i;
      if (u < 0 || u === n + 1) break;
      done[u] = true;
      for (const v of neighbours(u)) {
        const d = best[u] + dist(pts[u], pts[v]);
        if (d < best[v]) { best[v] = d; prev[v] = u; }
      }
    }
    if (best[n + 1] === Infinity) {
      // Unreachable (two separate areas): walk as close as we can get in a straight line.
      return [start];
    }
    const route: Point[] = [];
    for (let i = n + 1; i !== n; i = prev[i]) route.unshift(pts[i]);
    return route;
  }

  private nudgeInside(p: Point): Point | null {
    if (this.isWalkable(p.x, p.y)) {
      // On or near an edge: still nudge, so lines from here don't graze the outside.
      for (const r of [INSET_PX, INSET_PX * 2]) {
        let ok = true;
        for (let a = 0; a < 8 && ok; a++) {
          if (!this.isWalkable(p.x + Math.cos((a * Math.PI) / 4) * r, p.y + Math.sin((a * Math.PI) / 4) * r)) ok = false;
        }
        if (ok) return p;
      }
    }
    for (const r of [INSET_PX, INSET_PX * 2, INSET_PX * 4]) {
      for (let a = 0; a < 16; a++) {
        const q = { x: p.x + Math.cos((a * Math.PI) / 8) * r, y: p.y + Math.sin((a * Math.PI) / 8) * r };
        if (this.isWalkable(q.x, q.y)) return q;
      }
    }
    return null;
  }
}

/** Perspective: how big a character is drawn at a given y (a straight line between two measured sizes). */
export function scaleAt(y: number, s: { farY: number; farScale: number; nearY: number; nearScale: number }): number {
  if (s.nearY === s.farY) return s.nearScale;
  const t = (y - s.farY) / (s.nearY - s.farY);
  return Math.max(0.05, s.farScale + t * (s.nearScale - s.farScale));
}

/** The middle of a polygon's bounding box (for labels and "walk to" when no spot is given). */
export function polygonCenter(poly: Polygon): Point {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < poly.length; i += 2) {
    minX = Math.min(minX, poly[i]); maxX = Math.max(maxX, poly[i]);
    minY = Math.min(minY, poly[i + 1]); maxY = Math.max(maxY, poly[i + 1]);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

export function polygonBottom(poly: Polygon): number {
  let maxY = -Infinity;
  for (let i = 1; i < poly.length; i += 2) maxY = Math.max(maxY, poly[i]);
  return maxY;
}
