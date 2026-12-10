---
name: pnc-style
description: Create or change the game's visual style - the style prompt in design/style.md and the approved style reference image (art/masters/style/reference.png) that every other picture is matched to. Use before making the first background or character, or when the user wants to change the look.
---

# The style reference

Read `design/style.md` first. Every image `npm run gen` makes gets the style prompt appended and this
reference attached first, so it's the most important picture in the game.

1. Write 2-4 short candidate scenes typical of the game (e.g. its first room), each in the style prompt.
2. Generate drafts cheaply: `npm run gen -- image --kind draft --id style-a --prompt "<scene>" --no-style-ref --now --n 2`
   (one command per candidate; it may stop with NEEDS CONFIRMATION: show the plan and cost, ask, add `--yes`).
3. Show the takes (paths in `art/takes/draft/`). Read the images only if the user wants your opinion;
   they cost tokens. Iterate on the prompt from the user's feedback, then make the winner at full quality:
   `--kind background --no-style-ref` (batch: `npm run gen -- fetch` later).
4. Approve: `npm run gen -- master --kind background --id <id> --take <file>` then copy the master to
   `art/masters/style/reference.png`.
5. Update `design/style.md` (the prompt as it finally worked, the reference, the date) and
   `design/continuity.md` (approved pictures).
