# Puzzles

> The dependency chart: each puzzle's inputs and what it unlocks. The pnc-puzzle skill keeps this,
> the data and src/game/walkthrough.ts in step. `npm run validate` catches flags nothing sets and
> items nothing gives.

```mermaid
graph TD
  rake[Pick up rake] --> tried[Try the rake on the pond: too short]
  tried --> gnome[Tell the gnome the rake won't reach: broom handle]
  rake --> longrake[Combine rake + broom handle]
  gnome --> longrake
  longrake --> key[Fish the key out of the pond]
  key --> door[Unlock the shed]
  door --> lantern[Take the lantern: THE END]
```

## Puzzles
### The shed key (sample)
- **Goal:** open the shed. **Solution:** rake + gnome's broom handle = long rake; use on pond; key on door.
- **Hints in the game:** pond look ("Something glints"), rake on pond ("too short"), the gnome's repeatable
  pond hint (something shiny, last spring, the middle, deeper than your arm), his slugs story (they took his
  broom; he kept the handle).
- **The handle** comes only after the rake was tried on the pond: "My rake won't reach." appears then
  (2026-12-12). Before, the gnome named the answer ("Unless it's a very long rake"), against the hint rule.
- **Flags:** triedRake, gotHandle, gotKey, shedUnlocked (and metGnome, gnomeWho for the conversation).
- **Fishing the key** plays the scene clip `fish-key` (Pip rakes the pond, pockets the key; 2026-12-11; re-made 2026-12-12 so the rake and key match their icons).
