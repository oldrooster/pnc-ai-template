// FAL.AI: hundreds of image, video, audio and background-removal models behind one queue API (FAL_KEY).
// Every model takes its own input fields, so this adapter sends the common ones (prompt, image_urls /
// image_url, aspect_ratio, num_images, duration) and merges in the config entry's `input` for anything
// model-specific. Check a model's fields at https://fal.ai/models/<model-id>/api before first use, and
// record what worked in docs/providers.md. Results are found by looking for any URL in the response.
import fs from 'node:fs';
import path from 'node:path';
import { MIME, type AudioRequest, type Fetched, type PendingJob, type Provider } from './types';
import { requireKey } from '../../lib/config';

const QUEUE = 'https://queue.fal.run';
const headers = () => ({ Authorization: `Key ${requireKey('FAL_KEY')}`, 'Content-Type': 'application/json' });

const dataUri = (file: string) => `data:${MIME[path.extname(file).toLowerCase()] ?? 'image/png'};base64,${fs.readFileSync(file).toString('base64')}`;

async function submit(model: string, input: Record<string, unknown>) {
  const r = await fetch(`${QUEUE}/${model}`, { method: 'POST', headers: headers(), body: JSON.stringify(input) });
  const d = await r.json();
  if (!r.ok) throw new Error(`fal ${r.status}: ${JSON.stringify(d.detail ?? d).slice(0, 400)}`);
  return d as { request_id: string; status_url: string; response_url: string };
}

async function poll(ref: string): Promise<{ done: boolean; result?: any; error?: string }> {
  const { status_url, response_url } = JSON.parse(ref);
  const s = await (await fetch(status_url, { headers: headers() })).json();
  if (s.status === 'COMPLETED') {
    const r = await fetch(response_url, { headers: headers() });
    const result = await r.json();
    if (!r.ok) return { done: true, error: JSON.stringify(result.detail ?? result).slice(0, 400) };
    return { done: true, result };
  }
  if (s.status === 'FAILED' || s.error) return { done: true, error: JSON.stringify(s.error ?? s).slice(0, 400) };
  return { done: false };
}

