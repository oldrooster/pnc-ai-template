# Point & Click AI Template

A template for making point-and-click adventure games that run in the browser, built with
**Phaser 4 + TypeScript + Vite** and designed to be developed with **Claude Code**: art, sound and
voices are generated through pluggable AI providers, and project skills guide each step.

It includes a tiny playable sample (two rooms, a gnome and a puzzle) drawn entirely with placeholders.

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
look · bag bottom-left: drag items onto things or each other · "?" shows what's tappable · cog: save/load/options.

## Making a game with Claude
| Ask for... | Skill |
|---|---|
| a new game | pnc-kickoff, pnc-style |
| a room, exit or layout | pnc-room, then pnc-background |
| foreground trees/rocks, props | pnc-prop |
| items | pnc-item |
| a character or animation | pnc-character |
| dialogue | pnc-dialogue |
| a puzzle | pnc-puzzle |
| sound effects / music / voices | pnc-sfx / pnc-music / pnc-voice |
| "check it works" | pnc-playtest |

## Debug (`?debug`)
D overlay · T teleport · I items · F flags · **E geometry editor** (walk areas, hotspots, spots,
perspective; saves to the room's `.geo.json` on the dev server).

## Providers
Gemini (images, batch), fal.ai (images, image-to-video, background removal, audio), ElevenLabs (voice,
SFX, music). Choose per asset kind in `game.config.json`; add others in `tools/gen/providers/`
(`docs/providers.md`). Every request is logged with an estimated cost in `art/ledger.jsonl`
(`npm run gen -- cost`); requests over the budget ask first.

## Deploy
`npm run build` makes a static `dist/` (relative paths: any host or folder). Or `scripts/deploy.sh`
builds a Docker/nginx image and pushes it to `DEPLOY_IMAGE` from `.env`.

## Requirements
Node 20+, ffmpeg (audio, video frames), git-lfs (assets). `npm run doctor` checks.
