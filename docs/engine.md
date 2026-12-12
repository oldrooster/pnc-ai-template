# Engine reference

The engine (`src/engine/`) is generic; a game is data in `src/game/` plus art in `public/assets/`.
**The types in `src/engine/types.ts` are the contract**: read them before writing data. This file is
the "how", with examples.

## Files
| File | What |
|---|---|
| `src/game/index.ts` | The game: player, start room, fallback lines, modules switched on |
| `src/game/rooms/<id>.ts` + `<id>.geo.json` | A room's logic, and its geometry (shapes, spots, perspective) |
| `src/game/characters.ts`, `items.ts`, `dialogue/<id>.ts` | People, items + combinations, conversations |
| `src/game/walkthrough.ts` | The game played start to finish (`npm test`) |
| `src/game/locales/<lang>.json` | Translations, keyed by the original text (`npm run strings`) |
| `game.config.json` | Resolution, pixel art, providers, costs, budget, memory limit |

## Interaction
- **Tap** a thing: walk there and do its default (`default`, else exit / pick up / look; people: talk).
- **Press and hold**: the verb coin (Look, Use or Pick up, Talk). **Right-click**: look.
- **Bag** (bottom left): tap an item to look; hold for Look/Use; drag onto the room to use it, onto another item to combine.
- **"?"**: outline everything tappable. **Cog**: save, load, options. Tap during speech: skip the line.

## A room
```ts
export const garden: Room = {
  id: 'garden', name: 'The Garden', background: 'backgrounds/garden.jpg', music: 'garden.mp3',
  hotspots: [
    { id: 'rake', name: 'rake', pickup: 'rake', look: 'A rake.' },                 // Use picks it up
    { id: 'door', name: 'door', exit: { to: 'shed', at: 'start' } },               // tap = leave
    { id: 'pond', name: 'pond', walkTo: 'by-pond',
      look: [{ unless: 'gotKey', steps: [{ say: 'A key!' }] }, { steps: [{ say: 'Frogs.' }] }], // branches
      uses: [{ item: 'long-rake', unless: 'gotKey', steps: [{ giveItem: 'key' }, { set: 'gotKey' }] }] },
  ],
  characters: [{ id: 'gnome', at: 'gnome', talk: 'gnome' }],
  props: [{ id: 'hedge', image: 'props/garden/hedge.png', x: -40, y: 900, layer: 'front' }],
  triggers: [{ id: 'gate-zone', once: true, steps: [{ say: 'A gate!' }] }],
  firstVisit: [{ say: 'Nice garden.' }],
};
```
- **Responses** (`look`/`use`/`talk`): a string (the player says it), a list of steps, or branches
  (`[{ if/unless/has..., steps }]`, first match wins).
- **Props `layer`**: `'front'` = foreground cut-out over everyone; `'back'` = on the painting; a number =
  a baseline y (people below it are drawn in front, above it behind).
- **Scene clips** (`clips: { id: {atlas, frames, frameRate, x, y, scale?, hide?} }`, a multi-page atlas of trimmed frames):
  an animation of part of the room, made from a snap of the game (pnc-scene-clip), drawn just under `front`.
- **Exits**: `exit: { to, at, walkIn?, leaveTo? }`. A conditional exit: a `use` with a `goTo` step.

## Geometry (`<id>.geo.json`): edit in game with `?debug`, key E
`walk` polygons (flat [x,y,...]), `blocks` (holes), `scale` {farY, farScale, nearY, nearScale}
(character size at two heights), `hotspots` {id: polygon}, `triggers`, `spots` {name: {x, y, face}}.
Every room needs a `start` spot.

## Steps (the scripting language: full list in types.ts `Step`)
`say` (+`who`, `at`, `anim`), `narrate`, `set`/`clear`, `giveItem`/`removeItem`, `goTo`, `walkTo`, `face`,
`anim` (+`once`), `place`, `show`/`hide`, `sound`, `music`, `wait`, `talk` (dialogue), `run` (room script),
`oneOf` (first matching branch), `anyOf` (random), `shake`, `fade`, `startAct`, `theEnd`, `module`,
`clip` (a room scene clip: plays over the painting with the player hidden; `hiding` hides others too).
Any step takes conditions (`if`, `unless`, `has`, `lacks`, `inRoom`, `act`, `fromAct`) and `together: true`
(don't wait for it).

## Dialogue
Nodes with `steps`, then `choices` (or `next`). Choices take conditions, `once`, `silent` (not said aloud).
**Never more than four choices visible**: put extras under a silent "Ask about..." with a silent "Back".
`npm run validate` counts the most that can show at once (choices on `if: X` / `unless: X` never together).
The gnome (`src/game/dialogue/gnome.ts`) is the worked example of the patterns (pnc-dialogue skill).

## Characters
Sheets: `idle`, `walk` (side-on, facing `artFacing`, mirrored), `walkUp`, `walkDown`, `talk`, optionally
`idleBack`/`talkBack`, plus any custom clip played with `anim`. A room loads only base clips and clips its
data names. Missing sheets: a placeholder person.
Idle (and idleBack) play once, then rest on their first frame for a random 3-7 s (shorter at a faster game
speed) before playing again: a non-stop breathing loop looked like hyperventilating. An AnimDef's
`pause: [min, max]` changes the rest (any sheet can have one); `pause: false` loops without rests. Talk
loops without rests.

## Sounds
`sound` steps play a file under `public/assets/sfx`; rooms have `ambience` (looped). Game-wide, in the game
data: `sounds.pickup` plays whenever an item goes into the bag (a pickup hotspot or a `giveItem` step).
Music: rooms sharing a track carry it on. A new track waits for the old one to fade out (`MUSIC_OUT_MS`
700) and then fades in (`MUSIC_FADE_MS` 1200): crossfading two tracks muddied both (2026-12-12).

## Voices
Found by `who|text` in `public/assets/voice/manifest.json`. Changing a line's words drops its recording.
`npm run voice -- script` exports every line (art/voice/script.{json,csv,md}) for any TTS; `import-dir`
brings recordings back by line id (pnc-voice skill).

## Options
Volumes, text size, game speed (a slider: 50-200%) and language, kept apart from saves (`save.ts`). Game
speed (`speed.ts`) scales every sprite animation (Phaser's global animation time scale, scene clips too) and
walking together, so feet still match the ground; speech, sounds and `wait` steps keep their timing.
`slider()` in `ui/widgets.ts` is the touch-sized slider.

## Optional modules
`src/engine/modules/README.md`. Planned: docs/plan.md.

## Debug (`?debug`)
D overlay · T teleport · I items · F flags · E geometry editor · `window.__pnc` (the test API) · `?test` (instant speech).
