// IMAGE POST-PROCESSING: turn generated pictures into game assets. Outputs carry no metadata (EXIF/GPS
// is stripped by sharp). Sizes and thresholds come from game.config.json `art`.
//
//   npm run img -- bg <master> --id garden [--width 2560]       room painting -> public/assets/backgrounds/<id>.jpg
//   npm run img -- split <in> <out-dir> --names bag,settings,hint [--size 256]   one picture of several things
//       (an icon set drawn in one call) -> one trimmed square PNG each, named in reading order
//   npm run img -- cutout <in> <out> [--key magenta|green|blue|#hex] [--tol 90] [--room-width 1920] [--strict]
//        Key out a flat key-colour background (found from the border unless --key; see tools/img/key.ts) (a foreground prop painted on magenta, or a room-painting edit with
//        everything but the prop flooded magenta), trim, and print where it goes. With --room-width the input
//        is a whole room painting: the prop is scaled to the room and its x/y are printed for the room's `props`.
//   npm run img -- trim <in> <out> [--room-width 1920]           same, for an image that already has transparency
//   npm run img -- layers <dir> --room garden [--room-width W] [--whole]   a `gen layers` set -> the room's
//        background (layer 0) and trimmed props in public/assets/props/<room>/, printing the `props` entries.
//        Each layer (usually one, "props", with every thing) is cut into its separate pieces (--whole keeps it
//        as one): pieces at the screen's bottom/top edge get layer 'front', the rest a bottom-edge depth, and
//        each the hotspot it covers. A layer named "foreground"/"front" is all 'front'. The set is
//        kept as the master in art/masters/layers/<room>/. --grow N (cells, default 3): lower it if
//        nearby things merge into one piece; --detach N (px) also splits things joined only by something
//        thinner than 2N px (a loose thread, a cable). --place x,y,width: the split was of one prop picture (not a room
//        painting): its layers are placed together at x,y with that width, and the background is left alone.
//   npm run img -- item <in> <out> [--clear-white]               -> 144x144 item icon with a dark outline
//   npm run img -- quantize <in> [--colors 256]                  keep a palette version only if it's near-identical
//   npm run img -- frames <video> <dir> [--fps 12]               video -> numbered PNG frames (ffmpeg; without it
//        the test browser decodes it)
//   npm run img -- pad <pose> <out.png> [--height 0.75]          a pose on magenta -> figure at that share of the
//        height, centred, same canvas (video start frames: models bob and zoom, keep room)
//   npm run img -- check-frames <dir>                            judge an animation clip: background, size, drift,
//        feet line, loop, leg motion (one line of numbers)
//   npm run img -- key-frames <dir> [--key magenta|green|blue] [--tol 90]   cutout every frame in a folder, in place
//   npm run img -- loop <dir> [--min 8] [--max 16]               the best pair of frames to loop between
//        (a walk cycle is two steps: ~10-14 frames at 12 fps; --max keeps the sheet small)
//   npm run img -- sheet <dir> <out.png> [--from 3 --to 18] [--scale 0.6]   frames -> one cropped sheet + its
//        AnimDef; --scale shrinks frames to their largest on-screen size (same --scale for all of a character's sheets);
//        --feet median for walkUp/walkDown (the ground line from the typical frame, not the lowest step)
//   npm run img -- scene-clip <video|frames-dir> --snap art/takes/clips/<id> --out public/assets/clips/<room>/<id>
//        [--scale 1] [--fps 12] [--from N --to N] [--threshold 40] [--grow 3] [--edge 12] [--webp near|lossless|90] [--no-colour] [--mask]
//        a video made from an `npm run snap` box -> an atlas (<id>.json + <id>-N.webp pages): the rectangle around what moves, lined up and colour-matched
//        to the painting, plus the room's `clips` entry (pnc-scene-clip). Writes preview.jpg in the snap folder.
//   npm run img -- defringe <png...> [--band 3]                  remove a key-colour halo from cut-out edges, in place
//        (edge pixels take the clean colour just inside; img sheet does it itself)
//   npm run img -- centre-feet <sheet.png> --frame 163x393 --frames 26 --feet 388   pad an older sheet's frames so
//        the feet are at the frame centre (img sheet does it already): idle/talk/walk then don't slide on a switch
//   npm run img -- pixelate <in> <out> --width 320 --height 180 [--colors 32]
//   npm run img -- info <file>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { loadConfig, ROOT } from '../lib/config';
import { rel, updateManifest } from '../lib/art';
import { parseArgs } from '../lib/args';
import { islands, bestHotspot, roomHotspots, detach, type Island } from './islands';
import { browserFrames, checkFrames } from './clip';
import { sceneClip } from './sceneclip';
import { parseKey, keyName, leanOf, despill, detectKey, edgeKey } from './key';

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opt, has } = parseArgs(rest);
const cfg = loadConfig();
const art = cfg.art as Omit<typeof cfg.art, 'pixel'> & { pixel: null | { baseWidth: number; baseHeight: number; paletteColors: number } };

