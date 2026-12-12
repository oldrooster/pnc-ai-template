// THE GARDEN (sample room). The shed's door is locked; its key is at the bottom of the pond, out of
// reach until the rake is lengthened with the gnome's broom handle. Shapes and spots: garden.geo.json.
import type { Room } from '../../engine/types';

export const garden: Room = {
  id: 'garden',
  name: 'The Garden',
  background: 'backgrounds/garden.jpg',
  music: 'garden.mp3',
  ambience: 'ambience/birdsong.mp3',
  hotspots: [
    { id: 'shed', name: 'shed', look: "My grandad's shed. The lantern's in there somewhere.", use: "I'll try the door." },
    {
      id: 'shed-door',
      name: 'shed door',
      default: 'use',
      walkTo: 'by-shed-door',
      look: [
        { if: 'shedUnlocked', steps: [{ say: "It's open now." }] },
        { steps: [{ say: 'Locked. The key went missing last spring.' }] },
      ],
      use: [
        { if: 'shedUnlocked', steps: [{ sound: 'door/creak.mp3' }, { goTo: 'shed', at: 'start' }] },
        { steps: [{ say: "It's locked." }] },
      ],
      uses: [
        {
          item: 'key',
          steps: [
            { sound: 'door/unlock.mp3' },
            { say: 'It fits!' },
            { removeItem: 'key' },
            { set: 'shedUnlocked' },
          ],
        },
      ],
    },
    {
      id: 'pond',
      name: 'pond',
      walkTo: 'by-pond',
      look: [
        { unless: 'gotKey', steps: [{ say: 'Something glints at the bottom. A key?' }] },
        { steps: [{ say: 'Just frogspawn now.' }] },
      ],
      use: "I'm not putting my arm in there. It's mostly frog.",
      uses: [
        // Trying and failing sets triedRake: the gnome's help only appears after this (dialogue/gnome.ts).
        { item: 'rake', steps: [{ say: "The rake's too short. So close." }, { set: 'triedRake' }] },
        {
          item: 'long-rake',
          unless: 'gotKey',
          steps: [
            { say: 'Easy... easy...' },
            { sound: 'water/splash.mp3' },
            { clip: 'fish-key' }, // Pip fishes the key out (a scene clip: pnc-scene-clip)
            { giveItem: 'key' },
            { set: 'gotKey' },
            { say: 'Got it! The shed key.' },
          ],
        },
      ],
    },
    { id: 'rake', name: 'rake', pickup: 'rake', look: 'A garden rake, leaning on the fence.' },
    { id: 'gate', name: 'gate', look: "Home's that way. Not without the lantern.", use: 'Lantern first. Then home. Grandad was very clear.' },
    { id: 'oak', name: 'oak tree', walkTo: 'none', look: 'Grandad planted that oak. It has outlived three sheds.', use: "I'm not climbing it. I've met the squirrels." },
  ],
  characters: [{
    id: 'gnome', at: 'gnome', face: 'left', talk: 'gnome',
    look: [
      { unless: 'metGnome', steps: [{ say: 'A garden gnome. He looks like he knows things.' }] },
      { steps: [{ anyOf: [[{ say: 'He is pretending not to watch me.' }], [{ say: "That hat must be a metre tall. Aerodynamic, he'd say." }]] }] },
    ],
    uses: [ // items on a person: a line each, in character (anything else gets the fallback)
      { item: 'rake', steps: [{ say: 'Point that somewhere else.', who: 'gnome' }] },
      { item: 'long-rake', steps: [{ say: 'That is not a rake now. That is a weapon.', who: 'gnome' }] },
      { item: 'key', steps: [{ say: 'Yes, yes. Well done. Shed. That way.', who: 'gnome' }] },
      { item: 'broom-handle', steps: [{ say: 'No take-backs.', who: 'gnome' }] },
    ],
  }],
  props: [
    // Split from the painting with Nano Banana 3 layers (npm run gen -- layers; img layers), so each sits exactly
    // where it was painted. Foreground: over everyone. The rake: people lower on screen than its foot pass in front.
    { id: 'hedge', image: 'props/garden/hedge.png', x: 0, y: 844, layer: 'front' },
    { id: 'oak', image: 'props/garden/oak.png', x: 969, y: 0, layer: 'front' },
    { id: 'rake', image: 'props/garden/rake.png', x: 821, y: 561, layer: 722, hotspot: 'rake' },
  ],
  clips: {
    // Snapped 16:9 centred on Pip at by-pond (npm run snap --aspect 16:9: the long rake reaches out), animated by MiniMax
    // H3 reference-to-video at 768P with the long-rake and key icons as references (2026-12-12), cut with img scene-clip
    // at 10 fps (the bigger rake sweep made 12 fps 161 MB)
    'fish-key': { atlas: 'clips/garden/fish-key.json', frames: 66, frameRate: 10, x: 819, y: 331 },
  },
  firstVisit: [{ say: "Right. Grandad's lantern is in the shed. How hard can it be?" }],
};
