---
name: pnc-playtest
description: Check the game works - type check, data validation, the scripted walkthrough in headless Chrome, every room's memory, and screenshots only when needed. Use after any change to game data or engine code, before committing or deploying, or when the user reports something broken.
---

# Playtest

Cheapest first; stop at the first failure and fix it.

1. `npm run typecheck`
2. `npm run validate` (text only, instant). `-- --art` lists art still placeholder.
3. `npm test` plays `src/game/walkthrough.ts` start to finish (headless, instant speech). On FAIL, the line
   says which step and the state; fix the data or the walkthrough.
4. `npm test -- --rooms` opens every room and checks texture memory against `memory.maxTextureMB`.
5. Only if something looks wrong or the user asks: `npm test -- --shots` / `-- --rooms --shots` and read
   just the screenshot needed from `tools/test/shots/` (images cost tokens).

For the user to play: `npm run dev` (on the LAN too, for an iPad), `?debug` for the overlay (D), teleport
(T), items (I), flags (F) and the geometry editor (E). In the console, `__pnc` drives the game
(`__pnc.interact('rake')`, `__pnc.state`).

Engine change? Add a step to the walkthrough that exercises it.