type Raw = { data: Buffer; width: number; height: number };
async function rgba(file: string | Buffer): Promise<Raw> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
const toPng = (r: Raw) => sharp(r.data, { raw: { width: r.width, height: r.height, channels: 4 } }).png();

/** Remove the key colour's halo from a cut-out's edge. Keying leaves edge pixels part-blended with the
 *  background (Pip's sheets: 70-84% of edge pixels magenta-tinted, by ~60 levels, from video compression).
 *  In the band of `band` px next to transparency, each pixel's lean towards the key (key.ts; magenta:
 *  min(R,B) - G) is taken off the key's channels: a pink rim turns back into the colour under it and a
 *  purple-black ink line back into black. The key: given, or the one the edge pixels lean towards. (Borrowing the colour from further in was tried: it painted over the ink outline, 2026-12-11.)
 *  The inside of the figure is never touched. Returns pixels fixed. */
function defringe(r: Raw, keyIn: number[] | null = null, band = 3, tint = 8) {
  const { data: d, width: W, height: H } = r;
  const key = keyIn ?? edgeKey(d, W, H); // auto: the key the edge leans towards
  if (!key) return 0;
  const lean = leanOf(key);
  // Distance (in px, up to band) from transparency, by repeated 4-neighbour passes.
  const far = band + 1, dist = new Uint8Array(W * H).fill(far);
  for (let k = 0; k < W * H; k++) if (d[k * 4 + 3] < 16) dist[k] = 0;
  for (let step = 1; step <= band; step++) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (dist[k] !== far) continue;
      if ((x > 0 && dist[k - 1] === step - 1) || (x < W - 1 && dist[k + 1] === step - 1) || (y > 0 && dist[k - W] === step - 1) || (y < H - 1 && dist[k + W] === step - 1)) dist[k] = step;
    }
  }
  let fixed = 0;
  for (let k = 0; k < W * H; k++) {
    if (dist[k] === 0 || dist[k] > band) continue;
    const i = k * 4, sp = lean(d[i], d[i + 1], d[i + 2]);
    if (sp <= tint) continue;
    despill(d, i, key, sp); fixed++;
  }
  return fixed;
}

/** Make pixels near the key colour transparent, with a soft edge and the colour cast removed from edges. */
function keyOut(r: Raw, key: number[], tol: number, strict: boolean) {
  const d = r.data, lean0 = leanOf(key);
  for (let i = 0; i < d.length; i += 4) {
    const [R, G, B] = [d[i], d[i + 1], d[i + 2]];
    const dist = Math.hypot(R - key[0], G - key[1], B - key[2]);
    // Leaning towards the key (magenta: strong red and blue, weak green; see key.ts). --strict only keys the
    // very flat colour (a subject close to the key: better, put it on another key).
    const lean = lean0(R, G, B);
    if (dist < tol * (strict ? 0.5 : 1)) d[i + 3] = 0;
    else if (dist < tol * 1.8 && lean > (strict ? 120 : 60)) {
      const a = Math.min(1, (dist - tol) / (tol * 0.8));
      d[i + 3] = Math.round(d[i + 3] * a);
      despill(d, i, key, Math.round(lean * (1 - a))); // pull the key's channels down towards the others
    }
  }
}

/** Bounding box of pixels with alpha above a threshold. */
function bbox(r: Raw, minAlpha = 8) {
  let x0 = r.width, y0 = r.height, x1 = -1, y1 = -1;
  for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) {
    if (r.data[(y * r.width + x) * 4 + 3] > minAlpha) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function placeTrimmed(r: Raw, out: string) {
  const b = bbox(r);
  if (!b) throw new Error('Nothing left after keying: check --key / --tol');
  const roomWidth = Number(opt('room-width', '0'));
  const scale = roomWidth ? roomWidth / r.width : 1;
  let img = toPng(r).extract({ left: b.x, top: b.y, width: b.w, height: b.h });
  if (scale !== 1) img = sharp(await img.toBuffer()).resize(Math.round(b.w * scale), Math.round(b.h * scale));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await img.png({ compressionLevel: 9 }).toFile(out);
  const x = Math.round(b.x * scale), y = Math.round(b.y * scale);
  console.log(`Saved ${out} (${Math.round(b.w * scale)}x${Math.round(b.h * scale)})`);
  console.log(`Prop: { id: '${path.basename(out, '.png')}', image: '${rel(out).replace(/^public\/assets\//, '')}', x: ${x}, y: ${y}, layer: 'front' }`);
}

/** Flood-fill transparency from the edges for pixels close to the corner colour (white or flat backgrounds). */
function clearBackgroundFromEdges(r: Raw, tol = 40, everywhere = false) {
  const d = r.data, w = r.width, h = r.height;
  const c = [0, 1, 2].map((k) => (d[k] + d[(w - 1) * 4 + k] + d[((h - 1) * w) * 4 + k] + d[((h * w) - 1) * 4 + k]) / 4);
  const near = (i: number) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]) < tol;
  if (everywhere) { for (let i = 0; i < d.length; i += 4) if (near(i)) d[i + 3] = 0; return; }
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p]) continue;
    seen[p] = 1;
    if (!near(p * 4)) continue;
    d[p * 4 + 3] = 0;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
}

