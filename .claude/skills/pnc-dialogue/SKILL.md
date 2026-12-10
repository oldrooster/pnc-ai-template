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

After writing: `npm run validate` (unknown nodes, speakers, too many choices), add the conversation's
steps to `src/game/walkthrough.ts` if it's on the critical path, `npm test`. If the game has other
locales, `npm run strings` and translate the new empties.
