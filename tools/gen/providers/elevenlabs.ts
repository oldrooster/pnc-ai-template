// ELEVENLABS audio by API (ELEVENLABS_API_KEY): speech, sound effects, music. Audio only: its image
// models cost far more than Gemini or fal (a lesson from Bumbles). The same can be done through the
// ElevenLabs MCP connector if it's connected; the voice and audio skills say how.
import type { AudioRequest, Provider } from './types';
import { requireKey } from '../../lib/config';

const API = 'https://api.elevenlabs.io';

async function post(url: string, body: unknown): Promise<Buffer> {
  const r = await fetch(`${API}${url}`, {
    method: 'POST',
    headers: { 'xi-api-key': requireKey('ELEVENLABS_API_KEY'), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 400)}`);
  return Buffer.from(await r.arrayBuffer());
}

export const elevenlabs: Provider = {
  name: 'elevenlabs',
  keyEnv: 'ELEVENLABS_API_KEY',
  speech: (req: AudioRequest) =>
    post(`/v1/text-to-speech/${req.voice}?output_format=mp3_44100_128`, {
      text: req.prompt,
      model_id: req.model,
      ...(req.speed ? { voice_settings: { speed: req.speed } } : {}),
      ...req.input,
    }),
  sfx: (req) =>
    post('/v1/sound-generation?output_format=mp3_44100_128', {
      text: req.prompt,
      model_id: req.model,
      duration_seconds: req.seconds, // always set: without it clips come out 0.5-2 s
      loop: req.loop ?? false,
      prompt_influence: 0.5,
      ...req.input,
    }),
  music: (req) =>
    post('/v1/music?output_format=mp3_44100_128', {
      prompt: req.prompt,
      model_id: req.model,
      music_length_ms: Math.round((req.seconds ?? 60) * 1000),
      force_instrumental: true,
      ...req.input,
    }),
};

/** The account's voices (name, id, labels), for choosing a character's voice. */
export async function listVoices(): Promise<{ voice_id: string; name: string; labels?: Record<string, string> }[]> {
  const r = await fetch(`${API}/v1/voices`, { headers: { 'xi-api-key': requireKey('ELEVENLABS_API_KEY') } });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}`);
  return (await r.json()).voices;
}
