# Style

> Filled in by pnc-kickoff / pnc-style. The block between the markers is appended to every image
> prompt by `npm run gen` (except edits). Describe qualities; never name another game or artist.

## The look in one line

## The style prompt
<!-- style:start -->
> hand-painted storybook illustration, rich painterly brushwork, soft blended foliage, clean ink-like
> lines on buildings and characters, slightly exaggerated rounded shapes, warm and cool colour contrast,
> soft atmospheric haze, clean readable silhouettes, uncluttered composition
<!-- style:end -->

## The style reference
`art/masters/style/reference.png`: the approved picture every other picture is matched to (attached
first to every generation). Approved: (date).

## Camera
- Rooms: from a little above, three-quarter or straight on; horizon around y 40-55% of the height.
- Rooms are empty: no people (sprites), no things to pick up (items are drawn on top).
- Characters: walks side-on facing right (mirrored), idles and talks three-quarter.

## Sizes (from game.config.json)
- Rooms: resolution (1920x1080), wider for scrolling rooms. Backgrounds generated at 2K whatever the game
  resolution (2026-12-10: 1K saves ~$0.008 an image, not worth softer masters). Items: 144x144. Character frames: 512.

## Title painting (2026-12-12)
art/masters/background/title.jpg (NB3 2K batch, take 1 of 2; refs: the garden master, Pip's master): the
garden at golden evening, the shed glowing at the end of the path, Pip from behind in the lower left, the
title lettered across the top. Game copy public/assets/ui/title.jpg; menu at `titleMenuY` 0.72 (take 2 put
Pip in the middle, under the buttons; at the default 0.58 the button covered the shed door).

## Item icons
144x144 with a dark outline (`img item`). Painted pickups are cut from the room (rake, lantern, the shed's
bench things); the rest by NB3 on transparency (2026-12-12: key take 1, broom-handle 1, long-rake 2 of 2
each; key take 2 had white trapped in its loop: `--clear-white` would fix that).

## UI icons (2026-12-12)
art/masters/prop/ui-icons.png: one NB3 call (2K, transparent, ref the title painting) drew all six in a 3x2
grid, cut with `img split` into public/assets/ui/ (256 px): bag, settings, hint as complete plum-and-gold
round buttons; verb-look (eye), verb-use (hand), verb-talk (speech bubble) as bare symbols, since the verb
coin draws its own dark disc behind them. Prompt: art/prompts/prop/ui-icons.txt. ~$0.05 for the set.

## Palette and light

## Sound style
- Music: cosy storybook (2026-12-11): a whimsical late-summer afternoon in an English garden.
  Fingerpicked acoustic guitar, pizzicato strings, glockenspiel, a soft clarinet melody, light brushed
  percussion, around 90 BPM, gently playful and curious. Steady energy, no intro or ending (it loops).
  - `garden.mp3` (the garden): Lyria 3 Pro, prompt art/prompts/music/garden.txt, take
    art/takes/music/garden-lyria/2026-12-11T09-02-35-1.mp3, looped 9.38-49.41 s (40.0 s = 15 bars at 90 BPM; the fade-out
    cut and a sound-only match both jarred, so the loop is whole bars on the beat: `npm run audio -- music`).
  - `shed.mp3` (the shed, 2026-12-11): the same world, hushed and a little mysterious: celesta and a
    music-box melody, pizzicato double bass, muted guitar, bass clarinet, shaker, 80 BPM. Lyria 3 Pro,
    prompt art/prompts/music/shed.txt (two minutes of repeating 4-bar phrases), take
    art/takes/music/shed/2026-12-11T09-32-25-1.mp3, looped 6.78-102.83 s (96 s = 32 bars, match 0.37).
  - From now on: ask for two minutes of repeating 4-bar phrases at an exact BPM; loops of 60 s or more.
- SFX: cartoony (2026-12-12). Made on the user's own Stable Audio 3 server, Medium model (`providers.sfx`).
  - `pickup.mp3` (every item into the bag, `sounds.pickup` in src/game/index.ts): the user's own swipe,
    made on their server (art/takes/sfx/pickup-swipe/swipe.wav); five generated swipes were turned down.
  - `door/creak.mp3` and `door/unlock.mp3` (the shed door): Stable Audio 3 Medium takes from the fal bake-off
    (art/takes/sfx/bakeoff/door-creak|unlock/sa3m.orig.mp3; prompts art/prompts/sfx/), chosen by the user.
  - Birdsong ambience and the pond splash: left for now (2026-12-12).
- Voices: accent, era, delivery.
