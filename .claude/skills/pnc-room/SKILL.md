---
name: pnc-room
description: Add a new room (or change one's layout) - its data file, geometry (walk area, hotspots, spots, perspective), exits in both rooms, map entry, and walkthrough checks. Works with placeholder art first; the painting comes from pnc-background. Use when the user asks for a new room, scene, location or exit.
---

# Add a room

Read: `docs/engine.md` (Room, Geometry), `design/rooms/map.md`, the neighbouring rooms' `.ts` files.
Copy the shape of `src/game/rooms/garden.ts` if it still exists.

1. **Plan with the user** (briefly): what's in the room, exits (which direction), people, items, which
   puzzle it serves (`design/puzzles.md`). Write `design/rooms/<id>.md`: contents left to right, exits,
   notes for the painting.
2. **Data**: `src/game/rooms/<id>.ts` (id = file name, kebab-case) and `<id>.geo.json`:
   - walk polygons on the floor; a `start` spot and one spot per exit arrival (`from-<room>`) and per
     thing that needs a standing place (`by-<thing>`), each inside the walk area, with `face`;
   - `scale`: character height ~ a head shorter than doors at the spot they use them; far small, near ~1;
   - a hotspot polygon per hotspot id. An exit up a path into the distance gets a tall shape (path plus
     whatever is above it), so it's easy to hit.
   - Before there's a painting, set `placeholder: { sky, ground, horizonY }` and props' `placeholder`.
3. Register in `src/game/rooms/index.ts`; add the exits in **both** rooms (`exit: { to, at: 'from-<room>' }`).
4. **Check**: `npm run validate` (fix every error), then add the room to `src/game/walkthrough.ts` where the
   story reaches it, and `npm test`. `npm test -- --rooms` for memory.
5. **Map**: add the node and labelled links to `design/rooms/map.md` (id in the label).
6. Offer the painting next (**pnc-background**), then shapes fine-tuned: after the painting exists, redraft
   the geo from it (read the image once) and tell the user they can fine-tune with `?debug` + E on `npm run dev`.
