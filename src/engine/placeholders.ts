// PLACEHOLDERS: stand-ins drawn in code for art that doesn't exist yet, so a room is playable (and
// testable) from its data alone. They're deliberately plain: a labelled painting, a capsule person
// with a bobbing walk, a lettered item tile.
import Phaser from 'phaser';
import type { Character, Room, RoomGeo } from './types';
import { WIDTH, HEIGHT, config } from './config';

/** A gradient sky and ground, with the room's name. Hotspots are outlined over it by RoomScene. */
export function placeholderBackground(scene: Phaser.Scene, room: Room, geo: RoomGeo): string {
  const key = `ph:bg:${room.id}`;
  if (scene.textures.exists(key)) return key;
  const w = room.width ?? WIDTH;
  const tex = scene.textures.createCanvas(key, w, HEIGHT)!;
  const ctx = tex.getContext();
  const horizon = room.placeholder?.horizonY ?? Math.min(...geo.walk.flatMap((p) => p.filter((_, i) => i % 2))) - 20;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, room.placeholder?.sky ?? '#5a7fa8');
  sky.addColorStop(1, '#c9d8e6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);
  const ground = ctx.createLinearGradient(0, horizon, 0, HEIGHT);
  ground.addColorStop(0, '#8a9a6a');
  ground.addColorStop(1, room.placeholder?.ground ?? '#4d6a3a');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, w, HEIGHT - horizon);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (const poly of geo.walk) fillPoly(ctx, poly);
  ctx.font = `bold ${Math.round(HEIGHT / 18)}px sans-serif`;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.textAlign = 'center';
  ctx.fillText(`${room.name} (placeholder art)`, w / 2, HEIGHT / 10);
  tex.refresh();
  return key;
}

function fillPoly(ctx: CanvasRenderingContext2D, poly: number[]) {
  ctx.beginPath();
  ctx.moveTo(poly[0], poly[1]);
  for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
  ctx.closePath();
  ctx.fill();
}

// Frame layout of a placeholder person: idle 0-1, walk 2-5, talk 6-7, walkUp 8-9, walkDown 10-11.
export const PH_FRAMES = { idle: [0, 1], walk: [2, 3, 4, 5], talk: [6, 7], walkUp: [8, 9], walkDown: [10, 11] };

/** A capsule person, its frames in one canvas texture. Returns the texture key. */
export function placeholderCharacter(scene: Phaser.Scene, ch: Character): string {
  const key = `ph:char:${ch.id}`;
  if (scene.textures.exists(key)) return key;
  const fw = 160, fh = Math.round(ch.placeholder?.height ?? 360);
  const tex = scene.textures.createCanvas(key, fw * 12, fh)!;
  const ctx = tex.getContext();
  const body = ch.placeholder?.body ?? ch.color;
  const head = ch.placeholder?.head ?? '#e8c39e';
  for (let f = 0; f < 12; f++) {
    const ox = f * fw;
    const walking = f >= 2 && f <= 5 || f >= 8;
    const bob = walking ? (f % 2 ? -8 : 0) : f === 1 ? -2 : 0;
    const legSwing = walking ? (f % 2 ? 14 : -14) : 0;
    const headR = fh * 0.1;
    // legs
    ctx.strokeStyle = '#2b2b33';
    ctx.lineWidth = fw * 0.12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ox + fw / 2 - 12, fh * 0.62 + bob); ctx.lineTo(ox + fw / 2 - 12 + legSwing, fh - 10);
    ctx.moveTo(ox + fw / 2 + 12, fh * 0.62 + bob); ctx.lineTo(ox + fw / 2 + 12 - legSwing, fh - 10);
    ctx.stroke();
    // body
    ctx.fillStyle = body;
    roundRect(ctx, ox + fw * 0.22, fh * 0.24 + bob, fw * 0.56, fh * 0.42, 26);
    // head
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(ox + fw / 2, fh * 0.14 + bob, headR, 0, Math.PI * 2);
    ctx.fill();
    // face: which way they look (side frames face right; up frames show the back of the head)
    if (f < 8 || f >= 10) {
      ctx.fillStyle = '#222';
      const side = f >= 2 && f <= 7 && f !== 6 && f !== 7 ? 1 : 0;
      ctx.beginPath(); ctx.arc(ox + fw / 2 + 8 + side * 10, fh * 0.13 + bob, 4, 0, Math.PI * 2); ctx.fill();
      if (!side) { ctx.beginPath(); ctx.arc(ox + fw / 2 - 8, fh * 0.13 + bob, 4, 0, Math.PI * 2); ctx.fill(); }
      // mouth open on the second talk frame
      ctx.fillStyle = '#6b1f1f';
      const open = f === 7 ? 7 : 2;
      ctx.fillRect(ox + fw / 2 - 6 + side * 10, fh * 0.17 + bob, 12, open);
    }
    tex.add(f, 0, ox, 0, fw, fh);
  }
  tex.refresh();
  return key;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

/** A lettered tile for an item without its icon. */
export function placeholderItem(scene: Phaser.Scene, id: string, name: string): string {
  const key = `ph:item:${id}`;
  if (scene.textures.exists(key)) return key;
  const s = config.art.itemSize;
  const tex = scene.textures.createCanvas(key, s, s)!;
  const ctx = tex.getContext();
  let hash = 0;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  ctx.fillStyle = `hsl(${hash % 360}, 45%, 45%)`;
  roundRect(ctx, 8, 8, s - 16, s - 16, 22);
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.round(s * 0.42)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.replace(/^(the|a|an) /i, '').slice(0, 2).toUpperCase(), s / 2, s / 2 + 4);
  tex.refresh();
  return key;
}

/** A plain block for a prop without its picture (only if the prop asks for one). */
export function placeholderProp(scene: Phaser.Scene, id: string, w: number, h: number, color: string): string {
  const key = `ph:prop:${id}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  ctx.fillStyle = color;
  roundRect(ctx, 0, 0, w, h, Math.min(w, h) * 0.25);
  tex.refresh();
  return key;
}
