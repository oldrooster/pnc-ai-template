# Lessons (from building Bumbles, Ravensgate and Sidney & Doug)

Read the section you need; each is a mistake we've already paid for.

## Phaser 4
- Drawing onto a `DynamicTexture`/`RenderTexture` is queued until `.render()` is called.
- Masks are filters: `obj.enableFilters(); obj.filters.external.addMask(maskObject, false, camera)`.
  `setMask`, `createBitmapMask`, `createGeometryMask` don't work in WebGL; `preFX`/`postFX` are gone
  (`obj.filters.internal` / `external`).
- A blank where something should be, with no console error, is usually one of these.
- `scene.sound`/`scene.music`-style names are taken on a Scene: don't name methods `sound`.

## iPad / iPhone memory
- Safari silently reloads the page at ~1-1.5 GB. Keep textures under `memory.maxTextureMB` (500).
  `npm test -- --rooms` measures every room.
- Crop sprite sheets to the character (`npm run img -- sheet` does); 512x512 frames of mostly empty
  space cost hundreds of MB.
- Load per room, free on leaving (the engine does). Voices load when said and are freed after.
- Quantise sheets to 256 colours when it's invisible (mean change <= 3.6, worst 1% <= 16).

## Pictures
- **Layout guide last**: models take the shape of the last reference image. Style reference first.
- Room paintings follow the guide closely but not exactly: measure the painting, not the guide.
- Describe what's there, not "no X". Describe only what belongs in a sprite clip ("peers into a pot" drew a pot).
- Edits: send **square crops**; a non-square crop to a Pro edit came back unchanged.
- The cheap model is weak at counts and exact shapes: redo a failed edit on the better model rather than retrying the cheap one.
- Every later fix goes into the full-size master first; the game file is remade from it.
- Look at a painting at full size before judging it; contact sheets make painterly work look flat.
- Magenta (#ff00ff) flood for cut-outs: ask the model to "paint almost the whole picture flat magenta,
  keep only ...". Use `--strict` when the kept thing has purple or pink in it.
- An idle needs a pose with the mouth closed, or every clip from it looks like talking.
- Same feet line and scale for everyone; a sheet drawn bigger gets its own `scale`.
- Gemini image models return one picture per request: `--n 3` sends 3 requests (fixed 2026-12-10).
- Batch mode is half price. Keep every batch id findable (`art/jobs/`).
- Foreground layers: paint them into the room, then split with Nano Banana 3 layers. It's aligned to the
  pixel and the background behind is painted in. Better than magenta flooding, and better than separate props.
  Put every thing in ONE layer (2026-12-10): each layer is billed as an image, and `img layers` cuts the
  pieces apart and sets their depth anyway. A second layer only when things overlap. One screen-sized texture with two trees in it wastes iPad memory.
- Never use an audio provider's image models (ElevenLabs images cost ~50x Gemini).

## Testing
- Never use Phaser's `fps.forceSetTimeOut` in tests (2026-12-10): headless Chrome's software GPU falls behind
  the timer loop, frames back up and screenshots time out. requestAnimationFrame works headless.

- Headless Chromium can decode the H.264 clips (a fallback when ffmpeg is missing), but seeking returns
  the first frame every time: play the clip and grab frames with requestVideoFrameCallback instead.
- Cheap image-to-video models can't all walk: in the 2026-12-10 bake-off LongCat and LTX distilled only
  fidgeted. MiniMax H3 turbo walked properly for ~$0.05 a clip (docs/providers.md).

- Character clips in portrait 9:16 (2026-12-11): video models price by seconds per resolution tier, so the
  shape decides the pixels on the character (480p: ~355 px tall at 16:9, ~640 px at 9:16). Models keep the
  input's shape (MiniMax H3 turbo; Wan turbo with aspect_ratio auto).
- NB3 ignores "fill three quarters of the height": takes come out 84-88%. `img pad` every pose to 75%:
  room for bob and zoom, and every sheet of the character comes out the same size.
- Sheets were 1.7x taller than the screen ever shows them (~650 px frames, ~380 px on screen): ~3x the
  memory. `img sheet --scale 0.6` took Pip's five sheets from ~70 MB to 25 MB (2026-12-11).
- Same start and end frame makes MiniMax loop idles and talks almost perfectly (end vs start under 1.1):
  use the whole clip. Walks: one cycle with `img loop --max 16`.
- Walks towards/away from the camera need `img sheet --feet median`: the lowest pixel of any frame is the
  stepping boot mid-stride, and anchoring there made Pip float and look 4-6% taller than idle. Then match
  each sheet's head height above the feet to idle's with the sheet's `scale` (Pip: 0.984 / 0.982).
- Walk speed from the planted foot's toe edge, not its centre (the centre creeps forward as the heel lifts):
  Pip at 190 px/s moonwalked; the toe said 250 (18.5 px/frame x 15 fps x scale 0.933).
- Choose the key colour per character (pnc-character section 0): magenta by default, green for anything
  pink/purple (the gnome's cheeks and nose), blue for mostly-green ones. The img tools detect the key, so
  nothing else changes; the gnome on green came out clean first time (2026-12-11).
- Magenta-keyed sprites keep a pink rim (video compression blends the edge with the key): despill the
  edge band (`img defringe`, built into `img sheet`). Don't fill the edge with colour from inside: it
  erased the ink outline.
- Feet at the frame centre in every sheet (`img sheet` does it): each sheet is cropped to its own motion,
  so a talk's gestures shifted the crop and Pip slid ~6 px switching idle <-> talk (2026-12-11).
- MiniMax overacts talk ("one small hand gesture" became two hands and a wink): say what stays still.
- Measure the planted foot before setting walkSpeed: Wan's in-place walk shuffled (~10 px/frame), MiniMax
  strode (~22 px/frame at 12 fps, Pip's walkSpeed 190 at 15 fps).

- Scene clips (2026-12-11): an action that touches the room (raking a pond) looks right made from a snap of
  the game, not from a character sprite placed over it. MiniMax 768P keeps a 768 square 1:1 and the
  camera still (lined up 0,0), but the exposure drifts over the clip (darker, unevenly): correct each frame
  with one uniform shift per frame (a field that varied across the frame tinted the area round the moving
  parts: "bleeding colours"), and find motion on 8 px cell averages, not pixels (shimmer masked everything).
  MiniMax crops a non-square input to its own aspect (1366x768 -> 1344x768, centred): map the frame
  back by the crop, never stretch it (stretched, the whole box differed and got masked).
  Keep scene clips at full resolution (half size looked soft next to the painting), as an opaque rectangle
  (a per-pixel motion mask left speckles and halos) in near-lossless WebP atlas pages (lossy q90 was a third the size but soft and colour-bled: lossy WebP
  halves colour resolution; near-lossless 60 is invisible, ~70% of lossless).
  sharp: `.blur()` on a 1-channel raw buffer comes back as 3 channels unless `.extractChannel(0)`; and
  `resize` runs before `composite` in one pipeline (composite first, resize in a second sharp call).

## Items
- Item icons load with a room only for the bag and the room's pickups; an item given mid-room (dialogue,
  combination, `giveItem`) showed a placeholder though its icon existed (2026-12-12: broom handle, long
  rake, key). `itemGained` now loads the icon first, and `npm test` fails if a bag item's icon never loaded.

## Sound
- Generated music fades out, and cutting at the fade leaves a seam that jumps (user, 2026-12-11). Matching
  the sound alone still jarred: the loops must be whole bars on the beat grid (51.18 beats = a stumble).
  Tempo from 16-beat lags, not one (one beat: 1.5% out). Then score harmony (chroma) + tone around both
  points, align the waveforms, blend half a beat, and set the level with one fixed gain.
  Ask for two minutes of repeating 4-bar phrases at an exact BPM: the shed's take came back at exactly
  80.0 BPM with a 32-bar loop matching 8x better than the garden's 60 s take.
  MP3s decode in Chromium with no padding (gapless loop); Safari/iPad not yet checked.
- SFX: always set the length; without it they're 0.5-2 s. One take; redo only if asked.
- Music: generated tracks fade out at the end and come out loud: `npm run audio -- music` trims the fade
  and evens the loudness so it loops.
- Voices: one take per line. Delivery tags in `spoken` add ~15-20% characters (and cost).
- Loudness of short sounds (2026-12-12): ffmpeg loudnorm needs ~3 s to measure; on a 0.34 s swipe it left
  the peak at -18 dB. `audio sfx` now measures one-shots under 3 s by their loudest 400 ms moment, then
  applies one fixed gain and a limiter. (`audio voice` still uses loudnorm: watch very short lines.)
- The local Stable Audio 3 server (Medium) took ~28 s per 0.8 s clip on its CPU, plus any queue ahead.

## Working
- Leave work in flight findable from files; a new session won't have this one's memory.
- Hints are subtle: characters never name the answer.
- Never more than four dialogue choices at once.
