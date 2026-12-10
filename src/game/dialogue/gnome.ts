// THE GNOME (design/characters/gnome.md): smug, helpful in the end. Never more than four choices
// at once: extras go under a silent "Ask about...".
import type { Dialogue } from '../../engine/types';

export const gnome: Dialogue = {
  id: 'gnome',
  with: 'gnome',
  start: 'hello',
  nodes: {
    hello: {
      steps: [{ oneOf: [
        { unless: 'metGnome', steps: [
          { say: 'Hello, little man.' },
          { say: 'Little? I am exactly gnome-sized.', who: 'gnome' },
          { set: 'metGnome' },
        ] },
        { steps: [{ say: 'Back again?', who: 'gnome' }] },
      ] }],
      next: 'ask',
    },
    ask: {
      choices: [
        { text: 'Who are you?', next: 'who', once: true },
        { text: 'Seen anything in the pond?', next: 'pond', unless: 'gotHandle' },
        { text: 'Ask about...', silent: true, next: 'more' },
        { text: 'Bye.', next: 'end' },
      ],
    },
    more: {
      choices: [
        { text: 'The shed?', next: 'shed' },
        { text: 'Your hat?', next: 'hat' },
        { text: 'Back', silent: true, next: 'ask' },
      ],
    },
    who: { steps: [{ say: 'I guard this garden. Mostly from slugs.', who: 'gnome' }], next: 'ask' },
    pond: {
      steps: [
        { say: 'Your grandad dropped the shed key in there. Too deep for a rake.', who: 'gnome' },
        { say: "Unless it's a very long rake. Here, have my broom handle.", who: 'gnome' },
        { giveItem: 'broom-handle' },
        { set: 'gotHandle' },
      ],
      next: 'ask',
    },
    shed: { steps: [{ say: "Full of spiders. And a lantern, I'm told.", who: 'gnome' }], next: 'more' },
    hat: { steps: [{ say: 'It is not pointy. It is aerodynamic.', who: 'gnome' }], next: 'more' },
  },
};