function hasTransparency(r: Raw) {
  for (let i = 3; i < r.data.length; i += 4) if (r.data[i] < 250) return true;
  return false;
}

/** One picture of several things (an icon set drawn in one call) -> one square PNG per thing, named in
 *  reading order (rows top to bottom, then left to right). Keeps the biggest pieces, one per name. */
async function split(input: string, dir: string, names: string[], size: number) {
  const r = await rgba(input);
  if (!hasTransparency(r)) clearBackgroundFromEdges(r, 40, has('clear-white'));
  const found = islands(r).sort((p, q) => q.area - p.area).slice(0, names.length);
  if (found.length < names.length) throw new Error(`Found ${found.length} things for ${names.length} names: check the picture`);
  // Reading order: a new row starts when a piece's centre is below the current row's lowest bottom.
  const byY = [...found].sort((p, q) => p.y + p.h / 2 - (q.y + q.h / 2));
  const rows: Island[][] = [];
  for (const p of byY) {
    const row = rows.at(-1);
    if (row && p.y + p.h / 2 < Math.max(...row.map((q) => q.y + q.h))) row.push(p); else rows.push([p]);
  }
  const ordered = rows.flatMap((row) => row.sort((p, q) => p.x - q.x));
  fs.mkdirSync(dir, { recursive: true });
  for (const [i, p] of ordered.entries()) {
    const out = path.join(dir, `${names[i]}.png`);
    await toPng(p.raw).extract({ left: p.x, top: p.y, width: p.w, height: p.h })
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: art.pixel ? 'nearest' : 'lanczos3' })
      .png().toFile(out);
    console.log(`Saved ${path.relative(ROOT, out)} (${size}x${size}, from ${p.w}x${p.h} at ${p.x},${p.y})`);
  }
}

async function item(input: string, out: string) {
  const size = Number(opt('size', String(art.itemSize)));
  const outline = has('no-outline') ? 0 : art.itemOutlinePx;
  const r = await rgba(input);
  if (!hasTransparency(r)) clearBackgroundFromEdges(r, 40, has('clear-white'));
  const b = bbox(r, 24);
  if (!b) throw new Error('Nothing left of the item');
  const inner = size - outline * 2 - 4;
  const fitted = await toPng(r).extract({ left: b.x, top: b.y, width: b.w, height: b.h })
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: art.pixel ? 'nearest' : 'lanczos3' })
    .extend({ top: outline + 2, bottom: outline + 2, left: outline + 2, right: outline + 2, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw().toBuffer({ resolveWithObject: true });
  const f: Raw = { data: fitted.data, width: fitted.info.width, height: fitted.info.height };
  if (outline) {
    // A dark outline: wherever a pixel is transparent but within `outline` px of the item.
    const src = Buffer.from(f.data);
    for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
      const i = (y * f.width + x) * 4;
      if (src[i + 3] > 128) continue;
      let near = false;
      for (let dy = -outline; dy <= outline && !near; dy++) for (let dx = -outline; dx <= outline && !near; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < f.width && yy < f.height && dx * dx + dy * dy <= outline * outline && src[(yy * f.width + xx) * 4 + 3] > 128) near = true;
      }
      if (near) { f.data[i] = 24; f.data[i + 1] = 18; f.data[i + 2] = 22; f.data[i + 3] = 255; }
    }
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await toPng(f).toFile(out);
  console.log(`Saved ${out} (${f.width}x${f.height})`);
}

