# The gnome (id `gnome`), sample character

## Personality
Smug, helpful. A garden gnome who considers himself the garden's chief of security (mostly against slugs).
Dry, short, faintly offended sentences; corrects people; never admits to being small or ornamental. Helps
in the end, as if it were his idea.
- "Little? I am exactly gnome-sized."
- "It is not pointy. It is aerodynamic."

## Look
A classic garden gnome, alive: tall red pointed hat (the memorable detail, which he insists is aerodynamic),
long white beard, rosy pink cheeks and a round pink nose, small dark eyes, a blue tunic with a brown belt,
brown trousers and little brown boots. Hands clasped behind his back, chest out: very pleased with himself.
Silhouette: a tall cone on a round body. About 60% of Pip's height.

**Key colour: green #00ff00** (2026-12-11, pnc-character section 0): his cheeks and nose are pink, which
would key out on magenta; he wears no green.

## Generation prompt (reused exactly, so they look the same every time)
```
A small living garden gnome, a character in a storybook point-and-click adventure. A tall red pointed hat,
a long white beard, rosy pink cheeks and a round pink nose, small dark twinkling eyes, a blue tunic with a
brown leather belt, brown trousers and little brown boots. Hands clasped behind his back, chest puffed out,
a smug, self-satisfied little smile, mouth closed. Full figure from the tip of the hat to the boots,
standing in a relaxed three-quarter view facing right. The figure is centred and fills about three
quarters of the picture's height, with clear space all around. On a completely flat, even pure green
(#00ff00) background, even soft lighting, no shadow on the ground. Painted in exactly the style, palette
and lighting of the reference picture.
```
Base picture: art/masters/character/gnome.jpg (NB3, take 1 of 3: the clearest three-quarter view facing
right; style ref Pip's master; 2026-12-11). Video start frame: art/masters/character/gnome-video-start.png
(padded to 75%). He only stands, so no poses beyond the base.
Animations (MiniMax H3 turbo, 2 s, 480P, sheets at `--scale 0.4`, 2026-12-11):
- idle: frames 2-25 (loop difference 0.56); talk: frames 0-25 (hands kept clasped).
Prompts: art/prompts/animation/gnome-{idle,talk}.txt. Cost ~$0.15 in all.
The green key worked: background 100% green in every frame, no green halo after `img sheet`, cheeks and
nose still pink.

## Voice
Provider voice id, why it was chosen, speed. Delivery notes.
