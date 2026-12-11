# Puzzles

> The dependency chart: each puzzle's inputs and what it unlocks. The pnc-puzzle skill keeps this,
> the data and src/game/walkthrough.ts in step. `npm run validate` catches flags nothing sets and
> items nothing gives.

```mermaid
graph TD
  rake[Pick up rake] --> longrake[Combine rake + broom handle]
  gnome[Ask the gnome about the pond] --> longrake
  longrake --> key[Fish the key out of the pond]
  key --> door[Unlock the shed]
  door --> lantern[Take the lantern: THE END]
```

## Puzzles
### The shed key (sample)
- **Goal:** open the shed. **Solution:** rake + gnome's broom handle = long rake; use on pond; key on door.
- **Hints in the game:** pond look ("Something glints"), rake on pond ("too short"), the gnome.
- **Flags:** gotHandle, gotKey, shedUnlocked.
- **Fishing the key** plays the scene clip `fish-key` (Pip rakes the pond, pockets the key; 2026-12-11).
