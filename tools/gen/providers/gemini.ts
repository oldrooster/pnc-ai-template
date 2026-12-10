// GEMINI images, straight from Google (GEMINI_API_KEY). Batch mode is half price and takes minutes to
// hours: always use it for more than a quick test. Ported from the Bumbles pipeline, where it made
// every room painting and edit. Model notes: design/style.md and docs/providers.md.
import fs from 'node:fs';
import path from 'node:path';
import { MIME, type Fetched, type ImageRequest, type LayersRequest, type Provider } from './types';
import { requireKey } from '../../lib/config';

const API = 'https://generativelanguage.googleapis.com/v1beta';

async function call(method: string, url: string, body?: unknown) {
  const r = await fetch(`${API}/${url}`, {
    method,
    headers: { 'x-goog-api-key': requireKey('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (data.error) throw new Error(`Gemini ${data.error.status}: ${data.error.message}`);
  return data;
}

const inline = (file: string) => ({ inline_data: { mime_type: MIME[path.extname(file).toLowerCase()] ?? 'image/png', data: fs.readFileSync(file).toString('base64') } });

// Everything goes through generateContent, so it can all run in batch mode (half price). Nano Banana 3's
// transparency is `imageConfig.background: 'TRANSPARENT'`; its layer split is prompt-driven. Both were
// tested in batch on 2026-12-10 (docs/providers.md).
function request(req: ImageRequest) {
  return {
    contents: [{ role: 'user', parts: [{ text: req.prompt }, ...req.refs.map(inline)] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: req.aspect ?? '16:9', imageSize: req.size ?? '1K', ...(req.transparent ? { background: 'TRANSPARENT' } : {}) },
      ...req.input,
    },
  };
}

/** The decomposition prompt: name every layer and insist on original coordinates (Google's guidance). */
function layersPrompt(req: LayersRequest): string {
  const names = req.layers.map((l) => l.description);
  return [
    `Separate this image into exactly ${req.layers.length + 1} layers. Every layer keeps the EXACT original pixel coordinates and scale of the image: do not re-center, enlarge or crop any layer.`,
    `Layer 1: the clean, fully inpainted background, with ${names.join(', ')} all removed and what was behind them painted in.`,
    ...req.layers.map((l, i) => `Layer ${i + 2}: ${l.description}, isolated.`),
  ].join('\n');
}

function layersRequest(req: LayersRequest) {
  return {
    contents: [{ role: 'user', parts: [{ text: layersPrompt(req) }, inline(req.image)] }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio: req.aspect ?? '16:9', imageSize: req.size ?? '2K' },
      thinkingConfig: { thinkingLevel: 'HIGH' },
    },
  };
}

/** The pictures in a response, in order (thoughts skipped). One is expected unless `many`. */
function pictures(response: any, key: string, many = false): Buffer[] {
  const parts = (response?.candidates ?? []).flatMap((c: any) => c.content?.parts ?? []).filter((p: any) => !p.thought);
  const imgs = parts.filter((p: any) => p.inlineData || p.inline_data);
  if (imgs.length > 1 && !many) console.warn(`Warning: ${imgs.length} pictures came back (each billed) for ${key}`);
  if (!imgs.length) {
    const why = [response?.candidates?.[0]?.finishReason, ...parts.map((p: any) => p.text).filter(Boolean)].join(' ');
    throw new Error(`No picture for ${key}. ${why}`.trim());
  }
  return imgs.map((p: any) => Buffer.from((p.inlineData ?? p.inline_data).data, 'base64'));
}

async function submitBatch(model: string, items: { key: string; request: unknown }[]) {
  const batch = await call('POST', `models/${model}:batchGenerateContent`, {
    batch: {
      display_name: items.map((r) => r.key).join(',').slice(0, 100),
      input_config: { requests: { requests: items.map((r) => ({ request: r.request, metadata: { key: r.key } })) } },
    },
  });
  return { provider: 'gemini', ref: batch.name as string, keys: items.map((r) => r.key), model };
}

export const gemini: Provider = {
  name: 'gemini',
  keyEnv: 'GEMINI_API_KEY',
  // One picture per request: --n N sends N requests (takes after the first are keyed "<key>~<i>").
  async image(req) {
    const runs = await Promise.all(Array.from({ length: req.n ?? 1 }, () => call('POST', `models/${req.model}:generateContent`, request(req))));
    return runs.flatMap((r) => pictures(r, req.key));
  },
  async layers(req) {
    return pictures(await call('POST', `models/${req.model}:generateContent`, layersRequest(req)), req.key, true);
  },
  imageBatch: (reqs) => submitBatch(reqs[0].model, reqs.flatMap((r) => Array.from({ length: r.n ?? 1 }, (_, i) => ({ key: i ? `${r.key}~${i + 1}` : r.key, request: request(r) })))),
  layersBatch: (req) => submitBatch(req.model, [{ key: `layers__${req.key}`, request: layersRequest(req) }]),
  async fetch(job): Promise<Fetched> {
    const b = await call('GET', job.ref);
    const state = String(b.metadata?.state ?? b.state ?? '');
    if (/FAILED|CANCELLED|EXPIRED/.test(state)) return { state: 'failed', error: state };
    if (!/SUCCEEDED/.test(state) && !b.done) return { state: 'pending' };
    const out = (b.response?.inlinedResponses?.inlinedResponses ?? []).map((r: any, i: number) => {
      const key = r.metadata?.key ?? job.keys[i] ?? `result-${i + 1}`;
      if (r.error) return { key, ext: '.png', error: r.error.message };
      try {
        // A layer split returns several pictures: each becomes "<key>#<n>".
        const many = key.startsWith('layers__');
        return pictures(r.response, key, many).map((data, n) => ({ key: many ? `${key}#${n}` : key, ext: '.png', data }));
      } catch (e) { return [{ key, ext: '.png', error: (e as Error).message }]; }
    }).flat();
    return { state: 'done', results: out };
  },
};
