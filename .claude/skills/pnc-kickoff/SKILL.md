---
name: pnc-kickoff
description: Start a new point-and-click game from this template. Interviews the user about premise, tone, art style, resolution and structure, fills the design bible (design/), sets game.config.json, and removes the sample game. Use when the user says they want to start/begin/set up a new game, or the repo still contains the sample ("The Shed at the End of the Garden").
---

# Kick off a new game

1. **Interview** with AskUserQuestion, in rounds of up to 4 questions. Cover: premise and tone; the player
   character; acts/chapters and rough size (rooms, puzzles); art style (painted hi-res vs pixel art,
   resolution, palette, mood); target devices (iPad? phone?); audio style (music genre, voices yes/no,
   accent); languages; puzzle difficulty and hint style. Recommend a default for each.
2. **Write the bible** (short, decisions dated): `design/game.md`, `design/style.md` (fill the style prompt
   between the markers: describe qualities, never name another game or artist), `design/characters/<id>.md`
   for the player (from `_template.md`), `design/puzzles.md` and `design/rooms/map.md` (Mermaid).
3. **Config** `game.config.json`: `id`, `title`, `saveKeyPrefix`, `resolution`, `pixelArt` (+ `art.pixel`
   for pixel games: base size and palette), `locales`, providers if the user chose others.
   Resolution trade-off: 1280x720 halves texture memory (good for iPad) but looks soft on retina screens;
   1920x1080 is the default. Either way, backgrounds are generated at 2K (the master repairs are cropped from).
4. **Remove the sample** ("The Shed at the End of the Garden": the template's proof-of-concept game, used
   to test the skills; none of it belongs to a new game):
   - Code: delete `src/game/rooms/{garden,shed}.*`, `src/game/dialogue/gnome.ts`; reset `rooms/index.ts`,
     `dialogue/index.ts`, `characters.ts` (just the player), `items.ts` (no items, no combinations),
     `walkthrough.ts`, `src/game/index.ts` (player, startRoom).
   - Art (the template ships none of its own: everything here is the sample's):
     `rm -rf public/assets/* art/masters art/takes art/prompts art/jobs art/jobs-in art/ledger.jsonl && echo '{}' > art/manifest.json`
   - Design: remove `design/characters/pip.md`, the sample puzzle in `puzzles.md`, the sample room in
     `rooms/map.md`, the sample rows and details in `continuity.md` (keep the headings).
   Then add the first room with the **pnc-room** skill (it can be placeholder-only).
5. **Check**: `npm run typecheck && npm run validate && npm test`. Run `npm run doctor` and tell the user
   what's missing (keys go in `.env`; never ask for them in chat).
6. Next steps to offer: the style reference (**pnc-style**), then rooms, characters, puzzles.
