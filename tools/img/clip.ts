// Video clips without ffmpeg, and a quick quality check for animation clips.
//  - browserFrames: decode a clip in the Playwright test browser (it plays H.264) and save frames at a given
//    fps. Seeking in headless Chromium returns the first frame every time, so the clip is played slowly and
//    each decoded frame captured with requestVideoFrameCallback. A fallback: ffmpeg is exact.
//  - checkFrames: numbers for judging an image-to-video clip on a flat key colour: does the background stay
//    flat, does the figure keep its size, place and feet line, does the end match the start, do the legs move.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export async function browserFrames(video: string, dir: string, fps: number): Promise<number> {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage();
    const file = path.resolve(video);
    await page.route('http://clip.local/**', (r) => (new URL(r.request().url()).pathname === '/clip'
      ? r.fulfill({ path: file, contentType: 'video/mp4' })
      : r.fulfill({ contentType: 'text/html', body: '<video id=v muted playsinline></video><canvas id=c></canvas>' })));
    await page.goto('http://clip.local/');
    const shots = (await page.evaluate(`(async () => {
      const v = document.getElementById('v'), c = document.getElementById('c');
      v.src = '/clip';
      await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('cannot decode ' + ${JSON.stringify(video)})); });
      c.width = v.videoWidth; c.height = v.videoHeight;
      const g = c.getContext('2d'), out = [];
      v.playbackRate = 0.2;
      await new Promise((done) => {
        const grab = (_now, meta) => { g.drawImage(v, 0, 0); out.push([meta.mediaTime, c.toDataURL('image/png')]); if (!v.ended) v.requestVideoFrameCallback(grab); };
        v.requestVideoFrameCallback(grab);
        v.onended = () => setTimeout(done, 300);
        v.play();
      });
      return { shots: out, duration: v.duration };
    })()`)) as { shots: [number, string][]; duration: number };
    // Resample to the wanted fps: for each time k/fps, the nearest decoded frame.
    fs.mkdirSync(dir, { recursive: true });
    const n = Math.max(1, Math.floor(shots.duration * fps));
    for (let k = 0; k < n; k++) {
      const t = k / fps;
      const best = shots.shots.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a));
      fs.writeFileSync(path.join(dir, `f${String(k + 1).padStart(4, '0')}.png`), Buffer.from(best[1].split(',')[1], 'base64'));
    }
    return n;
  } finally {
    await browser.close();
  }
}

/** One line of numbers for a folder of frames on a flat key colour (default magenta). */
export async function checkFrames(dir: string, key = [255, 0, 255]): Promise<string> {
  const files = fs.readdirSync(dir).filter((f) => /\.(png|jpe?g)$/.test(f)).sort();
  if (files.length < 2) throw new Error(`Need at least 2 frames in ${dir}`);
  const isKey = (r: number, g: number, b: number) => Math.hypot(r - key[0], g - key[1], b - key[2]) < 110;
  const rows: { h: number; cx: number; feet: number; bg: number; col: number[] }[] = [];
  let first: Buffer | null = null, last: Buffer | null = null, prevLegs: Buffer | null = null, legs = 0;
  for (const f of files) {
    const file = path.join(dir, f);
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height;
    let x0 = W, y0 = H, x1 = -1, y1 = -1, border = 0, keyed = 0;
    const sum = [0, 0, 0];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3, k = isKey(data[i], data[i + 1], data[i + 2]);
      const edge = x < W * 0.04 || x >= W * 0.96 || y < H * 0.03;
      if (edge) { border++; if (k) { keyed++; sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; } }
      else if (!k) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) throw new Error(`${f}: no figure found`);
    const small = await sharp(file).removeAlpha().resize(64, 64, { fit: 'fill' }).raw().toBuffer();
    first ??= small; last = small;
    const fh = y1 - y0, lt = Math.round(y0 + fh * 0.65);
    const lower = await sharp(file).removeAlpha().extract({ left: x0, top: lt, width: x1 - x0 + 1, height: Math.max(1, y1 - lt) }).resize(32, 16, { fit: 'fill' }).greyscale().raw().toBuffer();
    if (prevLegs) { let d = 0; for (let i = 0; i < lower.length; i++) d += Math.abs(lower[i] - prevLegs[i]); legs += d / lower.length; }
    prevLegs = lower;
    rows.push({ h: fh / H, cx: (x0 + x1) / 2 / W, feet: y1 / H, bg: keyed / border, col: sum.map((s) => s / Math.max(1, keyed)) });
  }
  const span = (v: number[]) => Math.max(...v) - Math.min(...v);
  let loop = 0; for (let i = 0; i < first!.length; i++) loop += Math.abs(first![i] - last![i]); loop /= first!.length;
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  return [
    `${files.length} frames, figure ${pct(rows[0].h)} of the height`,
    `size varies ${pct(span(rows.map((r) => r.h)))}`,
    `sideways drift ${pct(span(rows.map((r) => r.cx)))}`,
    `feet line moves ${pct(span(rows.map((r) => r.feet)))}`,
    `background at worst ${pct(Math.min(...rows.map((r) => r.bg)))} key colour, colour drift ${[0, 1, 2].map((k) => Math.round(span(rows.map((r) => r.col[k])))).join('/')}`,
    `end vs start ${loop.toFixed(1)} (lower loops better)`,
    `leg motion ${(legs / (files.length - 1)).toFixed(1)} (under ~6: barely moves)`,
  ].join(' | ');
}
