// MUSIC LOOPS: find where a generated track loops best and cut it there (npm run audio -- music).
// Cutting at the fade-out leaves a seam that jumps. Matching the sound alone wasn't enough either (user,
// 2026-12-11: "still jarring"): the first loops were 51.18 and 62.93 beats long, so the beat stumbled and
// the bar shifted at the seam. So the loop is built on the beat:
//   1. tempo and beat positions from the onset envelope (autocorrelation, then the grid's best phase);
//   2. candidates start on a beat and last a whole number of bars (4 beats), --min seconds or more; whole
//      4-bar phrases are preferred (music repeats in phrases);
//   3. each is scored by how alike the music is around the two points (1 bar before, 2 bars after), in
//      pitch content (12-note chroma) and tone (24 bands): then jumping from the end back to the start
//      lands on the same beat of the same bar with the same chord;
//   4. the end is refined by a few ms so the waveforms line up, and the first --xfade beats are blended
//      from where playback arrives (a[j..]) into the loop's start (a[i..]), equal-power.
// Loudness is set with one fixed gain (a dynamic normaliser would change the level across the seam).
import { spawnSync } from 'node:child_process';

const RATE = 44100, HOP = 1024, N = 4096, BANDS = 24;

export function decode(file: string): Float32Array {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg could not decode ${file}`);
  const b = r.stdout as Buffer;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

/** In-place radix-2 FFT (re, im), n a power of two. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

/** Per frame (HOP apart, N wide): 24 log band energies, 12-note chroma (normalised), and onset strength. */
function features(mono: Float32Array) {
  const n = Math.floor((mono.length - N) / HOP);
  const bands = new Float32Array(n * BANDS), chroma = new Float32Array(n * 12), onset = new Float32Array(n);
  const binHz = RATE / N;
  const edges = Array.from({ length: BANDS + 1 }, (_, b) => Math.round((60 * Math.pow(12000 / 60, b / BANDS)) / binHz));
  const pitch = Array.from({ length: N / 2 }, (_, k) => { const hz = k * binHz; return hz < 55 || hz > 4000 ? -1 : ((Math.round(12 * Math.log2(hz / 440)) % 12) + 12) % 12; });
  const win = Float64Array.from({ length: N }, (_, k) => 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / N));
  const re = new Float64Array(N), im = new Float64Array(N);
  let prevE = 0;
  for (let f = 0; f < n; f++) {
    for (let k = 0; k < N; k++) { re[k] = mono[f * HOP + k] * win[k]; im[k] = 0; }
    fft(re, im);
    let total = 1e-9;
    for (let k = 1; k < N / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k]; total += p;
      if (pitch[k] >= 0) chroma[f * 12 + pitch[k]] += p;
    }
    for (let b = 0; b < BANDS; b++) {
      let e = 1e-9;
      for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) e += re[k] * re[k] + im[k] * im[k];
      bands[f * BANDS + b] = Math.log10(e);
    }
    let cs = 1e-9; for (let c = 0; c < 12; c++) cs += chroma[f * 12 + c];
    for (let c = 0; c < 12; c++) chroma[f * 12 + c] /= cs;
    const le = Math.log(total);
    onset[f] = Math.max(0, le - prevE); prevE = le;
  }
  return { bands, chroma, onset, n };
}

/** Tempo (frames per beat) and the frame of the first beat, from the onset envelope. */
function beatGrid(onset: Float32Array) {
  const fps = RATE / HOP, n = onset.length;
  const ac = (lag: number) => { let r = 0; const l0 = Math.floor(lag), t = lag - l0; for (let f = 0; f + l0 + 1 < n; f++) r += onset[f] * (onset[f + l0] * (1 - t) + onset[f + l0 + 1] * t); return r; };
  let best = { bpm: 90, r: -1 };
  for (let bpm = 60; bpm <= 180; bpm += 0.1) { const r = ac((60 / bpm) * fps); if (r > best.r) best = { bpm, r }; }
  // Refine with long lags (1-16 beats at once): one beat's lag alone was 1.5% out (89.1 for a 90.0 track),
  // which over a 30 s loop is most of a beat. 16 beats apart, the error shrinks 16 times.
  const multi = (bpm: number) => { const P = (60 / bpm) * fps; let s = 0; for (const k of [1, 2, 4, 8, 16]) s += ac(k * P); return s; };
  let fine = { bpm: best.bpm, s: -1 };
  for (let bpm = best.bpm - 2; bpm <= best.bpm + 2; bpm += 0.01) { const s = multi(bpm); if (s > fine.s) fine = { bpm, s }; }
  best = { bpm: fine.bpm, r: fine.s };
  const period = (60 / best.bpm) * fps;
  let phase = { p: 0, s: -1 };
  for (let p = 0; p < period; p += 0.25) {
    let s = 0;
    for (let b = p; b + 1 < n; b += period) { const i = Math.floor(b), t = b - i; s += onset[i] * (1 - t) + onset[i + 1] * t; }
    if (s > phase.s) phase = { p, s };
  }
  return { bpm: best.bpm, period, phase: phase.p };
}

export function findLoop(st: Float32Array, o: { min: number; xfade: number; bars?: number }) {
  const len = st.length / 2, mono = new Float32Array(len);
  for (let s = 0; s < len; s++) mono[s] = (st[2 * s] + st[2 * s + 1]) / 2;
  const F = features(mono);
  const g = beatGrid(F.onset);
  const beats: number[] = []; for (let b = g.phase; b < F.n; b += g.period) beats.push(b); // in frames
  const bar = 4, before = bar, after = 2 * bar; // compare 1 bar before and 2 bars after each point
  const fpb = g.period, minBeats = Math.ceil((o.min * RATE) / HOP / fpb);
  const at = (frame: number) => Math.max(0, Math.min(F.n - 1, Math.round(frame)));
  const dist = (fa: number, fb: number) => {
    let c = 0, b = 0;
    for (let k = 0; k < 12; k++) { const d = F.chroma[fa * 12 + k] - F.chroma[fb * 12 + k]; c += d * d; }
    for (let k = 0; k < BANDS; k++) { const d = F.bands[fa * BANDS + k] - F.bands[fb * BANDS + k]; b += d * d; }
    return c * 20 + b / BANDS; // chroma (harmony) weighted to matter as much as tone
  };
  let best = { i: 0, j: 0, cost: Infinity, bars: 0 };
  for (let ai = before; ai < beats.length; ai++) {
    for (let bars = o.bars ?? Math.ceil(minBeats / bar); ; bars++) {
      const aj = ai + bars * bar;
      if (aj + after >= beats.length || (o.bars && bars > o.bars)) break;
      let c = 0, m = 0;
      for (let t = -before * fpb; t < after * fpb; t += 1) { c += dist(at(beats[ai] + t), at(beats[aj] + t)); m++; }
      c /= m;
      const score = c * (bars % 4 === 0 ? 0.85 : 1) * (1 - 0.002 * (bars * bar * fpb * HOP / RATE - o.min)); // phrases; a little for length
      if (score < best.cost) best = { i: ai, j: aj, cost: score, bars };
    }
  }
  if (!Number.isFinite(best.cost)) throw new Error(`No loop of ${o.min} s or more fits (the take is too short for whole bars): lower --min`);
  // To the sample: shift the end by up to 30 ms so the waveforms line up.
  const si = Math.round(beats[best.i] * HOP), M = Math.round(0.3 * RATE), D = Math.round(0.03 * RATE);
  let bestD = 0, bestC = -Infinity;
  for (let d = -D; d <= D; d += 2) {
    const sj0 = Math.round(beats[best.j] * HOP) + d;
    let c = 0, ea = 0, eb = 0;
    for (let k = 0; k < M; k += 3) { const a = mono[si + k], b = mono[sj0 + k]; c += a * b; ea += a * a; eb += b * b; }
    const r = c / Math.sqrt(ea * eb + 1e-12);
    if (r > bestC) { bestC = r; bestD = d; }
  }
  const sj = Math.round(beats[best.j] * HOP) + bestD;
  const X = Math.min(Math.round(o.xfade * fpb * HOP), sj - si, len - sj);
  const out = new Float32Array((sj - si) * 2);
  out.set(st.subarray(si * 2, sj * 2));
  for (let t = 0; t < X; t++) {
    const g2 = t / X, fin = Math.sin((g2 * Math.PI) / 2), fout = Math.cos((g2 * Math.PI) / 2); // equal power
    for (let c = 0; c < 2; c++) out[t * 2 + c] = st[(si + t) * 2 + c] * fin + st[(sj + t) * 2 + c] * fout;
  }
  const beatsLong = (sj - si) / (fpb * HOP);
  return { out, start: si / RATE, end: sj / RATE, seconds: (sj - si) / RATE, match: best.cost, correlation: bestC, bpm: g.bpm, bars: best.bars, beats: beatsLong };
}

/** Encode stereo float samples with one fixed gain to `target` LUFS. */
export function encodeLoop(samples: Float32Array, out: string, target: number, kbps = 160) {
  const pcm = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const raw = ['-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', 'pipe:0'];
  const m = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...raw, '-af', 'ebur128', '-f', 'null', '-'], { input: pcm, maxBuffer: 1 << 30, encoding: 'buffer' });
  // ebur128 prints a running log, then a summary: its last "I: x LUFS" is the integrated loudness.
  const I = Number([...String(m.stderr).matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()?.[1]);
  const gain = Number.isFinite(I) ? target - I : 0;
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...raw, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=false`, '-b:a', `${kbps}k`, out], { input: pcm, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg could not encode ${out}: ${String(r.stderr).slice(-300)}`);
  return { lufs: I, gain };
}
