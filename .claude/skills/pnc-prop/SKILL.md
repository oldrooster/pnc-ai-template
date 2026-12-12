---
name: pnc-prop
description: Make a transparent prop or foreground cut-out layer for a room (trees at the screen edges, a boulder, a counter, a hedge, a painted pickup) so characters walk behind it, and place it in the room data. Use when the user wants foreground objects, depth layers, or any separate transparent picture placed in a room.
---

# Props and foreground layers

A room is a painting the player is in front of; props are transparent PNGs layered on it.
`layer: 'front'` = over everyone; a number = baseline y (people lower on screen pass in front);
`'back'` = just on the painting. `hotspot: '<id>'` hides a prop once that hotspot is gone (a painted
pickup vanishes when taken).

## A. Layers from the painting (best: matches perfectly, tested 2026-12-10)
Paint the room WITH its foreground things and painted pickups in it (pnc-background), then split it into
two pictures: the clean background, and ONE layer with every thing to cut out.
```
npm run gen -- layers --id <room> --image art/masters/background/<room>.jpg \
  --layer "props=the wheelbarrow and sack in the bottom left foreground, the hose hanging at the top, the lantern on the shelf"
npm run img -- layers art/takes/layers/<room>/<stamp> --room <room>
```
- Batch (half price, usually minutes): collect with `npm run gen -- fetch`, which writes the layer folder.
  `--now` = immediately at full price. Each layer is billed as an image: background + 1 layer = 2 images
  (~$0.05 at 2K batch) however many things are in it.
- Returns a clean background (things removed, behind painted in) + a full-canvas layer aligned to the pixel.
- `img layers` cuts the layer into its separate pieces (islands) and trims each, so nothing becomes a
  screen-sized texture. Depth per piece: one reaching the screen's bottom or top edge draws over everyone
  (`'front'`); others are depth-sorted by their bottom edge (people lower on screen pass in front). A piece
  over a room hotspot is linked to it (it vanishes with it: pickups) and named after it, so draw the
  hotspots first (pnc-room). It prints the `props` entries: rename generic ids (`props-2` -> `hose`).
- Exception: things that overlap in the picture come out as one piece. Ask for a second layer only then
  (e.g. "front=the crate in front" + "props=the cup behind it"); a layer named `front`/`foreground` is
  all `'front'`. `--whole` keeps a layer uncut.
- Name things precisely with their position. Never use the words "checkerboard", "white background" or
  "solid background" in prompts. Check the result once on a magenta backdrop (one contact sheet).

- A prop with things on it (a bench with pots, a shelf of jars) splits the same way: run `gen layers` on the
  prop's own picture (`--size 1K` if that's its size) with "bench=the bench itself, nothing on it" and
  "props=the pots, ...", then `img layers <dir> --room <room> --place x,y,width` (where the whole prop sits
  in the room; the room's background is left alone). Put the things after the prop in `props` so they draw
  on top; each becomes a pickup (`pickup: '<item>'` hotspot) and `img item` makes its icon from the piece.
  Tested 2026-12-10 on the sample shed bench (~$0.05).
- Pieces merged? `--grow 1` (less joining); still joined by a thin thread/cable: `--detach 3`.
- Things that touch or overlap in the picture come out as one piece: that's fine for things people walk
  behind; put pickups that must vanish separately in the props layer, apart from each other.
- Name things precisely with their position. Never use the words "checkerboard", "white background" or
  "solid background" in prompts. Check the result once on a magenta backdrop (one contact sheet).

## B. A single prop with real transparency
`npm run gen -- image --kind prop --id <id> --prompt ... --ref art/masters/background/<room>.jpg --no-style`
(providers.prop is Nano Banana 3 with `transparent: true`, batch: collect with `gen fetch`; batch several props
in one `gen batch` file to save waiting). Prompt: "..., an isolated subject. Painted in
exactly the style, palette and lighting of the reference picture...". Then `npm run img -- trim <take> <out>`,
scale it to the room (compare with a door's height) and place it by hand.

## Several small props or icons at once
Draw them in one picture (a spaced grid on transparency) and `npm run img -- split <take> <dir> --names a,b,c`:
one call instead of one each, and a matching set (pnc-item has the recipe; 2026-12-12).

## C. Fallback (models without alpha): magenta
Ask for the thing on flat magenta #ff00ff (green #00ff00 if it has pink/purple in it, blue #0000ff if it's
mostly green: pnc-character section 0; `img cutout` finds which), or edit the room with everything else flooded in it, then
`npm run img -- cutout <in> <out> [--room-width W] [--strict]`.

Then: `npm run validate && npm test -- --rooms --shots`, look at that one screenshot, record in
`design/continuity.md`. A prop people can interact with needs a hotspot polygon too.
