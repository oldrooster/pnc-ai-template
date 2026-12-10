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

## Palette and light

## Sound style
- Music: instruments, mood, tempo. Steady energy with no intro or ending (it loops).
- SFX: grounded / cartoony?
- Voices: accent, era, delivery.