/** Palette version: kept only if the average change and the worst 1% are within the config's limits. */
async function quantize(input: string, out = input, colors = art.quantize.colors) {
  const orig = await rgba(input);
  const q = await sharp(input).png({ palette: true, colors, dither: 0.6, compressionLevel: 9 }).toBuffer();
  const back = await rgba(q);
  const deltas: number[] = [];
  for (let i = 0; i < orig.data.length; i += 4) {
    if (orig.data[i + 3] < 8 && back.data[i + 3] < 8) continue;
    deltas.push(Math.hypot(orig.data[i] - back.data[i], orig.data[i + 1] - back.data[i + 1], orig.data[i + 2] - back.data[i + 2], orig.data[i + 3] - back.data[i + 3]));
  }
  deltas.sort((a, b) => a - b);
  const mean = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
  const p99 = deltas[Math.floor(deltas.length * 0.99)] ?? 0;
  const ok = mean <= art.quantize.maxMeanDelta && p99 <= art.quantize.maxP99Delta;
  const before = fs.statSync(input).size;
  if (ok) fs.writeFileSync(out, q);
  console.log(`${path.basename(input)}: ${colors} colours, mean ${mean.toFixed(2)}, worst 1% ${p99.toFixed(1)} -> ${ok ? `KEPT (${(before / 1024).toFixed(0)} KB -> ${(q.length / 1024).toFixed(0)} KB)` : 'rejected, full colour kept'}`);
  return ok;
}

const frameFiles = (dir: string) => fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort().map((f) => path.join(dir, f));

