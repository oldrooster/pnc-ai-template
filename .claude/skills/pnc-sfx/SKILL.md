---
name: pnc-sfx
description: Make sound effects (doors, footsteps, pickups, ambience loops) and hook them into the game. Use when the user asks for sound effects or ambience, or a `sound` step names a file that doesn't exist yet (npm run validate -- --art lists them).
---

# Sound effects

1. `npm run validate -- --art | grep sfx/` lists the effects the data names but lacks.
2. For each: a short concrete prompt (material, action, space: "a heavy wooden shed door creaking open
   slowly, small room"). **Always set the length.**
   `npm run gen -- sfx --id door-creak --prompt "..." --seconds 1.5` (`--loop` for ambience, ~10-20 s).
3. One take: use it (the user asks for a redo if they don't like it).
4. `npm run audio -- sfx art/takes/sfx/<id>/<file>.mp3 door/creak` -> `public/assets/sfx/door/creak.mp3`
   (silence trimmed, loudness evened). Steps use `{ sound: 'door/creak.mp3' }`, rooms `ambience: 'ambience/birds.mp3'`.
5. With the ElevenLabs MCP instead of the API: generate there with the duration set, download into
   `art/takes/sfx/<id>/`, then step 4.
