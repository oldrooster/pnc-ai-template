---
name: pnc-character
description: Design a character and make their sprite sheets (idle, walk, walkUp, walkDown, talk, custom clips) through image generation, image-to-video and frame extraction, then wire them into characters.ts. Use when a character needs art or a new animation.
---

# Characters and sprite sheets

Read `design/characters/<id>.md` (create from `_template.md` if missing: personality first), `design/style.md`.

## 0. Choose the background (key) colour, before the first prompt
Every picture of a character is painted on one flat colour that is then cut out, so it must be a colour
the character never wears. Decide it from the character's description (their prompt), once, and use it
for every picture of them:
| Key | Use when the character... |
|---|---|
| **magenta #ff00ff** (default) | has no pink, purple or magenta (Pip: yellow, red, cream, navy, green) |
| **green #00ff00** | has pink, purple, magenta, violet or lilac anywhere (hair, clothes, a flower, a nose) |
| **blue #0000ff** | has a lot of green (a frog, a goblin, a green coat), or both pink/purple and green |
Never a key the character wears plenty of; if they have all three, the one they have least of.
Small touches count (a pink nose, a purple button lose their colour or turn see-through), and so does
anything the prompt leaves to the model ("colourful", "a bunch of flowers"): name its colours. Write the
choice and why in the character's design file, and put the key's name and hex in every prompt of theirs
(base, poses, animation: "a completely flat, even green (#00ff00) background"). The img tools find the
key themselves (border colour before keying, the edge halo after); `--key green` forces it.

## 1. The base picture
- Prompt (kept in the character file, reused exactly every time): full figure head to feet, [look],
  relaxed three-quarter view facing right, mouth closed, arms relaxed, centred, filling about three
  quarters of the height with clear space all round, on a flat [key] background (section 0), even lighting,
  no shadow. The player's approved picture is the style reference for every other character
  (`--ref art/masters/character/<player>.jpg`; the first character uses a room painting).
- `npm run gen -- image --kind character --id <id> --prompt art/prompts/character/<id>.txt --ref ... --aspect 9:16 --n 3`;
  choose (centred, whole figure, flat background, mouth closed); `gen master --kind character --id <id>`.