async function sheet(dir: string, out: string) {
  let files = frameFiles(dir);
  const from = Number(opt('from', '0')), to = Number(opt('to', String(files.length - 1)));
  files = files.slice(from, to + 1);
  if (!files.length) throw new Error(`No frames in ${dir}`);
  // --scale: shrink frames to what the screen shows (the character's scale x the room's nearest scale x the
  // frame height). Bigger frames only cost memory: 1.7x too tall = ~3x the texture memory.
  const k = Number(opt('scale', '1'));
  const frames = await Promise.all(files.map(async (f) => {
    if (k === 1) return rgba(f);
    const m = await sharp(f).metadata();
    return rgba(await sharp(f).resize(Math.round(m.width! * k), Math.round(m.height! * k)).png().toBuffer());
  }));
  // No key-colour halo round the character (img defringe): the key given, or the one the edges lean to.
  const fringeKey = parseKey(opt('key')) ?? edgeKey(frames[0].data, frames[0].width, frames[0].height);
  for (const f of frames) defringe(f, fringeKey);
  // One crop box for all frames (so the character doesn't jump), a few px padding.
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const f of frames) { const b = bbox(f, 16); if (b) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w - 1); y1 = Math.max(y1, b.y + b.h - 1); } }
  const pad = 4;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  const fw = Math.min(frames[0].width - x0, x1 - x0 + 1 + pad), fh = Math.min(frames[0].height - y0, y1 - y0 + 1 + pad);
  // Fewest rows that fit 4096 px wide, then frames spread evenly over them (no mostly-empty last row).
  const rows = Math.ceil(frames.length / Math.max(1, Math.floor(4096 / fw)));
  const cols = Math.ceil(frames.length / rows);
  const parts = await Promise.all(frames.map(async (f, i) => ({
    input: await toPng(f).extract({ left: x0, top: y0, width: fw, height: fh }).toBuffer(),
    left: (i % cols) * fw, top: Math.floor(i / cols) * fh,
  })));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({ create: { width: cols * fw, height: rows * fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).png({ compressionLevel: 9 }).toFile(out);
  if (!has('no-quantize')) await quantize(out);
  // Where the feet are. Default: the lowest opaque row of any frame (side walks: the planted foot). --feet
  // median: the middle frame's lowest row, for walks towards/away from the camera, where the stepping boot
  // travels down the picture: anchoring on its lowest point makes every other frame float (looks taller).
  let feetY = y1 - y0;
  if (opt('feet') === 'median') {
    const lows = frames.map((f) => { const b = bbox(f, 16); return b ? b.y + b.h - 1 - y0 : feetY; }).sort((p, q) => p - q);
    feetY = lows[Math.floor(lows.length / 2)];
  }
  const cw = await centreFeet(out, fw, fh, frames.length, feetY); // so switching sheets doesn't slide the character
  const crows = Math.ceil(frames.length / Math.max(1, Math.floor(4096 / cw))), ccols = Math.ceil(frames.length / crows);
  console.log(`Saved ${out}: ${frames.length} frames of ${cw}x${fh}, ${ccols * cw}x${crows * fh} (${((ccols * cw * crows * fh * 4) / 1048576).toFixed(1)} MB in memory)`);
  console.log(`AnimDef: { sheet: '${rel(out).replace(/^public\/assets\//, '')}', frameWidth: ${cw}, frameHeight: ${fh}, frames: ${frames.length}, frameRate: 12, feetY: ${feetY} }`);
}

/** Pad a character sheet's frames so the feet are at the frame's centre. The engine stands a character on
 *  the frame's centre (origin x 0.5, mirrored around it too), but each sheet is cropped to its own motion: a
 *  talk's hand gestures widen one side, so idle and talk had the feet ~6 px apart and Pip slid on every switch.
 *  The feet x = the median over frames of the opaque pixels' centre in the 40 rows above feetY. */
async function centreFeet(file: string, fw: number, fh: number, frames: number, feetY: number) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cols = Math.floor(info.width / fw);
  const at = (f: number) => ({ ox: (f % cols) * fw, oy: Math.floor(f / cols) * fh });
  const xs: number[] = [];
  for (let f = 0; f < frames; f++) {
    const { ox, oy } = at(f); let sx = 0, n = 0;
    for (let y = Math.max(0, feetY - 40); y <= Math.min(fh - 1, feetY); y++) for (let x = 0; x < fw; x++) if (data[((oy + y) * info.width + ox + x) * 4 + 3] > 128) { sx += x; n++; }
    if (n) xs.push(sx / n);
  }
  if (!xs.length) return fw;
  const fx = Math.round(xs.sort((a, b) => a - b)[xs.length >> 1]);
  const half = Math.max(fx, fw - fx), nw = half * 2, left = half - fx; // new width, padding on the left
  if (nw === fw && left === 0) return fw;
  const rows = Math.ceil(frames / Math.max(1, Math.floor(4096 / nw))), ncols = Math.ceil(frames / rows);
  const parts = await Promise.all(Array.from({ length: frames }, async (_, f) => {
    const { ox, oy } = at(f);
    return { input: await sharp(file).extract({ left: ox, top: oy, width: fw, height: fh }).png().toBuffer(), left: (f % ncols) * nw + left, top: Math.floor(f / ncols) * fh };
  }));
  const buf = await sharp({ create: { width: ncols * nw, height: rows * fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).png({ compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(file, buf);
  if (!has('no-quantize')) await quantize(file);
  console.log(`Feet centred: they were at x ${fx} of ${fw}; frames now ${nw} wide (${left} px added on the left, ${nw - fw - left} on the right)`);
  return nw;
}

async function loop(dir: string) {
  const files = frameFiles(dir);
  const min = Number(opt('min', '8')), max = Number(opt('max', '9999')); // loop length range, in frames
  const small = await Promise.all(files.map(async (f) => (await sharp(f).resize(64, 64, { fit: 'fill' }).ensureAlpha().raw().toBuffer())));
  let best = { i: 0, j: files.length - 1, d: Infinity };
  for (let i = 0; i < files.length; i++) for (let j = i + min; j < Math.min(files.length, i + max + 1); j++) {
    let d = 0;
    for (let k = 0; k < small[i].length; k++) d += Math.abs(small[i][k] - small[j][k]);
    if (d < best.d) best = { i, j, d };
  }
  console.log(`Best loop: frames ${best.i}..${best.j - 1} (frame ${best.j} matches ${best.i}; difference ${(best.d / small[0].length).toFixed(2)})`);
  console.log(`npm run img -- sheet ${dir} <out.png> --from ${best.i} --to ${best.j - 1}`);
}

function hasFfmpeg() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; }
}

function ffmpeg(...a: string[]) {
  try { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: 'inherit' }); }
  catch { throw new Error('ffmpeg failed (is it installed? npm run doctor)'); }
}

