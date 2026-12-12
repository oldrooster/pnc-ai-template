# Plan

## Phase 1: done (2026-12-09)
- TS + Vite + Phaser 4.2 engine: data-driven rooms, polygon walk areas with pathfinding and perspective,
  foreground props, verb coin, bag (drag to use/combine), dialogue (conditions, once, silent), speech with
  voices, saves (slots, thumbnails, autosave), options, localisation, placeholders for all missing art,
  debug overlay, cheats (T/I/F), in-game geometry editor (E).
- Tools: `gen` (Gemini, fal, ElevenLabs; batch jobs, budget guard, ledger, manifest), `img`, `audio`,
  `voice`, `strings`, `validate`, `doctor`, Playwright walkthrough and room tests.
- Skills in `.claude/skills/`, design bible in `design/`, sample game (2 rooms, placeholders).

## Done 2026-12-10
- Nano Banana 3: `gen layers`, `gen image --transparent`, `img layers`; props can be tied to a hotspot.
  Sample garden painted and split (hedge, oak, rake); shed bench made transparent. Bag drag fix.
  Layers and transparency moved to generateContent so they run in batch (half price), tested.
  All image kinds default to NB3 batch, costed by size. Grouped layers ("foreground", "props"): `img layers`
  cuts each into pieces, sets depth, and links pickups to the hotspot they cover. Garden re-split
  grouped (3 images, same result). Shed bench split into bench + its things (`--place`, `--detach`): pots,
  twine, trowel and watering can are now pickups with icons cut from the same pieces.
  Shed painted (layout guide -> 2K batch) and split: wheelbarrow, hose, lantern. Splits now default to
  background + ONE layer of every thing (depth from screen edges / bottom edge). Fixed: `--n` with
  Gemini made one picture; test-mode setTimeout loop slowed headless rendering to a crawl.

## Done 2026-12-11
- Pip: base (three-quarter) and side-on poses, walk bake-offs (5 models at 16:9, 2 at 9:16 portrait),
  walk sheet (MiniMax H3 turbo, portrait) + one-frame idle in the game. `gen video --model` with per-model profiles;
  `img frames` falls back to the browser without ffmpeg; `img check-frames`; `img loop --max`.
- Pip's full set: idle, talk, walk, walkUp, walkDown (MiniMax H3 turbo, all poses padded to 75%), sheets at
  --scale 0.6 (25 MB). `img pad`, `img sheet --scale`. Skill rewritten from the run (~$0.35 a character).
- Scene clips (pnc-scene-clip): `npm run snap` (a square of the game, `--check` plays the result), `gen video
  --set resolution=768P`, `img scene-clip` (align, per-frame exposure fix, motion mask, full-res rectangle, WebP atlas), the `clip` step and
  room `clips`. First: Pip fishing the key from the pond (16:9 centred on Pip, MiniMax 768P, 6 s, ~$0.24 a take; full resolution, opaque rectangle, near-lossless WebP atlas: ~97 MB in memory, 14.5 MB download).
- Pip's sheets padded so the feet are at the frame centre (no slide between idle/talk/walk); `img sheet`
  does it, `img centre-feet` for older sheets. by-pond spot nudged 5 px to keep the pond clip lined up.
- Scene clips: an opaque rectangle (per-pixel masks left speckles; `--mask` keeps them), near-lossless WebP pages
  (lossy q90 and a spatially varying colour fix caused soft, colour-bled frames in the game).
- Options: a game speed slider (animations + walking, 50-200%), `slider()` widget. Pip walkSpeed 190 -> 250
  (he moonwalked: stride measured at the toe now).
- `img defringe` (in `img sheet` too): Pip's sheets had a magenta rim on 70-84% of edge pixels; now none.
- Key colour per character: magenta default, green or blue chosen from the prompt (pnc-character section 0);
  `tools/img/key.ts` detects it everywhere. The gnome: idle + talk on green (~$0.15), artFacing right.
- Music: fal bake-off (5 models), Lyria 3 Pro chosen and made the default ($0.08 a track); `audio music`
  finds the best loop inside the track (tools/audio/loop.ts). garden.mp3: 15 bars, 40 s, on the beat.
  shed.mp3: two-minute prompt of repeating 4-bar phrases -> a 96 s loop of 32 bars (match 0.37, 8x the
  garden's); music now defaults to 120 s takes and loops of 60 s or more.
- Next: check the music loop on an iPad (Safari's MP3 decoding); a calmer talk variant if the lively one is too much under speech.

## Done 2026-12-12
- Sound effects: fal bake-off (8 models), the `local` provider (a self-hosted Stable Audio 3 server, now the
  sfx default), `--n` variations, the pickup sound (the user's own), door creak and unlock; short-sound
  loudness fixed; music hands over without overlapping.
- Dialogue pass: the gnome as the worked example (hints, gating, seeding); validate counts visible choices
  exactly and lists fallback lines; `voice script` / `import-dir` for any TTS (voices on hold: cost).
- Art: icons for the key, broom handle, long rake (NB3) and rake, lantern (cut from props); the title
  painting (`titleMenuY`); the six UI icons in one call cut with `img split` (the way for small things now).
- Pond clip re-made with MiniMax H3 reference-to-video (`gen video --ref`): the long-rake and key icons as
  references, cut at 10 fps (137 MB). Item icons given mid-room now load (they showed placeholders);
  `npm test` checks every bag icon loaded.
- Still placeholder: birdsong ambience, pond splash (parked). No style reference image yet.

## Phase 2: optional modules (from Bumbles), each one file in src/engine/modules/
- [ ] **effects**: wind sway (foliage mask), dapple, motes, fog, rain, candles, fireflies, sunbeams.
- [ ] **night**: day/night grading, `indoors`, `nightBackground`, painted night skies.
- [ ] **world map**: fast travel between visited places.
- [ ] **act cards**: act title cards, intro/cutscene scene.
- [ ] **doors**: swinging doors cut from edits (`cut-door`), hinge top/bottom for hatches.
- [ ] **close-ups**: readable documents.
- [ ] reach animations (low/waist/mid/head/high) for picking things up.

## Phase 3: polish
- [ ] Hover/touch cursor art, UI art pass, title screen video loop.
- [ ] `img cut-crop` / `paste-crop` (repair a painting with a crop edit) from Bumbles.
- [ ] Headless memory budget per character sheet in validate.
- [ ] itch.io zip script if needed.