## 2. One pose per animation (edits of the base, same character)
Each animation starts and ends on its own pose. Make them all as edits of the master, never from scratch,
in ONE batch (`gen batch --jobs art/jobs-in/<id>-poses.json --n 2`: entries
`{ "kind": "edit", "id": "<id>-<pose>", "prompt": "art/prompts/edit/<id>-<pose>.txt", "refs": ["art/masters/character/<id>.jpg"], "aspect": "9:16" }`).
Prompt: "The same [child] as in the reference picture: exactly the same face, hair, clothes, colours,
proportions and painting style. Show [the pose]. Full figure from head to [feet], centred, about three
quarters of the height, clear space all round. On a completely flat, even [key, e.g. magenta (#ff00ff)] background,
even soft lighting, no shadow on the ground." Pip's four poses all came out on-model first time (2026-12-11).

| Animation | Pose (start = end frame) | Prompt's pose |
|---|---|---|
| idle, talk | `<id>-3q` | relaxed three-quarter view facing right, arms relaxed, mouth closed |
| walk | `<id>-side` | full side view, in profile, facing right (left = mirrored by the engine) |
| walkUp | `<id>-back` | from directly behind, the back of the head towards us |
| walkDown | `<id>-front` | from the front, facing us directly, mouth closed |
| reach / custom | `<id>-3q` or its own pose | |

Then for each chosen take: `gen master --kind edit --id <id>-<pose> --take <file>` and
`npm run img -- pad art/masters/edit/<id>-<pose>.jpg art/masters/character/<id>-<pose>-video-start.png`.
**Always pad**: the image model ignores "three quarters" (takes fill 84-88%), video models bob and zoom a
little, and padding every pose to the same 75% makes every sheet the same size (no per-sheet `scale`).

**Frame shape: portrait 9:16.** Video models price by seconds at a resolution tier, not by pixels, so the
shape decides how many pixels land on the character: at 480p, 16:9 gives a figure ~355 px tall, 9:16
~640 px. 9:16 still leaves room for a stride (the frame is ~0.75 of the figure's height wide).

## 3. Each animation (image-to-video, then frames)
1. `npm run gen -- video --id <id>-<anim> --image <pose-video-start> --end <pose-video-start> --prompt art/prompts/animation/<id>-<anim>.txt --seconds 2`
   (default model in `providers.animation`; `--model <id>` for any in `videoModels`; ~$0.05, ~20 s a
   clip). Same start and end frame = it loops. Prompt: static locked-off camera; the character [...]; stays
   in exactly the same spot and size, full figure always in frame; the flat [key] background stays
   perfectly flat, even and unchanged; smooth, seamless loop. Describe only what's there.
   - walks: "walks in place, as if on a treadmill, [facing right / seen from directly behind, away from
     us / facing us, towards us]: a steady, natural walking cycle with long purposeful strides, arms
     swinging gently".
   - idle: "stands still, breathing gently: the chest rises and falls slowly, one slow blink, a tiny shift
     of weight. Mouth closed, feet planted. Only these small movements".
   - talk: "talks: the mouth opens and closes as if speaking, small nods". MiniMax plays it up (Pip got
     two-handed gestures and a wink from "one small hand gesture"): for a calmer loop under long speech,
     say "hands stay still at the sides".
   Collect: `npm run gen -- fetch` (job in `art/jobs/`).
2. `npm run img -- frames <video> art/takes/frames/<id>-<anim> --fps 12` (ffmpeg; falls back to the browser)
3. `npm run img -- check-frames art/takes/frames/<id>-<anim>`. Redo (or another model) when the
   background at worst is under ~99% or the size varies over ~5%. Pip's good clips: walks size 2-3.4%,
   end vs start 0.9-8; idle/talk size 0.5-1%, end vs start under 1.1. Leg motion under ~6 means a walk
   didn't walk (idle/talk are meant to be low: 1-3). walkUp/walkDown's feet line moves ~4-5%: normal.
4. `npm run img -- key-frames art/takes/frames/<id>-<anim>` (the key colour out; it says which it found)
5. Loop: walks `npm run img -- loop <dir> --min 8 --max 16` (one cycle = two steps, ~12 frames at 12 fps;
   without --max it picks the whole clip). Idle/talk: the whole clip (`--min 18` finds frames 0..n-2).
6. `npm run img -- sheet <dir> public/assets/characters/<id>/<anim>.png --from A --to B --scale S`
   (crops to the character, prints the AnimDef with `feetY`). **--scale**: frames are ~650 px tall but the
   screen shows at most `character scale x nearScale x height` (Pip: ~380 px): oversized frames cost ~3x the
   memory. Use the same S for all of a character's sheets (Pip: 0.6, five sheets 25 MB instead of ~70).
   walkUp/walkDown: add `--feet median`. The stepping boot travels down the picture, and anchoring on its
   lowest point made Pip float up to 23 px and look 4-6% taller than idle (2026-12-11).
7. Paste the AnimDefs into `characters.ts` under `animations`; set the character's `scale` for its height
   on screen (divide by S). Walk `frameRate` so feet don't slide: foot pixels per frame x frameRate x
   scale = walkSpeed. Measure the planted foot's TOE edge (the front of its pixel run a few rows above
   feetY, over the frames it's down), not the foot's centre: the centre creeps forward as the heel lifts and
   under-reads. Pip: centre 13.8 px/frame -> walkSpeed 190 moonwalked; toe 18.5 -> 250 (2026-12-11).
   Wan's in-place walk shuffled (~10 px/frame), MiniMax strode (~22 px/frame, full-size frames).
8. Same height in every sheet: compare the head's average height above `feetY` with idle's (per frame:
   feetY minus the top opaque row) and set the sheet's own `scale` to idle / that (Pip's walkUp 0.984,
   walkDown 0.982). Otherwise switching idle -> walk makes the character pop bigger or smaller.
9. No halo: keying the background leaves edge pixels tinted (magenta: pink) (Pip: 70-84% of edge pixels, ~60
   levels, from video compression). `img sheet` despills a 3 px edge band itself; an older sheet or a
   cut-out: `npm run img -- defringe <png...>`. Despill only: borrowing colour from inside the figure
   painted over the dark ink outline (2026-12-11).
10. Same place in every sheet: the engine stands a character on the frame's centre, so `img sheet` pads
   each sheet's frames until the feet (the median centre of the bottom 40 rows) are at the centre. Each
   sheet is cropped to its own motion, so before this Pip's feet were 7 px right of centre in idle and
   1 px in talk: he slid ~6 px on every idle/talk switch (2026-12-11). An older sheet:
   `npm run img -- centre-feet <sheet> --frame WxH --frames N --feet feetY`, then its new frameWidth.
   Changing a character's sheets moves them a little: re-check any scene clip snapped with them
   (pnc-scene-clip) and nudge its spot so they stand where the clip has them.
11. Idle rests 3-7 s on its first frame between plays (engine default, 2026-12-11), so the idle clip should
   start and end on a calm, neutral pose. A fidgety character: `pause: [1, 3]`; a statue-still one:
   `pause: [6, 12]`; `pause: false` loops without rests.

A full set (4 poses x 2 takes + 5 clips) cost ~$0.35 for Pip. Which model: `docs/providers.md` (MiniMax H3
turbo, the default, made all of Pip's sheets; the cheapest ones only fidgeted; Wan turbo shuffled).
Trying a new model: add a `videoModels` profile and a cost, then compare with check-frames.

## Rules (from earlier games)
- Idles and talks three-quarter, never straight on; an idle's pose has the mouth closed.
- Every sheet of one character: same feet line and size (compare head-to-feet height; set a sheet's own
  `scale` if it was drawn bigger). Watch for the model zooming during a clip.
- Ask the user to watch the result in the game (`npm run dev`) rather than judging frames yourself.
- Record the prompts, pose files and dates in the character's design file.
