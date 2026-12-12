// THE SHED (sample room): the lantern, and the end of the sample.
import type { Room } from '../../engine/types';

export const shed: Room = {
  id: 'shed',
  name: 'The Shed',
  background: 'backgrounds/shed.jpg',
  music: 'shed.mp3', // its own track (2026-12-11); the garden's fades over when Pip goes in
  hotspots: [
    { id: 'door', name: 'door', look: 'Back out to the garden. The gnome will be guarding it.', exit: { to: 'garden', at: 'by-shed-door', face: 'down' } },
    { id: 'cobweb', name: 'cobweb', look: 'Something lives there. Something with opinions.', use: "I'm not touching that. It's occupied." },
    { id: 'window', name: 'window', look: 'The garden, through about a year of dust.', use: "I could write my name in the dust. I won't. Probably." },
    { id: 'tools', name: 'tools', look: 'Shears, a fork, a trowel... Grandad hangs everything up. Except himself, after lunch.', use: 'Grandad would know if I moved one. He always knows.' },
    { id: 'wheelbarrow', name: 'wheelbarrow', walkTo: 'none', look: "A wheelbarrow with a flat tyre. It's been retired.", use: 'Flat tyre. It is going nowhere.' },
    {
      id: 'lantern',
      name: 'lantern',
      unless: 'gotLantern',
      walkTo: 'by-shelf',
      look: "Grandad's lantern!",
      use: [{ steps: [{ say: 'Got you.' }, { giveItem: 'lantern' }, { set: 'gotLantern' }, { wait: 600 }, { theEnd: 'The End (of the sample)' }] }],
    },
    // The bench's things: painted on the bench, picked up with Use (each prop vanishes with its hotspot).
    { id: 'pots', name: 'flower pots', pickup: 'pots', walkTo: 'by-bench', look: 'Grandad grows tomatoes in these. Grows is a strong word.' },
    { id: 'twine', name: 'twine', pickup: 'twine', walkTo: 'by-bench', look: 'A ball of garden twine.' },
    { id: 'trowel', name: 'trowel', pickup: 'trowel', walkTo: 'by-bench', look: 'A hand trowel, crusted with soil.' },
    { id: 'watering-can', name: 'watering can', pickup: 'watering-can', walkTo: 'by-bench', look: 'A watering can, on the shelf under the bench.' },
  ],
  // The bench picture (Nano Banana 3, transparent) split into two layers (gen layers): the empty bench, and
  // its things, cut apart with `img layers --place 1280,760,560 --grow 1 --detach 3`. All 'front' (the bench is
  // nearest the camera); the things come after the bench so they draw on top of it.
  props: [
    // From the shed painting's split (gen layers: "foreground" + "props", 2026-12-10).
    { id: 'wheelbarrow', image: 'props/shed/wheelbarrow.png', x: 0, y: 788, layer: 'front' },
    { id: 'hose', image: 'props/shed/hose.png', x: 547, y: 33, layer: 'front' },
    { id: 'lantern', image: 'props/shed/lantern.png', x: 1010, y: 378, layer: 563, hotspot: 'lantern' },
    { id: 'bench', image: 'props/shed/bench.png', x: 1280, y: 785, layer: 'front' },
    { id: 'pots', image: 'props/shed/pots.png', x: 1438, y: 760, layer: 'front', hotspot: 'pots' },
    { id: 'watering-can', image: 'props/shed/watering-can.png', x: 1555, y: 930, layer: 'front', hotspot: 'watering-can' },
    { id: 'twine', image: 'props/shed/twine.png', x: 1615, y: 798, layer: 'front', hotspot: 'twine' },
    { id: 'trowel', image: 'props/shed/trowel.png', x: 1663, y: 815, layer: 'front', hotspot: 'trowel' },
  ],
};
