// SCENE CLIPS: a video made from a snap (a square or 16:9 box) of the room -> a sprite sheet that plays over the painting
// (pnc-scene-clip skill). The video never matches the painting exactly (a pixel or two of drift, a slightly
// different colour), so only what moves is kept:
//   1. every frame is put back where it came from in the snap (models crop to their own aspect: MiniMax made
//      a 1366x768 snap 1344x768 by cutting 11 px off each side) and shifted to line up (each frame: they wobble);
//   2. its colours are nudged to the snap's (per-channel offset, measured where nothing moved);
//   3. the mask = what ever moved (any frame vs the snap) + the people standing in the snap (they are hidden
//      in the game while the clip plays, so the clip must draw them), grown and feathered, faded at the edges;
//   4. the clip = one fixed rectangle around everything that moves, opaque (only its outer --edge px fade into
//      the painting): per-pixel masks left speckles and halos where the video and painting disagreed (user,
//      2026-12-11). --mask keeps the old soft per-frame mask instead (smaller, for wide sweeps). Frames are packed
//      into WebP atlas pages (full resolution, near-lossless, by default).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

type Snap = { room: string; x: number; y: number; size: number; width?: number; height?: number };
type Opts = { fps?: number; scale: number; threshold: number; grow: number; feather: number; from: number; to?: number; preview?: string;
  mask?: boolean; edge: number; webp: 'lossless' | 'near' | number; colour?: boolean };
type RGB = { data: Buffer; w: number; h: number };

async function rgb(input: string | Buffer, W: number, H: number): Promise<RGB> {
  const { data, info } = await sharp(input).removeAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** A video frame back in the snap's coordinates. The model filled its own frame from the snap and cropped the
 *  rest (centred), so: scale it by the height (or width) that matched, centre it, and fill the cut edges from the snap. */
async function videoFrame(file: string, startFile: string, W: number, H: number): Promise<RGB> {
  const m = await sharp(file).metadata();
  const k = Math.max(m.width! / W, m.height! / H); // video px per snap px
  const vw = Math.round(m.width! / k), vh = Math.round(m.height! / k);
  if (vw === W && vh === H) return rgb(file, W, H);
  const input = await sharp(file).removeAlpha().resize(vw, vh, { fit: 'fill' }).png().toBuffer();
  const { data, info } = await sharp(startFile).removeAlpha().resize(W, H, { fit: 'fill' })
    .composite([{ input, left: Math.round((W - vw) / 2), top: Math.round((H - vh) / 2) }]).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** The shift (dx, dy) that best lines frame up with the snap, searched within +-r px on a sparse grid. Each
 *  pixel's difference is capped, so what moved (a rake across the sky) can't pull the answer. */
function bestShift(f: RGB, snap: RGB, r = 10) {
  let best = { dx: 0, dy: 0, d: Infinity };
  const W = snap.w, H = snap.h, step = 6;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    let d = 0, n = 0;
    for (let y = r; y < H - r; y += step) for (let x = r; x < W - r; x += step) {
      const i = (y * W + x) * 3, j = ((y + dy) * W + x + dx) * 3;
      d += Math.min(90, Math.abs(snap.data[i] - f.data[j]) + Math.abs(snap.data[i + 1] - f.data[j + 1]) + Math.abs(snap.data[i + 2] - f.data[j + 2])); n++;
    }
    if (d / n < best.d) best = { dx, dy, d: d / n };
  }
  return best;
}

/** Move a frame by (dx, dy) so it lines up with the snap (edges are repeated). */
function shift(f: RGB, dx: number, dy: number): RGB {
  if (!dx && !dy) return f;
  const W = f.w, H = f.h, out = Buffer.alloc(f.data.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(W - 1, Math.max(0, x + dx)), sy = Math.min(H - 1, Math.max(0, y + dy));
    f.data.copy(out, (y * W + x) * 3, (sy * W + sx) * 3, (sy * W + sx) * 3 + 3);
  }
  return { data: out, w: W, h: H };
}


/** A frame's exposure drift: per channel, the median over 32 px cells of (snap - frame). The median ignores
 *  the cells where something moved. One number per channel, the same for the whole frame. */
function colourShift(snap: RGB, f: RGB) {
  const W = snap.w, H = snap.h, C = 32, GX = Math.ceil(W / C), GY = Math.ceil(H / C), N = GX * GY;
  const d = new Float32Array(N * 3), cnt = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = Math.floor(y / C) * GX + Math.floor(x / C), i = (y * W + x) * 3;
    for (let k = 0; k < 3; k++) d[c * 3 + k] += snap.data[i + k] - f.data[i + k];
    cnt[c]++;
  }
  return [0, 1, 2].map((k) => { const v = Array.from({ length: N }, (_, c) => d[c * 3 + k] / cnt[c]).sort((p, q) => p - q); return Math.round(v[v.length >> 1]); });
}

