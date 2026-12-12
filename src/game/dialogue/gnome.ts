// THE GNOME (design/characters/gnome.md): smug, helpful in the end, as if it were his idea.
// A worked example of the dialogue patterns (pnc-dialogue skill):
// - the greeting changes with progress (oneOf: first meeting, after the key, after the shed, else at random)
// - the hint is repeatable ("Seen anything in the pond?") so the player can hear it again; it gives the
//   pieces (something shiny, last spring, the middle, deep), never the answer
// - the help is gated on the player having hit the problem: "My rake won't reach." appears only after the
//   rake was tried on the pond (flag triedRake, set in garden.ts), so the handle comes when it makes sense
// - the broom is seeded earlier in small talk (slugs), so the handle isn't a surprise
// - never more than four choices: extras live under a silent "Ask about..." with a silent "Back"; two
//   choices on unless/if the same flag take turns in one place (npm run validate counts what can show at once)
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
        { if: 'shedUnlocked', steps: [{ say: 'Off you go, then. Mind the spiders.', who: 'gnome' }] },
        { if: 'gotKey', steps: [{ say: 'You found it. I would have, but I was guarding.', who: 'gnome' }] },
        { steps: [{ anyOf: [
          [{ say: 'Back again?', who: 'gnome' }],
          [{ say: 'State your business.', who: 'gnome' }],
          [{ say: 'Yes? I am very busy standing here.', who: 'gnome' }],
        ] }] },
      ] }],
      next: 'ask',
    },
    ask: {
      choices: [
        { text: 'Seen anything in the pond?', next: 'pond', unless: 'gotKey' },
        { text: "My rake won't reach.", next: 'reach', if: 'triedRake', unless: 'gotHandle' },
        { text: 'Ask about...', silent: true, next: 'more' },
        { text: 'Bye.', next: 'bye' },
      ],
    },
    more: {
      choices: [
        { text: 'Who are you?', next: 'who', unless: 'gnomeWho' }, // who sets gnomeWho: then slugs takes its place
        { text: 'The slugs?', next: 'slugs', if: 'gnomeWho', once: true },
        { text: 'The shed?', next: 'shed' },
        { text: 'Your hat?', next: 'hat' },
        { text: 'Back', silent: true, next: 'ask' },
      ],
    },
    // The hint: repeatable, the pieces only.
    pond: {
      steps: [{ oneOf: [
        { if: 'gotHandle', steps: [{ say: 'Still down there. Glinting at me. Smugly.', who: 'gnome' }] },
        { steps: [
          { say: 'Something went plop last spring. Something shiny.', who: 'gnome' },
          { say: 'Right in the middle. Deeper than your arm.', who: 'gnome' },
        ] },
      ] }],
      next: 'ask',
    },
    // The help, once the player has tried and failed.
    reach: {
      steps: [
        { say: 'Rakes are short. It is a well-known flaw in rakes.', who: 'gnome' },
        { say: "Here. A spare handle. Don't ask about the broom.", who: 'gnome' },
        { giveItem: 'broom-handle' },
        { set: 'gotHandle' },
        { say: 'Thanks!' },
        { say: 'It is a loan. A very long loan.', who: 'gnome' },
      ],
      next: 'ask',
    },
    who: {
      steps: [
        { say: 'Head of garden security.', who: 'gnome' },
        { say: 'Security from what?' },
        { say: 'Slugs. Mostly slugs.', who: 'gnome' },
        { set: 'gnomeWho' },
      ],
      next: 'more',
    },
    // Seeds the broom handle before the player needs it.
    slugs: {
      steps: [
        { say: 'They come at night. Hundreds. They took my broom.', who: 'gnome' },
        { say: 'I kept the handle. Out of respect.', who: 'gnome' },
      ],
      next: 'more',
    },
    shed: {
      steps: [{ oneOf: [
        { if: 'shedUnlocked', steps: [{ say: "Spiders, a lantern, and your grandad's jam. Avoid the jam.", who: 'gnome' }] },
        { steps: [{ say: 'Locked since last spring. Your grandad blames me. I was guarding.', who: 'gnome' }] },
      ] }],
      next: 'more',
    },
    hat: { steps: [{ say: 'It is not pointy. It is aerodynamic.', who: 'gnome' }], next: 'more' },
    bye: {
      steps: [{ oneOf: [
        { if: 'gotKey', steps: [{ say: 'Go on. The lantern will not fetch itself.', who: 'gnome' }] },
        { steps: [{ anyOf: [
          [{ say: 'Mind the slugs.', who: 'gnome' }],
          [{ say: 'I shall be here. Guarding.', who: 'gnome' }],
        ] }] },
      ] }],
      next: 'end',
    },
  },
};
