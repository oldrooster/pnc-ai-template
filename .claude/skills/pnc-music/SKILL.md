---
name: pnc-music
description: Make looping background music tracks for rooms or characters and hook them in. Use when the user asks for music or a room's `music` file is missing.
---

# Music

Read `design/style.md` (Sound style). One track per part of the world, not per room.

1. Prompt: genre, mood, instruments, tempo. Ask for **steady energy, no intro, no build, no ending**
   (it loops). Never name artists or games.
2. `npm run gen -- music --id <name> --prompt "..." [--seconds 60]` (slow: minutes; costs more than
   anything else, so it always confirms first).
3. `npm run audio -- music art/takes/music/<name>/<file>.mp3 <name>` trims the fade-out (generated tracks
   fade at the end), evens the loudness, saves `public/assets/music/<name>.mp3`.
4. Rooms: `music: '<name>.mp3'`. Rooms sharing a track carry it on without restarting.
5. Record the prompt and track in `design/style.md` (Sound style).