/** WebP settings. near (default): near-lossless 60, invisible (mean error 0.7, 99% within 2 levels; ~70%
 *  of lossless's size). A number: lossy at that quality: smaller, but lossy WebP keeps colour at half
 *  resolution and smooths painted texture (q90: soft and colour-bled next to the video, 2026-12-11). */
const webpOptions = (w: Opts['webp']) => w === 'lossless' ? { lossless: true, effort: 6 }
  : w === 'near' ? { nearLossless: true, quality: 60, effort: 6 } : { quality: w, alphaQuality: 100, smartSubsample: true, effort: 6 };

export async function sceneClip(frameFiles: string[], snapDir: string, out: string, o: Opts) {
  const snap = JSON.parse(fs.readFileSync(path.join(snapDir, 'snap.json'), 'utf8')) as Snap;
  const W = snap.width ?? snap.size, H = snap.height ?? snap.size;
  const start = await rgb(path.join(snapDir, 'start.png'), W, H);
  const empty = fs.existsSync(path.join(snapDir, 'empty.png')) ? await rgb(path.join(snapDir, 'empty.png'), W, H) : null;
  const files = frameFiles.slice(o.from, o.to === undefined ? undefined : o.to + 1);
  if (!files.length) throw new Error('No frames');

  // 1. Back into the snap's coordinates, then each frame lined up on its own.
  let frames = await Promise.all(files.map((f) => videoFrame(f, path.join(snapDir, 'start.png'), W, H)));
  const shifts = frames.map((f) => bestShift(f, start));
  frames = frames.map((f, i) => shift(f, shifts[i].dx, shifts[i].dy));
  const sh = { dx: shifts[0].dx, dy: shifts[0].dy, d: shifts[0].d, most: Math.max(...shifts.map((q) => Math.hypot(q.dx, q.dy))) };

  // 2. Colour, per frame: video models drift the exposure (MiniMax darkened the whole box by ~5 levels
  //    per channel over the clip). Each frame gets ONE shift per channel (colourShift), so the clip blends
  //    into the painting at its edges. A shift that varied across the frame (smoothed 32 px cells, tried
  //    2026-12-11) tinted the area round the moving parts: "bleeding colours". --no-colour: none at all.
  let drift = 0;
  if (o.colour !== false) for (const f of frames) {
    const sh = colourShift(start, f);
    for (let i = 0; i < f.data.length; i++) f.data[i] = Math.max(0, Math.min(255, f.data[i] + sh[i % 3]));
    drift = Math.max(drift, ...sh.map(Math.abs));
  }

  // 3. The mask, decided per 8 px cell on the cell's average colour (pixel-level video shimmer and a pixel
  //    of drift average out; a rake or an arm passing through changes the average a lot). A cell is in if any
  //    frame's average differs from the snap's by over --threshold (summed over r, g, b), or a person stands there.
  const C = 8, GX = Math.ceil(W / C), GY = Math.ceil(H / C), N = GX * GY;
  const avg = (d: Buffer) => {
    const a = new Float32Array(N * 3), cnt = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = Math.floor(y / C) * GX + Math.floor(x / C), i = (y * W + x) * 3;
      a[c * 3] += d[i]; a[c * 3 + 1] += d[i + 1]; a[c * 3 + 2] += d[i + 2]; cnt[c]++;
    }
    for (let c = 0; c < N; c++) for (let k = 0; k < 3; k++) a[c * 3 + k] /= Math.max(1, cnt[c]);
    return a;
  };
  const cd = (a: Float32Array, b: Float32Array, c: number) => Math.abs(a[c * 3] - b[c * 3]) + Math.abs(a[c * 3 + 1] - b[c * 3 + 1]) + Math.abs(a[c * 3 + 2] - b[c * 3 + 2]);
  const s0 = avg(start.data), e0 = empty ? avg(empty.data) : null;
  const score = new Float32Array(N);
  for (const f of frames) { const fa = avg(f.data); for (let c = 0; c < N; c++) score[c] = Math.max(score[c], cd(s0, fa, c)); }
  let cells = new Uint8Array(N);
  for (let c = 0; c < N; c++) cells[c] = score[c] > o.threshold || (e0 && cd(s0, e0, c) > 30) ? 1 : 0;
  // Drop lone cells (video shimmer), then grow by n cells so the edges of the motion are inside.
  const at = (m: Uint8Array, x: number, y: number) => (x >= 0 && y >= 0 && x < GX && y < GY ? m[y * GX + x] : 0);
  const tidy = (m: Uint8Array, n: number) => {
    let out = new Uint8Array(N);
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      if (!m[y * GX + x]) continue;
      let nb = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) nb += at(m, x + u, y + v);
      out[y * GX + x] = nb >= 3 ? 1 : 0;
    }
    for (let g = 0; g < n; g++) {
      const next = new Uint8Array(out);
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) if (!out[y * GX + x] && (at(out, x - 1, y) || at(out, x + 1, y) || at(out, x, y - 1) || at(out, x, y + 1))) next[y * GX + x] = 1;
      out = next;
    }
    return out;
  };
  // Cells -> a full-size alpha: feathered (blur) and faded out towards the box's edges.
  const F = Math.max(1, o.feather);
  const toAlpha = async (m: Uint8Array) => {
    const big = Buffer.alloc(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) big[y * W + x] = m[Math.floor(y / C) * GX + Math.floor(x / C)] ? 255 : 0;
    const a = o.feather > 0 ? await sharp(big, { raw: { width: W, height: H, channels: 1 } }).blur(o.feather / 2).extractChannel(0).raw().toBuffer() : big; // extractChannel: one channel back (sharp would give three)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (e < F) a[y * W + x] = Math.round((a[y * W + x] * e) / F);
    }
    return a;
  };
  const person = new Uint8Array(N);
  if (e0) for (let c = 0; c < N; c++) person[c] = cd(s0, e0, c) > 30 ? 1 : 0;
  cells = tidy(cells, o.grow);
  const alpha = await toAlpha(cells);
  let edge = 0; // how much of the motion reaches the box's edge (it gets faded: cut off)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x === 0 || y === 0 || x === W - 1 || y === H - 1) && cells[Math.floor(y / C) * GX + Math.floor(x / C)]) edge++;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > 4) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error('Nothing moved (try a lower --threshold)');
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;

  // 4. Default: every frame is the whole rectangle (x0..x1, y0..y1), opaque, fading only in its outer --edge px.
  //    --mask: each frame keeps only what moves in IT (plus the people), inside the overall mask, trimmed.
  //    Frames are packed into atlas pages (4096 max) that Phaser places back at their offsets (multiatlas).
  const k = o.scale;
  const sw = Math.round(cw * k), shh = Math.round(ch * k);
  type Piece = { png: Buffer; x: number; y: number; w: number; h: number };
  const pieces: Piece[] = [];
  const rectAlpha = (x: number, y: number) => { // 255 inside, fading over the rectangle's outer --edge px
    if (o.edge <= 0) return 255;
    const e = Math.min(x - x0, y - y0, x1 - x, y1 - y) + 1;
    return e >= o.edge ? 255 : Math.round((255 * e) / o.edge);
  };
  for (const f of frames) {
    if (!o.mask) {
      const rgba = Buffer.alloc(cw * ch * 4);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const i = (y + y0) * W + x + x0, j = (y * cw + x) * 4;
        rgba[j] = f.data[i * 3]; rgba[j + 1] = f.data[i * 3 + 1]; rgba[j + 2] = f.data[i * 3 + 2]; rgba[j + 3] = rectAlpha(x + x0, y + y0);
      }
      const png = await sharp(rgba, { raw: { width: cw, height: ch, channels: 4 } }).resize(sw, shh).png().toBuffer();
      pieces.push({ png, x: 0, y: 0, w: sw, h: shh });
      continue;
    }
    const fa = avg(f.data);
    const m = new Uint8Array(N);
    for (let c = 0; c < N; c++) m[c] = person[c] || cd(s0, fa, c) > o.threshold ? 1 : 0;
    const fAlpha = await toAlpha(tidy(m, o.grow + 1));
    let fx0 = W, fy0 = H, fx1 = -1, fy1 = -1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      fAlpha[i] = Math.round((fAlpha[i] * alpha[i]) / 255);
      if (fAlpha[i] > 4) { fx0 = Math.min(fx0, x); fy0 = Math.min(fy0, y); fx1 = Math.max(fx1, x); fy1 = Math.max(fy1, y); }
    }
    if (fx1 < 0) { fx0 = x0; fy0 = y0; fx1 = x0; fy1 = y0; } // nothing this frame: a 1 px blank
    const tw = fx1 - fx0 + 1, th = fy1 - fy0 + 1;
    const rgba = Buffer.alloc(tw * th * 4);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const i = (y + fy0) * W + x + fx0, j = (y * tw + x) * 4;
      rgba[j] = f.data[i * 3]; rgba[j + 1] = f.data[i * 3 + 1]; rgba[j + 2] = f.data[i * 3 + 2]; rgba[j + 3] = fAlpha[i];
    }
    const pw = Math.max(1, Math.round(tw * k)), ph = Math.max(1, Math.round(th * k));
    const png = await sharp(rgba, { raw: { width: tw, height: th, channels: 4 } }).resize(pw, ph).png().toBuffer();
    pieces.push({ png, x: Math.round((fx0 - x0) * k), y: Math.round((fy0 - y0) * k), w: pw, h: ph });
  }
  // Shelf packing, tallest first, onto 4096 pages (2 px apart).
  const MAX = 4096, PAD = 2;
  type Placed = { i: number; page: number; px: number; py: number };
  const placed: Placed[] = [];
  const pages: { w: number; h: number }[] = [];
  let page = -1, cx = 0, cy = 0, rowH = 0;
  for (const i of pieces.map((_, n) => n).sort((a, b) => pieces[b].h - pieces[a].h)) {
    const p = pieces[i];
    if (page < 0 || cx + p.w > MAX) { cx = 0; cy += rowH + (rowH ? PAD : 0); rowH = 0; }
    if (page < 0 || cy + p.h > MAX) { page++; pages.push({ w: 0, h: 0 }); cx = 0; cy = 0; rowH = 0; }
    placed.push({ i, page, px: cx, py: cy });
    pages[page].w = Math.max(pages[page].w, cx + p.w); pages[page].h = Math.max(pages[page].h, cy + p.h);
    cx += p.w + PAD; rowH = Math.max(rowH, p.h);
  }
  const base = out.replace(/\.(png|json)$/, '');
  fs.mkdirSync(path.dirname(base), { recursive: true });
  for (const f of fs.readdirSync(path.dirname(base))) if (f.startsWith(path.basename(base) + '-') && /\.(png|webp)$/.test(f) || f === path.basename(base) + '.png') fs.rmSync(path.join(path.dirname(base), f));
  const textures = [];
  for (let pg = 0; pg < pages.length; pg++) {
    const image = `${path.basename(base)}-${pg}.webp`;
    const mine = placed.filter((q) => q.page === pg);
    await sharp({ create: { width: pages[pg].w, height: pages[pg].h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(mine.map((q) => ({ input: pieces[q.i].png, left: q.px, top: q.py }))).webp(webpOptions(o.webp)).toFile(path.join(path.dirname(base), image));
    textures.push({
      image, format: 'RGBA8888', size: { w: pages[pg].w, h: pages[pg].h }, scale: 1,
      frames: mine.sort((a, b) => a.i - b.i).map((q) => {
        const p = pieces[q.i];
        return { filename: `f${String(q.i).padStart(3, '0')}`, rotated: false, trimmed: true, frame: { x: q.px, y: q.py, w: p.w, h: p.h },
          spriteSourceSize: { x: p.x, y: p.y, w: p.w, h: p.h }, sourceSize: { w: sw, h: shh } };
      }),
    });
  }
  fs.writeFileSync(`${base}.json`, JSON.stringify({ textures }));

  if (o.preview) { // the mask, for a quick look: white = drawn from the clip at some point
    await sharp(alpha, { raw: { width: W, height: H, channels: 1 } }).resize(256, Math.round((256 * H) / W)).png().toFile(o.preview.replace(/\.jpg$/, '-mask.png'));
    // Six frames drawn over the painting (without the player), as the game will show them.
    const picks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => Math.round(t * (pieces.length - 1)));
    const under = empty ? path.join(snapDir, 'empty.png') : path.join(snapDir, 'start.png');
    const tw = 256, th = Math.round((256 * H) / W);
    const tiles = await Promise.all(picks.map(async (n) => {
      const p = pieces[n];
      const up = await sharp(p.png).resize(Math.max(1, Math.round(p.w / k)), Math.max(1, Math.round(p.h / k))).toBuffer();
      const b = await sharp(under).resize(W, H).composite([{ input: up, left: x0 + Math.round(p.x / k), top: y0 + Math.round(p.y / k) }]).png().toBuffer();
      return sharp(b).resize(tw, th).png().toBuffer();
    }));
    await sharp({ create: { width: tw * 3, height: th * 2, channels: 3, background: '#000' } })
      .composite(tiles.map((input, i) => ({ input, left: (i % 3) * tw, top: Math.floor(i / 3) * th }))).jpeg({ quality: 80 }).toFile(o.preview);
  }

  const mb = pages.reduce((t, p) => t + p.w * p.h * 4, 0) / 1048576;
  console.log(`Lined up: first frame by ${sh.dx},${sh.dy} px (difference ${sh.d.toFixed(1)}), the most any frame moved ${sh.most.toFixed(1)} px; colour drift corrected (up to ${drift.toFixed(0)} levels)`);
  const disk = pages.reduce((t, _, pg) => t + fs.statSync(`${base}-${pg}.webp`).size, 0) / 1048576;
  console.log(`Saved ${base}.json + ${pages.length} WebP page(s), ${disk.toFixed(1)} MB download: ${pieces.length} frames, ${o.mask ? 'masked and trimmed' : `the ${cw}x${ch} rectangle`} of the ${W}x${H} snap${k === 1 ? ', full resolution' : `, at ${k}`}; ${mb.toFixed(1)} MB in memory`);
  if (edge > 8) console.log(`WARNING: the motion runs off the snap's edge (${edge} px of it): cut off there. Snap wider (--aspect 16:9) or centred on the action`);
  if (o.preview) console.log(`Preview: ${o.preview}`);
  const atlas = `${base}.json`.replace(/\\/g, '/').replace(/^.*public\/assets\//, '');
  const scale = k === 1 ? '' : `, scale: ${+(1 / k).toFixed(3)}`;
  console.log(`Room clips entry: { atlas: '${atlas}', frames: ${pieces.length}, frameRate: ${o.fps ?? 12}, x: ${snap.x + x0}, y: ${snap.y + y0}${scale} }`);
}
