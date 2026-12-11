# Point-and-click game (from pnc-ai-template)

A 2D point-and-click adventure for the browser: Phaser 4 + TypeScript + Vite, data-driven, with AI-made
art and audio. Desktop and touch (iPad). This file stays short: details load on demand from the skills
(`.claude/skills/pnc-*`) and docs.

## Where things are
- `src/engine/`: the generic engine. **`src/engine/types.ts` is the data contract.** `docs/engine.md` explains it.
- `src/game/`: this game's data (rooms + `.geo.json` geometry, characters, items, dialogue, walkthrough).
- `design/`: the game bible, small files (`design/README.md` says which to read for what).
- `game.config.json`: resolution, pixel art, which provider/model makes each asset kind, costs, budget.
- `art/`: prompts, approved masters (Git LFS), manifest, cost ledger, jobs in flight. Takes are gitignored.
- `tools/`: CLIs run with `npm run <gen|img|snap|audio|voice|strings|validate|test|doctor>`; each prints its usage with no arguments.
- `docs/lessons.md`: Phaser 4 gotchas, iPad memory, image-model lessons. `docs/plan.md`: what's next.

## Always
- After changing data or engine code: `npm run typecheck && npm run validate && npm test` (pnc-playtest).
- Spending money: `npm run gen`/`voice record` stop with NEEDS CONFIRMATION over the budget: show the
  user the plan and cost, ask, then rerun with `--yes`. `--dry-run` shows the cost without sending.
- Leave work in flight findable: batch/video jobs live in `art/jobs/` (`npm run gen -- jobs`, `fetch`).
- Don't read generated images unless needed (they cost tokens): ask the user to look, or read one file.
- Keep engine files small and commented; new optional features go in `src/engine/modules/` (one file each).

## The user's rules
- Commit only when asked.
- Never ask for or accept API keys in chat: they go in `.env`.
- Sound effects and voice lines: one take; redo only when asked. Always set an SFX's length.
- Hints are subtle: characters never name a puzzle's answer. Never more than four dialogue choices at once.
- Decisions go in the design file they belong to, dated.
