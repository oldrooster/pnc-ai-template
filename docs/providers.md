# Providers

Which service makes what is set in `game.config.json` `providers`; prices (for the budget guard) in
`costs`. Adapters: `tools/gen/providers/`. Keys in `.env` only.

| Provider | Adapter does | Key |
|---|---|---|
| Gemini (Google) | images: generate, edit, batch (half price) | `GEMINI_API_KEY` |
| fal.ai | images, image-to-video, background removal, audio (any model, by id) | `FAL_KEY` |
| ElevenLabs | speech, sound effects, music | `ELEVENLABS_API_KEY` |
| local | sound effects, music from a self-hosted Stable Audio 3 server (`local.url`; models sfx, music, medium) | none |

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

## Image-to-video bake-off for sprite walks (2026-12-10)
Same start/end frame (Pip, three-quarter facing right, on magenta, figure ~74% of the height), same prompt
(`art/prompts/animation/pip-walk.txt`), 2 s asked. Clips in `art/takes/animation/pip-walk-<model>/`.

| Model | Cost | Time | Output | Result |
|---|---|---|---|---|
| `minimax/h3-max-turbo/image-to-video` 480P | ~$0.05 | 17 s | 832x480, 2.33 s, 24 fps (+audio) | **Best: a real walk cycle, flat background, loops (first/last diff 3.0)** |
| `fal-ai/wan/v2.2-a14b/image-to-video/turbo` 480p | $0.05 flat | 63 s | 832x480, 5 s, 32 fps | Strongest strides but turns to side profile; size varies most |
| `fal-ai/vidu/q3/image-to-video/turbo` 540p | ~$0.07 | 34 s | 960x540, 2 s, 24 fps | Walks; magenta drifts darker in places; weak loop |
| `fal-ai/ltx-2.3-22b/distilled/image-to-video` | ~$0.035 | 255 s | 1024x576, 2 s, 24 fps | No walk (fidgets, turns to camera); background breaks |
| `fal-ai/longcat-video/distilled/image-to-video/480p` | ~$0.01 | 228 s | 832x480, 2 s, 15 fps | No walk: barely moves |

Default `providers.animation` is now MiniMax H3 turbo. Wan is the one to try for side-on walks (it turned
the character side-on by itself). MiniMax's option is `prompt_expansion_mode: "disabled"` (not "off").

### Side-on walk, portrait (2026-12-11)
Pose: an NB3 edit of the master ("full side view, in profile, facing right"), 9:16, padded to ~75% height.
Both models kept the portrait shape (480x832: the figure ~640 px tall, 1.75x the 16:9 run, same price).

| Model | Cost | Time | check-frames | Result |
|---|---|---|---|---|
| `fal-ai/wan/v2.2-a14b/image-to-video/turbo` (aspect auto) | $0.05 | 30 s | size 2.0%, loop 2.0, legs 12.8 | Smooth and steady, but shuffles (~10 px/frame foot travel) |
| `minimax/h3-max-turbo/image-to-video` | ~$0.05 | 10 s | size 3.4%, loop 8.3, legs 20.6 | **Chosen (user: "looks perfect")**: crisp, real strides (~22 px/frame); `img loop --max 16` found a clean 13-frame cycle |

MiniMax H3 turbo stays the default animation model (`providers.animation`), for walks too.

### A full character set with MiniMax H3 turbo (2026-12-11)
Poses: one NB3 batch of edits of the master (back, front, three-quarter; 9:16, 2 takes each, ~$0.10), all
on-model first time, all overfilled (84-87%) and padded to 75% with `img pad`. Clips: 2 s, 480P portrait,
~$0.05 and 17-29 s each.

| Clip | check-frames | Result |
|---|---|---|
| walkUp (back pose) | size 3.4%, end vs start 1.1, legs 13.2 | Real walk away; 12-frame cycle |
| walkDown (front pose) | size 2.4%, end vs start 0.9, legs 12.6 | Real walk towards us; 12-frame cycle |
| idle (three-quarter) | size 0.5%, end vs start 0.6, legs 1.3 | Breathing and a blink; head turns slightly mid-clip |
| talk (three-quarter) | size 1.0%, end vs start 0.7, legs 3.0 | Mouth moves; bigger gestures than asked (both hands, a wink) |