async function main() {
  const [a, b] = pos;
  switch (cmd) {
    case 'bg': {
      const id = opt('id');
      if (!a || !id) throw new Error('bg <master> --id <room-id> [--width W]');
      const w = Number(opt('width', String(cfg.resolution.width))), h = cfg.resolution.height;
      const out = path.join(ROOT, 'public/assets/backgrounds', `${id}.${art.backgroundFormat}`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      let img = sharp(a).resize(w, h, { fit: 'cover', kernel: cfg.pixelArt ? 'nearest' : 'lanczos3' });
      img = art.backgroundFormat === 'png' ? img.png({ palette: cfg.pixelArt, colors: art.pixel?.paletteColors ?? 256 }) : art.backgroundFormat === 'webp' ? img.webp({ quality: art.backgroundQuality }) : img.jpeg({ quality: art.backgroundQuality, mozjpeg: true });
      await img.toFile(out);
      updateManifest('background', id, (m) => (m.output = [rel(out)]));
      return console.log(`Saved ${rel(out)} (${w}x${h}, ${(fs.statSync(out).size / 1024).toFixed(0)} KB). Room background: 'backgrounds/${id}.${art.backgroundFormat}'`);
    }
    case 'cutout': {
      if (!a || !b) throw new Error('cutout <in> <out>');
      const r = await rgba(a);
      const key = parseKey(opt('key')) ?? await detectKey(a);
      keyOut(r, key, Number(opt('tol', '90')), has('strict'));
      console.log(`Key: ${keyName(key)}`);
      return placeTrimmed(r, b);
    }
    case 'layers': {
      const room = opt('room');
      if (!a || !room) throw new Error('layers <dir> --room <room-id> [--room-width W]');
      const meta = JSON.parse(fs.readFileSync(path.join(a, 'layers.json'), 'utf8')) as { layers: string[] };
      const files = fs.readdirSync(a).filter((f) => /^\d+-.*\.(png|jpe?g|webp)$/.test(f)).sort((x, y) => parseInt(x) - parseInt(y));
      const master = path.join(ROOT, 'art/masters/layers', room, opt('place') ? meta.layers[1] : '');
      fs.mkdirSync(master, { recursive: true });
      for (const f of [...files, 'layers.json']) fs.copyFileSync(path.join(a, f), path.join(master, f));
      const w = Number(opt('room-width', String(cfg.resolution.width))), h = cfg.resolution.height;
      const outputs: string[] = [];
      // --place x,y,width: the split was of a prop picture, not a room painting. The layers together (the
      // whole prop) land at x,y with that width; the room's background is left alone.
      const place = opt('place')?.split(',').map(Number);
      let scale = 0, ox = 0, oy = 0;
      if (place) {
        let u: { x0: number; y0: number; x1: number; y1: number } | null = null;
        for (const f of files.slice(1)) {
          const b = bbox(await rgba(path.join(a, f)));
          if (b) u = u ? { x0: Math.min(u.x0, b.x), y0: Math.min(u.y0, b.y), x1: Math.max(u.x1, b.x + b.w), y1: Math.max(u.y1, b.y + b.h) } : { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
        }
        if (!u) throw new Error('All layers are empty');
        scale = place[2] / (u.x1 - u.x0);
        ox = place[0] - u.x0 * scale; oy = place[1] - u.y0 * scale;
      } else {
        // Layer 0: the clean background.
        const bg = path.join(ROOT, 'public/assets/backgrounds', `${room}.${art.backgroundFormat}`);
        fs.mkdirSync(path.dirname(bg), { recursive: true });
        let img = sharp(path.join(a, files[0])).resize(w, h, { fit: 'cover' });
        img = art.backgroundFormat === 'png' ? img.png() : art.backgroundFormat === 'webp' ? img.webp({ quality: art.backgroundQuality }) : img.jpeg({ quality: art.backgroundQuality, mozjpeg: true });
        await img.toFile(bg);
        outputs.push(rel(bg));
        console.log(`Background: ${rel(bg)}  (room: background: 'backgrounds/${room}.${art.backgroundFormat}')`);
      }
      // The rest: usually ONE layer holding every thing. Each layer is cut into its separate pieces (islands)
      // unless --whole, giving one trimmed prop per piece. A piece reaching the screen's bottom/top edge draws
      // over everyone ('front'); others are depth-sorted by their bottom edge. A layer named foreground/front
      // is all 'front' (for the rare second layer, when things overlap). Each piece is linked to the room
      // hotspot it covers (shown only while that hotspot is live) and named after it.
      const hotspots = roomHotspots(room);
      const props: string[] = [];
      for (const [i, f] of files.slice(1).entries()) {
        const name = meta.layers[i + 1] ?? f.replace(/^\d+-|\.\w+$/g, '');
        const r = await rgba(path.join(a, f));
        if (!place) scale = w / r.width;
        const front = /^(fore|front)/i.test(name);
        const pieces = has('whole') ? [{ raw: r, ...(bbox(r) ?? { x: 0, y: 0, w: 0, h: 0 }), area: 1 }].filter((p) => p.w) : islands(r, { grow: opt('grow') ? Number(opt('grow')) : undefined }).flatMap((p) => (opt('detach') ? detach(p, Number(opt('detach'))) : [p]));
        if (!pieces.length) { console.log(`${name}: empty layer, skipped`); continue; }
        const used = new Set<string>();
        for (const [k, p] of pieces.entries()) {
          const spot = bestHotspot(p, hotspots, scale, 0.3, ox, oy);
          let id = spot && !used.has(spot) ? spot : pieces.length > 1 ? `${name}-${k + 1}` : name;
          used.add(id);
          const out = path.join(ROOT, 'public/assets/props', room, `${id}.png`);
          fs.mkdirSync(path.dirname(out), { recursive: true });
          const cut = await toPng(p.raw).extract({ left: p.x, top: p.y, width: p.w, height: p.h }).toBuffer();
          const W2 = Math.max(1, Math.round(p.w * scale)), H2 = Math.max(1, Math.round(p.h * scale));
          await sharp(cut).resize(W2, H2).png({ compressionLevel: 9 }).toFile(out);
          if (!has('no-quantize')) await quantize(out);
          outputs.push(rel(out));
          const x = Math.round(ox + p.x * scale), y = Math.round(oy + p.y * scale), bottom = y + H2;
          // Reaching the screen's bottom or top edge (a hedge, a hanging branch): over everyone. Otherwise
          // depth by its bottom edge. A --place split keeps its prop's own depth (front).
          const edge = place ? true : bottom >= h - 4 || y <= 4;
          const layer = front || edge ? "'front'" : String(bottom);
          const link = !front && spot ? `, hotspot: '${spot}'` : '';
          props.push(`{ id: '${id}', image: 'props/${room}/${id}.png', x: ${x}, y: ${y}, layer: ${layer}${link} },`);
          console.log(`${name} piece ${k + 1}: ${id} ${W2}x${H2} at ${x},${y}${spot ? ` (over hotspot ${spot})` : ''}`);
        }
      }
      if (props.length) console.log(`\nprops for src/game/rooms/${room}.ts (rename ids to taste; 'front' draws over everyone, a number is the y people walk behind):\n  ${props.join('\n  ')}`);
      updateManifest('layers', place ? `${room}/${meta.layers[1]}` : room, (m) => { m.master = rel(master); m.output = outputs; });
      return;
    }
    case 'trim': {
      if (!a || !b) throw new Error('trim <in> <out>');
      return placeTrimmed(await rgba(a), b);
    }
    case 'item':
      if (!a || !b) throw new Error('item <in> <out>');
      return item(a, b);
    case 'split':
      if (!a || !b || !opt('names')) throw new Error('split <in> <out-dir> --names a,b,c [--size 256]');
      return split(a, b, opt('names')!.split(','), Number(opt('size', '256')));
    case 'quantize':
      if (!a) throw new Error('quantize <in> [--colors N]');
      return void (await quantize(a, b ?? a, Number(opt('colors', String(art.quantize.colors)))));
    case 'frames': {
      if (!a || !b) throw new Error('frames <video> <dir> [--fps 12]');
      fs.mkdirSync(b, { recursive: true });
      if (hasFfmpeg() && !has('browser')) ffmpeg('-i', a, '-vf', `fps=${opt('fps', '12')}`, path.join(b, 'f%04d.png'));
      else {
        console.log('No ffmpeg: decoding in the test browser (may miss the odd frame; install ffmpeg for exact frames)');
        await browserFrames(a, b, Number(opt('fps', '12')));
      }
      return console.log(`${frameFiles(b).length} frames in ${b}`);
    }
    case 'defringe': {
      // Cut-outs (sprite sheets, props) with a halo of the key colour: fixed in place. img sheet does it itself.
      if (!pos.length) throw new Error('defringe <png> [more.png ...] [--band 3]');
      for (const f of pos) {
        const r = await rgba(f);
        const n = defringe(r, parseKey(opt('key')), Number(opt('band', '3')));
        await toPng(r).png({ compressionLevel: 9 }).toFile(f + '.tmp');
        fs.renameSync(f + '.tmp', f);
        if (!has('no-quantize')) await quantize(f);
        console.log(`${f}: ${n} edge pixels defringed`);
      }
      return;
    }
    case 'centre-feet': {
      // An existing sheet: pad its frames so the feet are at the centre (img sheet now does this itself).
      const [fw, fh] = (opt('frame') ?? '').split('x').map(Number);
      if (!a || !fw || !fh || !opt('frames') || !opt('feet')) throw new Error('centre-feet <sheet.png> --frame 163x393 --frames 26 --feet 388');
      const nw = await centreFeet(a, fw, fh, Number(opt('frames')), Number(opt('feet')));
      return console.log(`frameWidth: ${nw}`);
    }
    case 'scene-clip': {
      const snap = opt('snap'), out = opt('out');
      if (!a || !snap || !out) throw new Error('scene-clip <video|frames-dir> --snap <snap dir> --out <public/assets/clips/room/id>');
      let dir = a;
      if (!fs.statSync(a).isDirectory()) { // a video: decode it into the snap folder first
        dir = path.join(snap, 'frames'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
        if (hasFfmpeg()) ffmpeg('-i', a, '-vf', `fps=${opt('fps', '12')}`, path.join(dir, 'f%04d.png'));
        else await browserFrames(a, dir, Number(opt('fps', '12')));
      }
      return sceneClip(frameFiles(dir), snap, out, {
        fps: Number(opt('fps', '12')), // the room entry's frameRate must match the decoded rate
        scale: Number(opt('scale', '1')), threshold: Number(opt('threshold', '40')), grow: Number(opt('grow', '3')),
        feather: Number(opt('feather', '16')), from: Number(opt('from', '0')), to: opt('to') ? Number(opt('to')) : undefined,
        preview: path.join(snap, 'preview.jpg'), mask: has('mask'), edge: Number(opt('edge', '12')),
        webp: (['lossless', 'near'].includes(opt('webp', 'near')!) ? opt('webp', 'near') : Number(opt('webp'))) as 'near', colour: !has('no-colour'),
      });
    }
    case 'pad': {
      // A pose on a flat key colour -> the same canvas size with the figure at --height of it (default 0.75),
      // centred, feet at --feet (default 0.88). Fills with the picture's own background colour, so there's no seam.
      if (!a || !b) throw new Error('pad <pose> <out.png> [--height 0.75] [--feet 0.88]');
      const { data, info } = await sharp(a).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height, key = parseKey(opt('key')) ?? await detectKey(a);
      let x0 = W, y0 = H, x1 = -1, y1 = -1; const bg = [0, 0, 0]; let n = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 3;
        if (Math.hypot(data[i] - key[0], data[i + 1] - key[1], data[i + 2] - key[2]) < 110) { if (x < 8 || x >= W - 8) { bg[0] += data[i]; bg[1] += data[i + 1]; bg[2] += data[i + 2]; n++; } }
        else { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) throw new Error('No figure found');
      const [r, g, bl] = bg.map((v) => Math.round(v / Math.max(1, n)));
      const k = (Number(opt('height', '0.75')) * H) / (y1 - y0 + 1);
      const fw = Math.round((x1 - x0 + 1) * k), fh = Math.round((y1 - y0 + 1) * k);
      if (fw > W) throw new Error(`Figure too wide for the canvas at that height (${fw} > ${W})`);
      const fig = await sharp(a).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).resize(fw, fh).toBuffer();
      const top = Math.max(0, Math.round(Number(opt('feet', '0.88')) * H) - fh);
      await sharp({ create: { width: W, height: H, channels: 3, background: { r, g, b: bl } } })
        .composite([{ input: fig, left: Math.round((W - fw) / 2), top }]).png().toFile(b);
      return console.log(`Saved ${b}: figure was ${(((y1 - y0 + 1) / H) * 100).toFixed(0)}% of the height, now ${((fh / H) * 100).toFixed(0)}%`);
    }
    case 'check-frames': {
      if (!a) throw new Error('check-frames <dir> [--key magenta|green|blue]');
      return console.log(await checkFrames(a, parseKey(opt('key')) ?? await detectKey(frameFiles(a)[0])));
    }
    case 'key-frames': {
      if (!a) throw new Error('key-frames <dir> [--key magenta|green|blue]');
      const key = parseKey(opt('key')) ?? await detectKey(frameFiles(a)[0]);
      console.log(`Key: ${keyName(key)}`);
      for (const f of frameFiles(a)) {
        const r = await rgba(f);
        keyOut(r, key, Number(opt('tol', '90')), has('strict'));
        await toPng(r).toFile(f + '.tmp');
        fs.renameSync(f + '.tmp', f);
      }
      return console.log(`Keyed ${frameFiles(a).length} frames`);
    }
    case 'loop':
      if (!a) throw new Error('loop <dir>');
      return loop(a);
    case 'sheet':
      if (!a || !b) throw new Error('sheet <dir> <out.png>');
      return sheet(a, b);
    case 'pixelate': {
      if (!a || !b) throw new Error('pixelate <in> <out> --width --height [--colors]');
      const w = Number(opt('width')), h = Number(opt('height'));
      const small = await sharp(a).resize(w, h, { fit: 'cover', kernel: 'lanczos3' }).toBuffer();
      await sharp(small).png({ palette: true, colors: Number(opt('colors', '32')), dither: 0 }).toFile(b);
      return console.log(`Saved ${b} (${w}x${h})`);
    }
    case 'info': {
      if (!a) throw new Error('info <file>');
      const m = await sharp(a).metadata();
      return console.log(`${a}: ${m.width}x${m.height} ${m.format} alpha:${m.hasAlpha} ${(fs.statSync(a).size / 1024).toFixed(0)} KB exif:${Boolean(m.exif)}`);
    }
    default:
      console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  }
}
main().catch((e) => { console.error(`ERROR ${(e as Error).message}`); process.exit(1); });
