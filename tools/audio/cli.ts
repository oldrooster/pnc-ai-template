// AUDIO POST-PROCESSING with ffmpeg: trim silence, even out loudness (targets in game.config.json
// `audio`), convert, and find a music track's fade so it loops cleanly.
//
//   npm run audio -- sfx <in> <name>          -> public/assets/sfx/<name>.mp3 (name may have folders: door/creak)
//   npm run audio -- music <in> <name> [--min 60] [--bars N] [--xfade 0.5] -> public/assets/music/<name>.mp3: the best loop of whole bars
//        (--bars: exactly N bars)
//        inside the track (tools/audio/loop.ts), cut to the sample, blended at the seam; --fade: cut at the fade-out
//   npm run audio -- voice <in> <out> [--speed 1.1]
//   npm run audio -- info <file>              length and loudness
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadConfig, ROOT } from '../lib/config';
import { parseArgs } from '../lib/args';
import { rel, updateManifest } from '../lib/art';
import { decode, findLoop, encodeLoop } from './loop';

const [cmd, ...rest] = process.argv.slice(2);
const { pos, opt, has } = parseArgs(rest);
const cfg = loadConfig();

/** Run ffmpeg; returns its stderr (where it prints analysis). */
function ff(args: string[]): string {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8' });
  if (r.error) throw new Error('ffmpeg is not installed: sudo apt install ffmpeg (npm run doctor)');
  if (r.status !== 0 && !args.includes('null')) throw new Error(`ffmpeg failed: ${r.stderr.split('\n').slice(-3).join(' ')}`);
  return r.stderr;
}
const measure = (args: string[]) => ff([...args, '-af', 'volumedetect', '-f', 'null', '-']);

function info(file: string) {
  const out = measure(['-i', file]);
  const dur = out.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return {
    seconds: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : NaN,
    mean: Number(out.match(/mean_volume: ([-\d.]+) dB/)?.[1]),
    max: Number(out.match(/max_volume: ([-\d.]+) dB/)?.[1]),
  };
}

/** Where a track starts fading out: the last 1-second window within 6 dB of the track's average. */
function fadeStart(file: string): number {
  const { seconds, mean } = info(file);
  for (let s = Math.floor(seconds) - 1; s > seconds * 0.5; s--) {
    const m = Number(measure(['-ss', String(s), '-t', '1', '-i', file]).match(/mean_volume: ([-\d.]+) dB/)?.[1]);
    if (m > mean - 6) return Math.min(s + 1, seconds);
  }
  return seconds;
}

const lufs = (target: number) => `loudnorm=I=${target}:TP=-1.5:LRA=11`;
const trimSilence = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse';

/** How loud a sound is, in LUFS. Under 3 s (one-shots) the loudest 400 ms moment: whole-clip loudness needs
 *  ~3 s, and loudnorm on a 0.3 s swipe left it 18 dB too quiet (2026-12-12). Longer: integrated loudness. */
function loudness(file: string): number {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'apad=pad_dur=0.5,ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const log = r.stderr;
  if (info(file).seconds >= 3) return Number([...log.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()?.[1]);
  const moments = [...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
  return Math.max(...moments);
}

function main() {
  const [a, b] = pos;
  switch (cmd) {
    case 'sfx': {
      if (!a || !b) throw new Error('sfx <in> <name>');
      const out = path.join(ROOT, 'public/assets/sfx', `${b}.mp3`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      // Trim, measure, then one fixed gain and a limiter (true peak about -1.5 dB): the sound keeps its shape.
      const tmp = path.join(os.tmpdir(), `sfx-${process.pid}.wav`);
      ff(['-y', '-i', a, '-af', trimSilence, '-ar', '44100', tmp]);
      const L = loudness(tmp);
      const gain = Number.isFinite(L) ? cfg.audio.sfxLoudnessDb - L : 0;
      ff(['-y', '-i', tmp, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false`, '-b:a', '128k', out]);
      fs.rmSync(tmp, { force: true });
      updateManifest('sfx', b, (m) => (m.output = [rel(out)]));
      const i = info(out);
      return console.log(`Saved ${rel(out)} (${i.seconds.toFixed(2)} s, ${L.toFixed(1)} LUFS ${i.seconds < 3 ? 'at its loudest' : 'overall'}, gain ${gain.toFixed(1)} dB). Step: { sound: '${b}.mp3' }`);
    }
    case 'music': {
      if (!a || !b) throw new Error('music <in> <name> [--min 60] [--bars N] [--xfade 0.5 (beats)] [--fade]');
      const out = path.join(ROOT, 'public/assets/music', `${b}.mp3`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (has('fade')) { // the old way: cut where the fade-out starts (the seam may jump)
        const end = fadeStart(a);
        ff(['-y', '-i', a, '-t', end.toFixed(2), '-af', `${lufs(cfg.audio.musicLoudnessDb)},afade=t=in:d=0.05`, '-ar', '44100', '-b:a', '160k', out]);
      } else {
        // The best loop inside the track (tools/audio/loop.ts), cut to the sample and blended at the seam.
        const L = findLoop(decode(a), { min: Number(opt('min', '60')), xfade: Number(opt('xfade', '0.5')), bars: opt('bars') ? Number(opt('bars')) : undefined });
        const { gain } = encodeLoop(L.out, out, cfg.audio.musicLoudnessDb);
        console.log(`Tempo ${L.bpm.toFixed(1)} BPM. Loop: ${L.start.toFixed(2)} s to ${L.end.toFixed(2)} s of the take (${L.seconds.toFixed(1)} s = ${L.bars} bars, ${L.beats.toFixed(2)} beats), match ${L.match.toFixed(3)} (lower is better), waveform correlation ${L.correlation.toFixed(2)}, gain ${gain.toFixed(1)} dB`);
        // The seam to listen to: the last 6 s into the first 6 s.
        const seam = path.join(ROOT, 'art/takes/music', b, 'seam.mp3');
        fs.mkdirSync(path.dirname(seam), { recursive: true });
        ff(['-y', '-sseof', '-6', '-i', out, '-t', '6', '-i', out, '-filter_complex', '[0:a][1:a]concat=n=2:v=0:a=1', seam]);
        console.log(`Seam to listen to: ${rel(seam)}`);
      }
      updateManifest('music', b, (m) => (m.output = [rel(out)]));
      const i = info(out);
      return console.log(`Saved ${rel(out)} (${i.seconds.toFixed(1)} s, mean ${i.mean} dB). Room: music: '${b}.mp3'`);
    }
    case 'voice': {
      if (!a || !b) throw new Error('voice <in> <out> [--speed 1.1]');
      const speed = Number(opt('speed', '1'));
      fs.mkdirSync(path.dirname(b), { recursive: true });
      ff(['-y', '-i', a, '-af', `${trimSilence},${speed !== 1 ? `atempo=${speed},` : ''}${lufs(cfg.audio.voiceLoudnessDb)}`, '-ar', '44100', '-ac', '1', '-b:a', '96k', b]);
      return console.log(`Saved ${b}`);
    }
    case 'info': {
      if (!a) throw new Error('info <file>');
      const i = info(a);
      return console.log(`${a}: ${i.seconds.toFixed(2)} s, mean ${i.mean} dB, max ${i.max} dB`);
    }
    default:
      console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  }
}
try { main(); } catch (e) { console.error(`ERROR ${(e as Error).message}`); process.exit(1); }
