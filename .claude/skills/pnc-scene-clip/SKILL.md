---
name: pnc-scene-clip
description: Animate something happening in a room as a scene clip - snap a square of the running game, turn it into a video with a start (and end) frame, mask it to what moves, and play it over the painting from a hotspot or dialogue step. Use when the user wants a character to do an action in place (fish something out, climb, open, fall), a one-off event in a room, or anything that would look wrong as a separate character sprite.
---

# Scene clips (tested 2026-12-11: Pip fishing the key from the pond, ~$0.24 a take)

A character's sprite sheets can walk and talk, but an action that touches the room (raking a pond, pulling a
lever, climbing a ladder) looks far better made from the room itself: snap a square of the game with the
character standing there, animate that square, and play only the moving part over the painting. While it
plays, the player (and anyone in `hide`) is hidden and the clip draws them.

## 1. Snap the square
```
npm run snap -- --room <room> --spot <spot> --id <clip-id> [--aspect 16:9] [--center x,y] [--size 768] \
  [--flags f1,f2] [--items a,b] [--hide prop-or-person] [--face left]
```
- Set the game state the moment really has (flags, the bag, props already taken: `--hide`). Anything in the
  square that isn't there at that moment ends up in the video.
- The box: choose it for the action. Centred on the player (the default) with room all round for whatever
  they swing or reach: a long rake, a ladder, a throw = `--aspect 16:9` (1366x768); an action that stays
  close to them = square (768). Anything that leaves the box is cut off (`img scene-clip` warns). The first
  pond take was a square centred on the pond: the rake ran off its left edge. `--center x,y` (room
  coordinates) only when the action is away from the player.
- Writes `art/takes/clips/<id>/start.png`, `empty.png` (no player: their outline goes into the mask) and
  `snap.json`. Look at start.png once (small) before spending.

## 2. The end frame
- Ends as it began (the player is back where they stood; an item went into the bag): use start.png as both.
- Ends differently (a door open, a vase broken): an NB3 edit of start.png is the end frame
  (`npm run gen -- image --kind edit --id <clip-id>-end --ref art/takes/clips/<id>/start.png --prompt "..."`,
  then resize it to the snap size), and the room must show
  that state afterwards (a prop or a flag-swapped background), or the clip's last frame jumps.

## 3. The video (MiniMax H3 turbo, the default animation model)
Write `art/prompts/animation/<room>-<clip-id>.txt`: static locked-off camera, the room stays exactly as
painted, only <who> and <what> move; then the action in order, ending in the end frame's pose. Name what
the character uses ("a long wooden garden rake"). Then:
```
npm run gen -- video --id <room>-<clip-id> --image art/takes/clips/<id>/start.png --end <end.png> \
  --prompt art/prompts/animation/<room>-<clip-id>.txt --seconds 6 --set resolution=768P
npm run gen -- fetch <job-id>
```
6 s at 768P = ~$0.24 (`--dry-run` first), square or 16:9.
**When the action uses an item the game already has a picture of** (the long rake, the key): add it as a
subject reference so the video draws it right. `--model minimax/h3-max/reference-to-video --ref <item
master> [--ref ...]` keeps the start and end frames and adds the pictures; the prompt calls them "Image 1",
"Image 2" in --ref order. About twice the turbo price (~$0.48 for 6 s at 768P; 2026-12-12). An action needs 5-6 s; 2 s is for loops.
MiniMax crops to its own aspect (a 1366x768 snap came back 1344x768, 11 px off each side): `img scene-clip`
puts it back, so don't resize the snap to match.

## 4. Cut it out
```
npm run img -- scene-clip art/takes/animation/<room>-<clip-id>/<take>.mp4 --snap art/takes/clips/<id> \
  --out public/assets/clips/<room>/<id> [--scale 1] [--threshold 40] [--grow 3] [--edge 12] [--webp near|lossless|90] [--no-colour] [--mask] [--from N --to N]
```
It puts each frame back where the model cropped it from, lines every frame up (they wobble), undoes the model's exposure drift (one uniform shift per frame) (MiniMax darkened by
~5 levels per channel), keeps only what moved (8 px cells, grown and feathered) plus the player's outline,
crops every frame to ONE rectangle around everything that moves (opaque; only its outer `--edge` px fade
into the painting), packs them into WebP atlas pages (`<id>.json` + `<id>-0.webp`...)
and prints the room's `clips` entry. Look at `art/takes/clips/<id>/preview.jpg` (six frames over
the painting) and `preview-mask.png` if the area is bigger than expected (a swung rake sweeps a big arc:
that's real). Too much shimmer: raise `--threshold`. Edges of the motion cut off: raise `--grow`.
Full resolution (the default, `--scale 1`): the snap is 1:1 with the game, so the clip is as sharp as the
painting; scaling it down showed (2026-12-11: "looked lower res"). An opaque rectangle, not a per-pixel
mask: the mask left speckles and halos where video and painting disagreed (`--mask` still makes one,
trimmed per frame, for a sweep too wide for a rectangle). Pond clip: 646x562 x 78 frames = 109 MB of
memory (garden ~142 MB, limit 500), 14.5 MB download as near-lossless WebP (the default: invisible,
mean error 0.8). Lossy WebP (`--webp 90`, 4.8 MB) looked soft and colour-bled next to the video: it keeps
colour at half resolution and smooths painted texture. Lossless: ~21 MB. Over 150 MB the
validator warns: `--fps 10` or `--from/--to` before `--scale` (the room entry it prints carries the matching
`frameRate`). The reference-made pond clip swept wider (830x634): 161 MB at 12 fps, 137 MB at 10.

`--snap` is where the video's frames get decoded: point it at `art/takes/clips/<id>` (copy the master snap there
to remake a clip), never at the masters folder.
Keep the snap and the chosen video: `art/masters/clips/<id>/` (start.png, empty.png, snap.json, video.mp4),
and add a row to design/continuity.md.

## 5. Wire it in
```ts
clips: { '<id>': { atlas: 'clips/<room>/<id>.json', frames, frameRate: 12, x, y } },
// in a hotspot's steps (the player walks to the spot first, so stand them where the snap did):
{ clip: '<id>' },                     // plays it and waits; hides the player meanwhile
{ clip: '<id>', hiding: ['gnome'] },  // also hide people/props the clip covers
```
Use the same `walkTo` spot as the snap, so the player stands exactly where the clip's first frame has them.
Then `npm run snap -- --id <id> --check` plays it in the game and saves `check.jpg` (six moments: position,
seams, colour), and the usual checks (pnc-playtest). Pond example: `src/game/rooms/garden.ts`.

## Lessons
- A clip whose whole box is masked: the video moved or was cropped (look at the "Lined up" line; a
  difference over ~25 = not lined up).
- A sprite clip of a character with a rake, placed by the pond, never lines up; the room snap does.
- Video models drift the exposure over a clip: a single colour offset is not enough (corrected per frame).
- Compare cell averages, not pixels, or compression shimmer masks the whole square.
- The clip has the character as they were drawn when snapped. Re-cropping their sheets later moved Pip
  5 px (feet centring): the spot was nudged (by-pond 1180 -> 1185) rather than remaking the video.
- Everything inside the clip's rectangle is baked in: a placeholder character there (the gnome) meant
  re-making the clip once he had art (~$0.24). Make clips after the characters in the box have art.
- The oak (a `front` prop) still draws over the clip: clips sit just under `front`.
