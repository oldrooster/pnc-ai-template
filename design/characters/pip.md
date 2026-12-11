# Pip (id `pip`) — sample player

## Personality
Curious, stubborn. A nine-year-old spending the summer at Grandad's, sent to fetch his lantern from the
shed before dark. Short sentences, talks to objects, cheerfully over-confident. Never whines.
- "The rake's too short. So close."
- "Got you."

## Look
A small, round-faced child with a mop of messy chestnut hair, rosy cheeks and big curious eyes. Mustard-
yellow raincoat over a striped red-and-cream jumper, navy shorts, oversized green wellies (the memorable
detail: a size too big). Silhouette: round head, A-line coat, big boots.

## Generation prompt (reused exactly, so they look the same every time)
```
A small nine-year-old child named Pip, a storybook point-and-click adventure hero. Round face, rosy cheeks,
big curious eyes, a mop of messy chestnut hair. A mustard-yellow raincoat, open over a striped red-and-cream
jumper, navy shorts, and oversized green wellington boots a size too big. Full figure from head to boots,
standing in a relaxed three-quarter view facing right, arms relaxed at the sides, mouth closed, a calm
friendly expression. The figure is centred and fills about three quarters of the picture's height, with
clear space all around. On a completely flat, even magenta (#ff00ff) background, even soft lighting, no
shadow on the ground. Painted in exactly the style, palette and lighting of the reference picture.
```
Base picture: art/masters/character/pip.jpg (take 2 of 3, chosen for being centred; style ref: the garden
painting, 2026-12-10). Video start frame: art/masters/character/pip-video-start.png (padded to ~74% height).
Poses (NB3 edits of the master, 9:16, take 1 of 2 each; 2026-12-11): art/masters/edit/pip-{side,back,front,3q}.jpg,
padded to 75% height as art/masters/character/pip-<pose>-video-start.png (`img pad`).
Animations (MiniMax H3 turbo, approved clips in art/masters/animation/, sheets at `--scale 0.6`):
- walk: pip-walk.mp4 frames 7-19, 15 fps, walkSpeed 190 (approved by the user 2026-12-11)
- walkUp: pip-walkUp.mp4 frames 4-15; walkDown: pip-walkDown.mp4 frames 8-19 (14 fps; `--feet median`,
  scale 0.984 / 0.982 to match idle's height: fixed 2026-12-11 after Pip seemed to grow walking up/down)
- idle: pip-idle.mp4 frames 0-25; talk: pip-talk.mp4 frames 0-25 (12 fps; lively gestures)
Prompts: art/prompts/animation/pip-{walk-side,walkUp,walkDown,idle,talk}.txt.
Idle rests a random 3-7 s on its first frame between plays (2026-12-11): looping non-stop, Pip looked
like he was hyperventilating. The engine default for every character.

## Voice
Provider voice id, why it was chosen, speed. Delivery notes.
