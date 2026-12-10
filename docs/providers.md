# Providers

Which service makes what is set in `game.config.json` `providers`; prices (for the budget guard) in
`costs`. Adapters: `tools/gen/providers/`. Keys in `.env` only.

| Provider | Adapter does | Key |
|---|---|---|
| Gemini (Google) | images: generate, edit, batch (half price) | `GEMINI_API_KEY` |
| fal.ai | images, image-to-video, background removal, audio (any model, by id) | `FAL_KEY` |
| ElevenLabs | speech, sound effects, music | `ELEVENLABS_API_KEY` |

MCP connectors (Autosprite, ElevenLabs) can also be used from a session; save their outputs into
`art/takes/` and record them with `npm run gen -- master` so provenance stays in one place.

## Gemini Nano Banana 3 (tested 2026-12-10)
- `gemini-nano-banana-3`: `generateContent` and **batch** (half price). It followed a layout guide well.
- **Transparent images**: `generationConfig.imageConfig.background: 'TRANSPARENT'` (`gen image --transparent`,
  on by default for `prop`). Real alpha, clean edges, no keying.
- **Layer split** (`gen layers`): prompt-driven, no special field. Send the painting plus a prompt naming each
  layer and demanding original coordinates; `responseModalities: ['TEXT','IMAGE']`, `thinkingLevel: 'HIGH'`.
  Returns background + one full-canvas RGBA layer per name, aligned to the pixel (restacked within ~2/255).
  Each returned picture is billed as an image. The background plate may come back as JPEG.
- **Both work in batch** (tested): a 2-request batch finished in ~4 minutes. Batch is the default for both;
  `--now` runs immediately at full price (~1.5 min for a split).
- Grouped layers work: "props=the hedge ..., the oak ..., the rake ..." returns them all in one layer;
  `img layers` cuts the pieces apart. Default: background + one layer (2 billed images).
- All image kinds (background, edit, layers, prop, item, character) default to NB3 batch; drafts use Flash Lite.
  Prices by size are in `game.config.json` costs (`bySize`, `batchFactor`): 1K batch ~$0.017, 2K ~$0.025.
  1K at 16:9 is 1344x756, 2K is 2720x1530.
- Google documents these on the newer Interactions endpoint, which has no batch; the generateContent fields
  above are what worked. The per-response `serviceTier` said "standard" even in batch: check the billing
  console to confirm the batch discount is applied.
- Costs in `game.config.json` are 2K prices; 1K is about a third cheaper.

## fal.ai models: verify before first use
fal models each take their own input fields. Before using a model the first time, read
`https://fal.ai/models/<model-id>/api`, then put model-specific fields in the providers entry's `input`
(merged into the request). Record what worked here:

| Use | Model id | Input that worked | Price | Checked |
|---|---|---|---|---|
| image-to-video | fal-ai/kling-video/v2.5-turbo/pro/image-to-video | prompt, image_url, duration "5", tail_image_url | ~$0.07/s | not yet |
| background removal | fal-ai/birefnet/v2 | image_url | | not yet |

## Adding a provider
Write `tools/gen/providers/<name>.ts` implementing `Provider` (types.ts), add it to `index.ts`, its key
to `.env.example` and `tools/doctor.ts`, its models to `costs`. Nothing else changes.
