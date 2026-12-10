---
name: pnc-puzzle
description: Design or add a puzzle - dependency chart, items, flags, hotspot uses, combinations, hints - and keep design/puzzles.md, the data and the walkthrough in step. Use when the user asks for a puzzle, a lock-and-key, an obstacle, an item combination, or to change how something is solved.
---

# Puzzles

Read `design/puzzles.md` (the chart), `design/game.md` (difficulty, hint style), the rooms involved.

1. **Design with the user**: goal, what blocks it, the solution steps, where each piece is, how the game
   hints at it (look lines, failed attempts, a character). Fair: every step is something a player could
   reason out from what they've seen. Prefer puzzles that use the world's logic and the characters.
2. **Chart**: add the nodes and arrows to the Mermaid graph; a section with goal, solution, hints, flags.
3. **Wire it** (`docs/engine.md`): items in `items.ts`; pickups (`pickup`); item-on-thing (`uses` on the
   hotspot or room character, with `unless` so it can't repeat); combinations (`combinations`); flags
   (`set` / `if` / `unless`); failed-attempt lines that hint ("too short").
4. `npm run validate`: it fails on flags nothing sets and items nothing gives (unsolvable).
5. Add the solution to `src/game/walkthrough.ts` with `expect` checks, then `npm test`.
