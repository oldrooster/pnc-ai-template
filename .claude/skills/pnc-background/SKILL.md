---
name: pnc-background
description: Paint or repair a room's background with an image model - layout guide, prompt, style reference, batch generation, choosing a take, approving the master, making the game file, and re-measuring the room's geometry. Use when a room needs its painting, or a painting needs a fix (crop edit).
---

# Room backgrounds

Read: `design/style.md`, `design/continuity.md`, `design/rooms/<id>.md`, the room's `.ts`/`.geo.json`.

## A new painting
1. **Layout guide** (the composition is decided here, not by the model): draw a flat blocking picture at
   the game's resolution (or the room's `width`) with every hotspot, exit and walkable floor where the data
   has them. Quickest: open the room on `npm run dev` with `?debug` (placeholder shows the shapes) and
   screenshot it with `npm test -- --rooms --shots` (`tools/test/shots/room-<id>.png`), or draw an SVG and
   convert with sharp. Save it as `art/masters/guide/<id>.png`.
2. **Prompt** `art/prompts/background/<id>.txt`:
   > Using the attached references: Reference 1 provides the painting style, palette and lighting. Reference 2
   > provides the exact layout: keep every object in the same place and size. Paint [the room] from [angle],
   > slightly from above, matching the layout's perspective. [Floor and where it leads.] [Each side, left to
   > right.] Point-and-click adventure background, an empty scene.
   Describe what's there, never "no X". No people (they're sprites). Foreground things (edge trees, hedges,
   boulders) and pickups CAN be painted in: split them out afterwards as layers (pnc-prop, method A), which
   matches far better than painting them separately.
3. **Generate** (style prompt and reference are added automatically; the guide must be the LAST ref):
   `npm run gen -- image --kind background --id <id> --prompt art/prompts/background/<id>.txt --ref art/masters/guide/<id>.png --n 2`
   Batch: it prints a job; collect with `npm run gen -- fetch` (minutes to hours: run it in the background
   with a sleep loop, or tell the user to ask later; the job file is in `art/jobs/`).
4. **Choose** with the user (they look at `art/takes/background/<id>/`; look yourself only when asked).
   `npm run gen -- master --kind background --id <id> --take <file>`, then
   `npm run img -- bg art/masters/background/<id>.png --id <id> [--width W]`.
   For a room with foreground things or painted pickups: split it now into the background + one "props" layer holding every thing (pnc-prop, method A);
   `img layers` makes the background from the clean plate instead of `img bg`.
5. **Re-measure**: read the game-size background image ONCE and adjust `<id>.geo.json` (walk area, hotspot
   shapes, spots, scale) to the painting; the painting decides, not the guide. Remove `placeholder`.
6. `npm run validate && npm test`; update `design/continuity.md` (approved, date) and `design/rooms/<id>.md`.

## Repairs (a wrong detail, a sign, an added object)
Crop a **square** around the area from the master (sharp), send it as an `edit`
(`--kind edit --ref crop.png`), paste the result back into the master at the same place, remake the
game file with `img bg`. Every fix goes into the master first. If the cheap edit model gets it wrong,
redo on the better one (`--model gemini-3-pro-image`) instead of retrying.

## The title painting
The same pipeline, `--kind background --id title`, refs: a room master (same world) and the player's
master. Ask for the game's name lettered in ("exactly those words, spelled correctly, nothing else
written") across the top third, and a calm middle/lower middle for the menu; 2 takes, check the spelling.
`img bg ... --id title`, then move `public/assets/backgrounds/title.jpg` to `public/assets/ui/title.jpg`.
Screenshot the title screen once: if a button covers the focal point, set `titleMenuY` in
game.config.json (the sample: 0.72, below the shed; 2026-12-12).