/** Every URL in a result, in order (images[].url, video.url, audio.url, image.url...). */
function urls(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string' && /^https?:\/\//.test(x)) out.push(x);
  else if (Array.isArray(x)) x.forEach((v) => urls(v, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (k !== 'status_url' && k !== 'response_url') urls(v, out);
  return out;
}

async function download(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}: ${url}`);
  const type = r.headers.get('content-type') ?? '';
  const ext = path.extname(new URL(url).pathname) || (type.includes('png') ? '.png' : type.includes('jpeg') ? '.jpg' : type.includes('mp4') ? '.mp4' : type.includes('mpeg') ? '.mp3' : type.includes('wav') ? '.wav' : '.bin');
  return { data: Buffer.from(await r.arrayBuffer()), ext };
}

/** Submit and wait (for things that take seconds, not minutes). */
async function run(model: string, input: Record<string, unknown>, timeoutMs = 300000) {
  const q = await submit(model, input);
  const ref = JSON.stringify(q);
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const p = await poll(ref);
    if (p.done) {
      if (p.error) throw new Error(`fal ${model}: ${p.error}`);
      return p.result;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`fal ${model}: still running after ${timeoutMs / 1000}s; request ${q.request_id}`);
}

const ASPECT_SIZE: Record<string, string> = { '16:9': 'landscape_16_9', '9:16': 'portrait_16_9', '4:3': 'landscape_4_3', '3:4': 'portrait_4_3', '1:1': 'square_hd' };

/** Sound effects and music: each model names its fields its own way (game.config.json audioModels, AudioProfile);
 *  without a profile, the prompt and the usual length fields. */
async function audio(req: AudioRequest, defaultSeconds: number): Promise<Buffer> {
  const pf = req.profile;
  const s = pf?.wholeSeconds ? Math.ceil(req.seconds ?? defaultSeconds) : req.seconds ?? defaultSeconds;
  const input: Record<string, unknown> = pf
    ? {
      [pf.prompt ?? 'prompt']: pf.length === 'in-prompt' ? `${req.prompt}\n\nAbout ${s} seconds long.` : req.prompt,
      ...(pf.length && pf.length !== 'in-prompt' && pf.length !== 'none' ? { [pf.length]: s } : {}),
      ...(pf.loop && req.loop ? { [pf.loop]: true } : {}),
      ...pf.input,
    }
    : { prompt: req.prompt, text: req.prompt, duration: s, seconds_total: s };
  const result = await run(req.model, { ...input, ...req.input }, 900000);
  const found = urls(result);
  if (!found.length) throw new Error(`fal ${req.model}: no audio in ${JSON.stringify(result).slice(0, 300)}`);
  return (await download(found[0])).data;
}

export const fal: Provider = {
  name: 'fal',
  keyEnv: 'FAL_KEY',
  async image(req) {
    const input: Record<string, unknown> = {
      prompt: req.prompt,
      num_images: req.n ?? 1,
      aspect_ratio: req.aspect,
      image_size: req.aspect ? ASPECT_SIZE[req.aspect] : undefined,
      ...(req.refs.length ? { image_urls: req.refs.map(dataUri) } : {}),
      ...req.input,
    };
    const result = await run(req.model, input);
    const found = urls(result.images ?? result.image ?? result);
    if (!found.length) throw new Error(`fal ${req.model}: no image in ${JSON.stringify(result).slice(0, 300)}`);
    return Promise.all(found.map(async (u) => (await download(u)).data));
  },
  async video(req) {
    // Each model takes its length its own way (game.config.json videoModels): seconds, frames or fixed.
    const pf = req.profile ?? { length: 'seconds-string' };
    const len: Record<string, unknown> = {};
    if (pf.length === 'frames') {
      const step = pf.frameStep ?? 1, raw = Math.round(req.seconds * (pf.fps ?? 24));
      len.num_frames = step > 1 ? Math.ceil((raw - 1) / step) * step + 1 : raw;
      len.fps = pf.fps;
    } else if (pf.length === 'seconds') len.duration = req.seconds;
    else if (pf.length === 'seconds-int') len.duration = Math.max(1, Math.round(req.seconds));
    else if (pf.length !== 'fixed') len.duration = String(req.seconds);
    const end = req.endImage ? dataUri(req.endImage) : undefined;
    const q = await submit(req.model, {
      prompt: req.prompt,
      image_url: dataUri(req.image),
      // Kling calls the last frame tail_image_url; most others end_image_url.
      ...(end ? (req.model.includes('kling') ? { tail_image_url: end } : { end_image_url: end }) : {}),
      ...(req.refs?.length ? { [pf.refs ?? 'reference_image_urls']: req.refs.map(dataUri) } : {}),
      ...len,
      ...pf.input,
      ...req.input,
    });
    return { provider: 'fal', ref: JSON.stringify(q), keys: [req.key], model: req.model };
  },
  async removeBackground(file, model) {
    const result = await run(model, { image_url: dataUri(file) });
    const found = urls(result.image ?? result);
    if (!found.length) throw new Error(`fal ${model}: no image back`);
    return (await download(found[0])).data;
  },
  sfx: (req) => audio(req, 2),
  music: (req) => audio(req, 60),
  async fetch(job: PendingJob): Promise<Fetched> {
    const p = await poll(job.ref);
    if (!p.done) return { state: 'pending' };
    if (p.error) return { state: 'failed', error: p.error };
    const found = urls(p.result.video ?? p.result.images ?? p.result);
    const results = await Promise.all(found.map(async (u, i) => ({ key: found.length > 1 ? `${job.keys[0]}-${i + 1}` : job.keys[0], ...(await download(u)) })));
    return { state: 'done', results };
  },
};
