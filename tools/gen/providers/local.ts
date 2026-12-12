// A self-hosted Stable Audio 3 server (the "local-sfx" API: POST /generate, poll /jobs/<id>, GET /files/<wav>).
// No key. Its address: game.config.json `local.url` (or LOCAL_AUDIO_URL in .env). model: sfx | music | medium.
// It runs one job at a time on a CPU, so a Medium clip can take minutes: we queue it and poll, never resend.
import { loadConfig } from '../../lib/config';
import type { AudioRequest, Provider } from './types';

const base = () => {
  const url = process.env.LOCAL_AUDIO_URL ?? (loadConfig() as unknown as { local?: { url?: string } }).local?.url;
  if (!url) throw new Error('No local audio server: set local.url in game.config.json or LOCAL_AUDIO_URL in .env');
  return url.replace(/\/$/, '');
};

interface Job { id: string; status: string; progress?: number; queue_position?: number | null; error?: string | null; result?: { file: string } | null }

async function generate(req: AudioRequest, oneShot: boolean): Promise<Buffer> {
  const url = base();
  const body = {
    prompt: req.prompt,
    model: req.model,
    duration: req.seconds,
    name: req.key.slice(0, 40),
    // 0 lets a one-shot sound decay and end inside its length; loops keep the server's padding
    ...(oneShot && !req.loop ? { duration_padding_sec: 0 } : {}),
    ...req.profile?.input,
    ...req.input,
    wait: false,
  };
  const r = await fetch(`${url}/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok && r.status !== 202) throw new Error(`local audio: ${r.status} ${await r.text()}`);
  let job = (await r.json()) as Job;
  let last = '';
  const deadline = Date.now() + 2 * 3600_000; // an old CPU and a queue: allow two hours
  while (job.status !== 'completed') {
    if (job.status === 'failed') throw new Error(`local audio: ${job.error}`);
    if (Date.now() > deadline) throw new Error(`local audio: job ${job.id} still ${job.status}; it keeps running on the server (GET ${url}/jobs/${job.id})`);
    const line = job.queue_position ? `queued (position ${job.queue_position})` : `${job.status} ${job.progress ?? 0}%`;
    if (line !== last) console.log(`  ${req.key}: ${(last = line)}`);
    job = (await (await fetch(`${url}/jobs/${job.id}?wait=60`)).json()) as Job; // the server's poll_url is built here: its own is quoted
  }
  const wav = await fetch(`${url}/files/${job.result!.file}`);
  if (!wav.ok) throw new Error(`local audio: download ${wav.status}`);
  return Buffer.from(await wav.arrayBuffer());
}

export const local: Provider = {
  name: 'local',
  keyEnv: '',
  sfx: (req) => generate(req, true),
  music: (req) => generate(req, false),
};
