// Every item, and what combining two does. Icons: public/assets/items/<id>.png (the pnc-item skill).
import type { Combination, Item } from '../engine/types';

export const items: Record<string, Item> = {
  rake: { id: 'rake', name: 'rake', icon: 'items/rake.png', look: 'A rake. Short, but honest.' },
  'broom-handle': { id: 'broom-handle', name: 'broom handle', icon: 'items/broom-handle.png', look: 'A broom handle, no broom.' },
  'long-rake': { id: 'long-rake', name: 'long rake', icon: 'items/long-rake.png', look: 'A rake with ambitions.' },
  key: { id: 'key', name: 'key', icon: 'items/key.png', look: 'The shed key. Slightly froggy.' },
  lantern: { id: 'lantern', name: 'lantern', icon: 'items/lantern.png', look: "Grandad's lantern." },
  // From the shed bench: cut out of the bench picture's props layer (img layers --place), icons via img item.
  pots: { id: 'pots', name: 'flower pots', icon: 'items/pots.png', look: 'Three flower pots, nested like a family.' },
  twine: { id: 'twine', name: 'twine', icon: 'items/twine.png', look: 'A ball of twine. Grandad ties everything with it.' },
  trowel: { id: 'trowel', name: 'trowel', icon: 'items/trowel.png', look: 'A little trowel. For little holes.' },
  'watering-can': { id: 'watering-can', name: 'watering can', icon: 'items/watering-can.png', look: 'A watering can. Empty, and a bit dented.' },
};

export const combinations: Combination[] = [
  {
    items: ['rake', 'broom-handle'],
    steps: [
      { removeItem: 'rake' },
      { removeItem: 'broom-handle' },
      { giveItem: 'long-rake' },
      { say: 'A bit of twine and... a long rake!' },
    ],
  },
];