Pip's whole set (poses + 5 clips) cost ~$0.35.

### Scene clips with MiniMax H3 turbo 768P (2026-12-11)
A 768x768 snap of the game as start and end frame, 6 s, `--set resolution=768P`: ~$0.24, 768x768 back,
~6.5 s at 24 fps, camera locked (lined up 0,0). It acted the whole prompt in order (lift the rake, fish,
pocket the key, step back) and ended on the start pose. Exposure drifted ~5 levels darker (fixed per frame by
`img scene-clip`). 16:9 (1366x768 snap): 1344x768 back, centre-cropped 11 px a side; also good.

## Music bake-off on fal (2026-12-11)
One prompt (art/prompts/music/garden.txt: cosy storybook, guitar/pizzicato/glockenspiel/clarinet, ~90 BPM,
no intro or ending), 60 s, each model with an `audioModels` profile in game.config.json:
| Model | Cost | Came back | Verdict |
|---|---|---|---|
| `cassetteai/music-generator` | ~$0.02 | 60 s WAV, fades out, quiet | |
| `fal-ai/ace-step` (tags + lyrics `[inst]`) | ~$0.01 | 60 s WAV, fades to near-silence | |
| `fal-ai/lyria3/pro` (length asked for in the prompt) | $0.08 | 59 s MP3, fades out | **Chosen by the user: best** |
| `fal-ai/stable-audio-25/text-to-audio` | $0.20 | 60 s WAV, ends in silence | |
| `fal-ai/minimax-music/v2.6` (`is_instrumental`) | $0.15 | 158 s: ignored the length, quiet intro | |
ElevenLabs music_v1 (the old default) is ~$0.60 a minute. Lyria 3 Pro is now `providers.music`.
Every take fades out: `npm run audio -- music` finds the best loop inside the track instead of cutting at
the fade (on the beat, whole bars: Lyria's garden take loops 15 bars, 40.0 s).

## Sound-effect bake-off on fal (2026-12-11)
Four sounds (art/prompts/sfx/: birdsong 15 s with `--loop`, door-creak 2.5 s, unlock 1.5 s, splash 2 s),
eight models with `audioModels` profiles, 32 takes, $0.63. Takes, evened in loudness, in
art/takes/sfx/bakeoff/<sound>/<model>.mp3 (birdsong also `-x2`: played twice to hear the seam).
| Model | Price | Came back |
|---|---|---|
| `elevenlabs/sound-effects/v3` | $0.002/s (ElevenLabs direct ~$0.012/s) | stereo MP3, exact length; own `loop` switch |
| `fal-ai/elevenlabs/sound-effects/v2` | $0.002/s | the same, up to 22 s |
| `fal-ai/stable-audio-3/small/sfx/text-to-audio` | $0.02 a clip | stereo, exact length |
| `fal-ai/stable-audio-3/medium/text-to-audio` | $0.04 a clip | stereo, exact length |
| `sonilo/v1.1/text-to-sound-effects` | $0.0018/s | stereo MP3; slowest (30-60 s a clip) |
| `mirelo-ai/sfx2.0/text-to-audio` | $0.01/s a variation | mono WAV 48 kHz |
| `fal-ai/mmaudio-v2/text-to-audio` | $0.001/s | mono |
| `cassetteai/sound-effects-generator` | $0.01 a clip | stereo WAV, whole seconds only |
Outcome (2026-12-12): the user chose Stable Audio 3 Medium, run on their own server (the `local` provider),
for sound effects: `providers.sfx` is `local` / `medium`. Free, but minutes a clip on its CPU.

## Video with subject references (2026-12-12)
`minimax/h3-max/reference-to-video` (fal): a start frame, an end frame and up to 12 reference pictures
(`reference_image_urls`, "Image 1", "Image 2"... in the prompt). `gen video --ref <picture>` (repeatable)
sends them to any model whose `videoModels` profile names its `refs` field. $0.05/s at 480P (fal pricing
API); 768P assumed $0.08/s. The turbo reference-to-video takes no start or end frame, so it can't make clips.
First use: the pond clip remade with the long-rake and key icons as references.

