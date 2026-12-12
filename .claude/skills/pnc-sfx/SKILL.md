---
name: pnc-sfx
description: Make sound effects (doors, footsteps, pickups, ambience loops) and hook them into the game. Use when the user asks for sound effects or ambience, or a `sound` step names a file that doesn't exist yet (npm run validate -- --art lists them).
---

# Sound effects

Default (2026-12-12): Stable Audio 3 **Medium** on the user's own server (`providers.sfx` = `local` /
`medium`, address in `local.url`; API notes at `<url>/llms.txt`). Free, but an old CPU: a clip takes
minutes and the server runs one job at a time, so run gen in the background and never resend a slow job
(it polls). `npm run doctor` checks the server answers. Cloud fallback: `--provider fal --model <id>` with
any model in `audioModels` (bake-off: docs/providers.md).

1. `npm run validate -- --art | grep sfx/` lists the effects the data names but lacks.
2. For each: a short concrete prompt describing the sound itself (source, action, space, texture: "a heavy
   wooden shed door creaking open slowly, small room"), not its use. **Always set the length.**
   `npm run gen -- sfx --id door-creak --prompt "..." --seconds 1.5` (`--loop` for ambience, ~10-20 s;
   one-shots get no end padding, so they decay inside their length).
3. One take: use it (the user asks for a redo if they don't like it). `--n 5` only when the user asks for
   variations to choose from.
4. `npm run audio -- sfx art/takes/sfx/<id>/<file> door/creak` -> `public/assets/sfx/door/creak.mp3`
   (silence trimmed, loudness evened). Steps use `{ sound: 'door/creak.mp3' }`, rooms `ambience: 'ambience/birds.mp3'`.
5. Record the choice in `design/style.md` (Sound style), dated.
