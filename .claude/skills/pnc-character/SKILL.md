---
name: pnc-character
description: Design a character and make their sprite sheets (idle, walk, walkUp, walkDown, talk, custom clips) through image generation, image-to-video and frame extraction, then wire them into characters.ts. Use when a character needs art or a new animation.
---

# Characters and sprite sheets

Read `design/characters/<id>.md` (create from `_template.md` if missing: personality first), `design/style.md`.

## 1. The base picture
- Prompt (kept in the character file, reused exactly every time): full figure, [look], standing in a
  three-quarter view facing right, mouth closed, arms relaxed, on a flat magenta #ff00ff background, even
  lighting, no shadow. The player's approved picture is the style reference for every other character
  (`--ref art/masters/character/<player>.png`).
- `npm run gen -- image --kind character --id <id> --prompt ... --n 3`; choose; `gen master`.
- Also make a **side-on** pose (facing right) for walks, a **back** view for walkUp, **front** for walkDown,
  by editing the base: `--kind edit --ref art/masters/character/<id>.png` "the same character, ...".

## 2. Each animation (image-to-video, then frames)
1. `npm run gen -- video --id <id>-<anim> --image <pose.png> --end <pose.png> --prompt "<what moves>"`
   Prompt rules: static camera, the flat magenta background stays flat and unchanged, full figure always in
   frame, the character [walks in place / talks, only the head and mouth move / ...], loops seamlessly.
   Describe only what's in the clip. Same image as start and end makes it loop. Collect later:
   `npm run gen -- fetch` (job in `art/jobs/`).
2. `npm run img -- frames <video> art/takes/frames/<id>-<anim> --fps 12`
3. `npm run img -- key-frames art/takes/frames/<id>-<anim>` (magenta out)
4. Walks and loops: `npm run img -- loop <dir>` -> the cleanest frame range.
5. `npm run img -- sheet <dir> public/assets/characters/<id>/<anim>.png --from A --to B`
   (crops to the character, quantises when invisible, prints the AnimDef with `feetY`).
6. Paste the AnimDef into `characters.ts` under `animations`. Walk `frameRate` so feet don't slide:
   foot pixels per frame x frameRate x scale = walkSpeed.

## Rules (from earlier games)
- Idles and talks three-quarter, never straight on; an idle's pose has the mouth closed.
- Every sheet of one character: same feet line and size (compare head-to-feet height; set a sheet's own
  `scale` if it was drawn bigger). Watch for the model zooming during a clip.
- Ask the user to watch the result in the game (`npm run dev`) rather than judging frames yourself.
- Record the prompts, pose files and dates in the character's design file.
