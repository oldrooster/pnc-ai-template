// KEY COLOURS: the flat background a cut-out is painted on, then removed. Magenta is the default; a
// character with pink/purple/magenta in it goes on green, a mostly-green one on blue (pnc-character).
// One measure works for all three: how far a pixel leans towards the key = its weakest key channel minus
// its strongest other channel (magenta: min(R,B) - G; green: G - max(R,B); blue: B - max(R,G)).
// Every tool finds the key itself (`auto`): from a picture's border, or from a cut-out's edge halo.
import sharp from 'sharp';

export const KEYS: Record<string, number[]> = { magenta: [255, 0, 255], green: [0, 255, 0], blue: [0, 0, 255] };

/** --key: a name (magenta/green/blue), a hex colour, or undefined/'auto' (null: find it). */
export function parseKey(v: string | undefined): number[] | null {
  if (!v || v === 'auto') return null;
  if (KEYS[v]) return KEYS[v];
  return [1, 3, 5].map((i) => parseInt(v.replace('#', '').padStart(6, '0').slice(i - 1, i + 1), 16));
}

export const keyName = (k: number[]) => Object.entries(KEYS).find(([, c]) => c.every((x, i) => x === k[i]))?.[0] ?? `rgb(${k.join(',')})`;

/** How far (r,g,b) leans towards the key (0 or less = not at all). */
export function leanOf(key: number[]) {
  const on = [0, 1, 2].filter((c) => key[c] > 127), off = [0, 1, 2].filter((c) => key[c] <= 127);
  return (r: number, g: number, b: number) => {
    const p = [r, g, b];
    return Math.min(...on.map((c) => p[c])) - (off.length ? Math.max(...off.map((c) => p[c])) : 0);
  };
}

/** Take `amount` of the key's cast off pixel i (its key channels, down towards the others). */
export function despill(d: Buffer, i: number, key: number[], amount: number) {
  for (let c = 0; c < 3; c++) if (key[c] > 127) d[i + c] = Math.max(0, d[i + c] - amount);
}

/** The key of a picture on a flat background: the nearest of KEYS to its border's median colour. */
export async function detectKey(file: string | Buffer): Promise<number[]> {
  const { data, info } = await sharp(file).removeAlpha().resize(256, 256, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const ch: number[][] = [[], [], []];
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    if (x > 6 && y > 6 && x < 249 && y < 249) continue;
    const i = (y * info.width + x) * 3;
    for (let c = 0; c < 3; c++) ch[c].push(data[i + c]);
  }
  const med = ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
  return Object.values(KEYS).sort((a, b) => dist(a, med) - dist(b, med))[0];
}

/** The key whose halo a cut-out (RGBA) carries: the KEY most edge pixels lean towards (null: no halo). */
export function edgeKey(d: Buffer, W: number, H: number): number[] | null {
  const counts = new Map<number[], number>();
  let edge = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = y * W + x, i = k * 4;
    if (d[i + 3] < 16) continue;
    if (d[i - 4 + 3] >= 16 && d[i + 4 + 3] >= 16 && d[(k - W) * 4 + 3] >= 16 && d[(k + W) * 4 + 3] >= 16) continue;
    edge++;
    for (const key of Object.values(KEYS)) if (leanOf(key)(d[i], d[i + 1], d[i + 2]) > 20) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > edge * 0.2 ? best[0] : null;
}

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
