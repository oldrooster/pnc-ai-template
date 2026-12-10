---
name: pnc-character
description: Design a character and make their sprite sheets (idle, walk, walkUp, walkDown, talk, custom clips) through image generation, image-to-video and frame extraction, then wire them into characters.ts. Use when a character needs art or a new animation.
---

# Characters and sprite sheets

Read `design/characters/<id>.md` (create from `_template.md` if missing: personality first), `design/style.md`.

## 1. The base picture
- Prompt (kept in the character file, reused exactly every time): full figure head to feet, [look],
  relaxed three-quarter view facing right, mouth closed, arms relaxed, centred, filling about three
  quarters of the height with clear space all round, on a flat magenta #ff00ff background, even lighting,
  no shadow. The player's approved picture is the style reference for every other character
  (`--ref art/masters/character/<player>.jpg`; the first character uses a room painting).
- `npm run gen -- image --kind character --id <id> --prompt art/prompts/character/<id>.txt --ref ... --aspect 9:16 --n 3`;
  choose (centred, whole figure, flat background, mouth closed); `gen master --kind character --id <id>`.

## 2. One pose per animation (edits of the base, same character)
Each animation starts and ends on its own pose. Make them as edits of the master, never from scratch:
`npm run gen -- image --kind edit --id <id>-<pose> --ref art/masters/character/<id>.jpg --aspect 9:16 --n 2 --prompt "The same child as in the reference picture: exactly the same face, hair, clothes, colours, proportions and painting style. Show ... Full figure ..., centred, about three quarters of the height, clear space all round, flat magenta background, no shadow."`

| Animation | Pose (start = end frame) | Notes |
|---|---|---|
| idle, talk | the base (three-quarter, facing right) | idle needs the mouth closed |
| walk | full side view, profile facing right | left = mirrored by the engine |
| walkUp | back view, walking away | |
| walkDown | front view, facing the camera | |
| reach / custom | the base, or a pose for it | |

Master each chosen pose: `gen master --kind edit --id <id>-<pose>` keeps it with the others.

**Frame shape: portrait 9:16.** Video models price by seconds at a resolution tier, not by pixels, so the
shape decides how many pixels land on the character: at 480p a 16:9 frame gives a figure ~355 px tall,
9:16 ~620 px (style.md asks for 512 px frames). 9:16 still leaves room for a stride (the frame is ~0.75 of
the figure's height wide). Keep the figure ~75% of the height: video models bob and zoom a little, and a
cut-off head or boot ruins the frame. If a take fills more, pad it with its own background colour.

## 3. Each animation (image-to-video, then frames)
1. `npm run gen -- video --id <id>-<anim> --image <pose> --end <pose> --prompt art/prompts/animation/<id>-<anim>.txt --seconds 2`
   (default model in `providers.animation`; `--model <id>` for any in `videoModels`; ~$0.05 a clip).
   Prompt: static locked-off camera; the character [walks in place, as if on a treadmill, facing right /
   talks, only the head and mouth move / ...]; stays in the same spot and size, full figure always in frame;
   the flat magenta background stays flat and unchanged; smooth seamless loop. Describe only what's there.
   Collect: `npm run gen -- fetch` (job in `art/jobs/`).
2. `npm run img -- frames <video> art/takes/frames/<id>-<anim> --fps 12` (ffmpeg; falls back to the browser)
3. `npm run img -- check-frames art/takes/frames/<id>-<anim>`: background at worst under ~99% or size
   varying over ~5% means a redo (or another model); leg motion under ~6 means it didn't walk.
4. `npm run img -- key-frames art/takes/frames/<id>-<anim>` (magenta out)
5. Walks and loops: `npm run img -- loop <dir> --min 8 --max 16` -> the cleanest short range (a walk
   cycle is two steps, ~10-14 frames at 12 fps; without --max it may pick the whole clip).
6. `npm run img -- sheet <dir> public/assets/characters/<id>/<anim>.png --from A --to B`
   (crops to the character, quantises when invisible, prints the AnimDef with `feetY`).
7. Paste the AnimDef into `characters.ts` under `animations`. Walk `frameRate` so feet don't slide:
   foot pixels per frame x frameRate x scale = walkSpeed. Measure the planted foot (its x along the bottom
   rows, frame to frame): AI in-place walks shuffle (~10 px/frame), so either accept some slide or ask for
   "long, purposeful strides" and compare with check-frames' leg motion.
8. Size: set the character's `scale` so it stands the right height on screen, and a sheet's own `scale`
   when its figure is taller/shorter than the walk's (compare head-to-feet heights).

Which model: see the bake-off in `docs/providers.md` (MiniMax H3 turbo, the default, made Pip's approved
walk; the cheapest ones only fidgeted; Wan turbo shuffled). Trying a new model: add a `videoModels` profile and a cost, then compare with check-frames.

## Rules (from earlier games)
- Idles and talks three-quarter, never straight on; an idle's pose has the mouth closed.
- Every sheet of one character: same feet line and size (compare head-to-feet height; set a sheet's own
  `scale` if it was drawn bigger). Watch for the model zooming during a clip.
- Ask the user to watch the result in the game (`npm run dev`) rather than judging frames yourself.
- Record the prompts, pose files and dates in the character's design file.
