---
name: pnc-music
description: Make looping background music tracks for rooms or characters and hook them in. Use when the user asks for music or a room's `music` file is missing.
---

# Music

Read `design/style.md` (Sound style). One track per part of the world, not per room.

1. Prompt (`art/prompts/music/<name>.txt`): instrumental, genre, mood, instruments, an exact tempo
   ("90 BPM"). Ask for **a two-minute track built from repeating 4-bar phrases, steady energy, no intro,
   no build, no ending, no fade-out** (it loops) and no vocals: repeated phrases give the loop search
   matching points, and two minutes leaves a loop of a minute or more (a 40 s loop repeats too often).
   Never name artists or games.
2. `npm run gen -- music --id <name> --prompt art/prompts/music/<name>.txt [--seconds 120]` (the default length). The default
   is Lyria 3 Pro on fal ($0.08 a track; it takes the length from the prompt; chosen in the 2026-12-11
   bake-off, docs/providers.md). Any other fal model with an `audioModels` profile and a cost:
   `--provider fal --model <id>` (`--set k=v` for one of its fields). ElevenLabs: `--provider elevenlabs
   --model music_v1` (~$0.60 a minute).
3. `npm run audio -- music art/takes/music/<name>/<file> <name>`: finds the best loop INSIDE the track,
   on the beat: tempo from the onsets (refined over 16-beat lags), loops that start on a beat and last
   whole bars, scored on harmony (chroma) and tone 1 bar before and 2 after the two points, refined to the
   sample, half a beat of equal-power blend, one fixed gain. Saves `public/assets/music/<name>.mp3` and
   `art/takes/music/<name>/seam.mp3` (the last 6 s into the first 6 s): ask the user to listen to it.
   It prints the tempo (check it's the prompt's), bars, beats (must be a whole number: 59.97 is fine) and
   the match (lower is better; the garden: 2.9 for 15 bars, 6.1 for 16). `--bars N` forces a length;
   `--min` (default 60 s) the shortest loop it may pick; `--fade` = the old cut at the fade-out.
   History (2026-12-11): cutting at the fade jarred; matching only the sound gave loops of 51.18 and
   62.93 beats, which also jarred (the beat stumbled, the bar shifted); a one-beat tempo estimate was 1.5%
   off (89.1 for 90.0), enough to miss the beat by the end of a loop.
4. Rooms: `music: '<name>.mp3'`. Rooms sharing a track carry it on without restarting.
5. Record the prompt, the take, the loop points and the date in `design/style.md` (Sound style).
