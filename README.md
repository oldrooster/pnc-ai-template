# Point & Click AI Template

A template for making point-and-click adventure games that run in the browser, built with
**Phaser 4 + TypeScript + Vite** and designed to be developed with **Claude Code**: art, sound and
voices are generated through pluggable AI providers, and project skills guide each step.

It includes a small playable sample, *The Shed at the End of the Garden*: two painted rooms, an animated
player and a gnome, a puzzle, a scene clip, looping music and sound effects. It was made with the skills
and tools here, and it's what they were tuned on. Anything without art yet is drawn as a placeholder, so a
new game is playable from the first room.

## Quick start
```sh
npm install
npx playwright install --only-shell chromium   # for npm test
cp .env.example .env                           # add the keys you'll use
npm run doctor                                 # what's missing (ffmpeg, git-lfs, keys...)
npm run dev                                    # play: http://localhost:5173  (?debug for tools)
npm test                                       # play the walkthrough headlessly
```
Start a new game: copy this repo (GitHub "Use this template"), open it in Claude Code and say
"start a new game" (the `pnc-kickoff` skill interviews you and removes the sample).

## Playing
Tap to walk / do the obvious thing · press and hold for the verb coin (Look, Use, Talk) · right-click to
look · bag bottom-left: drag items onto things or each other · "?" shows what's tappable · cog: save, load, options (volumes, text size, game speed).

## Making a game with Claude
| Ask for... | Skill |
|---|---|
| a new game | pnc-kickoff, pnc-style |
| a room, exit or layout | pnc-room, then pnc-background |
| foreground trees/rocks, props | pnc-prop |
| items | pnc-item |
| a character or animation | pnc-character |
| a character doing something in a room (fishing, climbing, opening) | pnc-scene-clip |
| dialogue | pnc-dialogue |
| a puzzle | pnc-puzzle |
| sound effects / music / voices | pnc-sfx / pnc-music / pnc-voice |
| "check it works" | pnc-playtest |

## What the pipeline makes, and roughly what it costs
| Asset | How | Cost (2026-12) |
|---|---|---|
| Room painting | Gemini Nano Banana 3 from a layout guide, in batch; split into a background and cut-out props | ~$0.03 a take |
| Character | a base picture, then idle / talk / walks by image-to-video (MiniMax H3 turbo) cut into sprite sheets | ~$0.35 a full set |
| Scene clip | a snap of the running game animated by image-to-video (optionally with item pictures as references), played over the room | ~$0.24 a take, ~$0.48 with references |
| Item and UI icons | several drawn in one Gemini picture and cut out (`img split`), or cut from a room's painted prop for free | ~$0.05 a set of six |
| Music | Lyria 3 Pro on fal, two minutes; `npm run audio -- music` finds a loop on the beat | $0.08 a track |
| Sound effects | fal (eight models compared) or a self-hosted Stable Audio 3 server (`local` provider) | ~$0.01, or free |
| Voices | any TTS: `npm run voice -- script` exports every line; ElevenLabs by API built in | per character |

## Debug (`?debug`)
D overlay · T teleport · I items · F flags · **E geometry editor** (walk areas, hotspots, spots,
perspective; saves to the room's `.geo.json` on the dev server).

## Providers
Gemini (images, batch at half price), fal.ai (image-to-video, music, sound effects, background removal: any
model by id, with a small per-model profile in `game.config.json`), ElevenLabs (voices), and `local` (a
self-hosted Stable Audio 3 server for sound effects and music, no key). Choose per asset kind in
`game.config.json`; add others in `tools/gen/providers/`. `docs/providers.md` has the bake-offs behind each
default. Every paid request is logged with an estimated cost in `art/ledger.jsonl` (`npm run gen -- cost`);
requests over the budget ask first, and `--dry-run` shows the cost without sending.

## Deploy
`npm run build` makes a static `dist/` (relative paths: any host or folder). Or `scripts/deploy.sh`
builds a Docker/nginx image and pushes it to `DEPLOY_IMAGE` from `.env`.

## Requirements
Node 20+, ffmpeg (music loops, sound processing, video frames), git-lfs (assets). `npm run doctor` checks
these, the keys your providers need, and that a `local` audio server answers.

## Docs
`docs/engine.md` (the data contract, in prose) · `docs/providers.md` (models, prices, bake-offs) ·
`docs/lessons.md` (Phaser 4, iPad memory, image and sound lessons) · `docs/plan.md` (what's next) ·
`design/` (the game bible).
