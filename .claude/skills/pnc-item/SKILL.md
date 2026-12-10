---
name: pnc-item
description: Make inventory item icons (144x144, transparent, outlined) and add the items to the game data. Use when an item needs its picture or a new item is added.
---

# Items

Read `design/style.md` and the existing items in `src/game/items.ts` (match their look).

1. Prompt per item: "[the item, materials, colours], alone, centred, lit from above, on a plain white
   background, [game's style words]". Several at once in one batch file
   (`[{ "kind": "item", "id": "key", "prompt": "..." }, ...]`): `npm run gen -- batch --jobs <file>`.
2. Choose takes, `npm run gen -- master --kind item --id <id>`, then
   `npm run img -- item art/masters/item/<id>.png public/assets/items/<id>.png` (`--clear-white` when the
   item has no white of its own, to clear white trapped inside it; `--no-outline` to skip the outline).
3. If an item also appears in a room painting and doesn't match, cut it from the room instead
   (pnc-prop method A) and run `img item` on that.
4. Data: `items.ts` entry (`icon: 'items/<id>.png'`, name, look). `npm run validate`.
