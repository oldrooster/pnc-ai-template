---
name: pnc-dialogue
description: Write or edit character dialogue - conversation trees, room lines, look/use responses - in the characters' voices, following the game's hint and choice rules. Use when the user asks for dialogue, conversations, lines, jokes, or responses for hotspots.
---

# Dialogue

Read first: the speaker's `design/characters/<id>.md` (personality, how they talk), `design/game.md`
(tone, key decisions), the puzzle in `design/puzzles.md` it serves. Data shape: `docs/engine.md`
(Dialogue) and `src/engine/types.ts` (`Dialogue`, `Choice`).

Rules:
- **Hints are subtle**: never name the answer; give the pieces. Useful information goes in a line the
  player can find again (a repeatable choice, a look description).
- **Never more than four choices visible.** Group extras under `{ text: 'Ask about...', silent: true }`
  with a silent `Back`. Use `once: true` for one-off questions, conditions for ones that appear later.
- Every look/use the player might try deserves a line in character, not a fallback. Vary them.
- Lines are short (one breath; ~15 words). Each joke once.
- Speech text is also the voice key: after recording, rewording loses the recording (say so if a recorded
  line changes).

Patterns (worked example: `src/game/dialogue/gnome.ts`, its header lists them):
- Greeting by progress: a `oneOf` (first meeting, later milestones, else an `anyOf` of small variations).
- The hint: a repeatable choice that gives the pieces (where, when, how deep), never the method.
- Gate the help on the player having hit the problem: set a flag where they try and fail (`triedRake` on
  rake-on-pond) and show the helping choice only `if` it. Seed the helpful thing earlier in small talk.
- Two choices on `unless: X` / `if: X` take turns in one slot (the second appears once the first's node sets X).
- Items on a person: a line each in the room's `characters[].uses`; their `look` can change with progress.

After writing: `npm run validate` (unknown nodes, speakers, too many choices: it tries every combination
of the flags the choices use; `--lines` lists hotspot looks/uses left to the random fallbacks), add the conversation's
steps to `src/game/walkthrough.ts` if it's on the critical path, `npm test`. If the game has other
locales, `npm run strings` and translate the new empties. Then `npm run voice -- script` so the voice script
(art/voice/script.*, for any TTS) has the new lines.
