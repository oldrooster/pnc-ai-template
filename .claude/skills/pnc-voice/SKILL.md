---
name: pnc-voice
description: Choose character voices and record spoken lines in chunks (with delivery tags), by API or through the ElevenLabs MCP, then install them into the voice manifest. Use when the user asks for voices, voice acting, recording lines, or a character's voice.
---

# Voices

A recording is found by who says it and its exact words. Changing a line's text drops its recording
(it shows up in the next `chunks` run). Read the character's `design/characters/<id>.md` first.

## The script (any TTS, a voice actor, or later)
`npm run voice -- script` writes every spoken line to `art/voice/script.{json,csv,md}`: id, who, voice,
text, where it's used, whether it's recorded, and `file` (where its recording goes). The `.md` is grouped
by character for reading aloud or pasting into a TTS tool. Recordings made anywhere: name each file by its
line id (`pip-1a2b3c4d.wav`; any audio format) and `npm run voice -- import-dir <folder>`: trimmed,
levelled and added to the manifest. A reworded line gets a new id (re-run `script`). No voices yet for
the sample game (2026-12-12: too costly for now); the script keeps the lines ready.

## Choosing a voice
- `npm run gen -- voices` lists the account's voices. Pick one matching the character file's Voice notes,
  or design one (ElevenLabs MCP `creative_design_voice` + `creative_save_designed_voice`).
- Put the id on the character (`voice`, optional `voiceSpeed`) in `characters.ts`; the narrator's in
  `game.config.json` `audio.narratorVoice`. Note the choice and why in the character file.

## Recording
1. `npm run voice -- status` then `npm run voice -- chunks [--who a,b] [--where "room garden"]`
   -> `art/voice/chunks/cNN.json` (20 lines each).
2. Edit each line's `spoken` (never `text`) with delivery tags for the moment: `[whispers]`, `[nervous]`,
   `[pause]`, `[sighs]`, `[laughs]`... Read the personality first. Tags add ~15-20% cost.
3. Record: `npm run voice -- record c01` (asks to confirm the cost; then `--yes`). One take per line.
   **Or via the ElevenLabs MCP**: `creative_generate_speech` per line (`prompt` = `spoken`, the line's
   `voice`, `generations_count` 1, all lines on one `flow_id`), poll `creative_get_flow_run_status` once
   for all session ids, write the `content_url`s in order to `art/voice/urls/cNN.txt`, then
   `npm run voice -- import c01 art/voice/urls/cNN.txt`.
4. Chunks are independent: any order, any session. Done ones are kept in `art/voice/done/`.
5. `npm run voice -- prune` after big rewrites.
