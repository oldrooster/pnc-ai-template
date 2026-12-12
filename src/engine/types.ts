// THE DATA CONTRACT. Every game file in src/game/ is typed by these. The engine is generic: a game
// is only data (rooms, characters, items, dialogue) plus art. docs/engine.md explains each part with examples.

export type Point = { x: number; y: number };
export type Polygon = number[]; // flat list: [x1, y1, x2, y2, ...] in room pixels
export type Facing = 'left' | 'right' | 'up' | 'down';
export type Verb = 'look' | 'use' | 'talk';

// ---------- Conditions (on any step, branch, hotspot, prop, choice...) ----------
export interface Cond {
  if?: string | string[]; // flags that must all be set
  unless?: string | string[]; // flags that must all be unset
  has?: string | string[]; // items that must all be in the bag
  lacks?: string | string[]; // items that must all be absent
  inRoom?: string | string[];
  act?: number | number[]; // only in these acts
  fromAct?: number; // this act or later
}

// ---------- Steps: what happens when something is done (a tiny cutscene language) ----------
// `who` defaults to the player. Every step may carry a Cond; failing steps are skipped.
// `together: true` starts the step and carries straight on without waiting.
export type Step = Cond & { together?: boolean } & (
  | { say: string; who?: string; at?: Point; anim?: string } // speech (voice played if recorded)
  | { narrate: string } // narrator text at the top of the screen
  | { set: string | string[] }
  | { clear: string | string[] }
  | { giveItem: string }
  | { removeItem: string }
  | { goTo: string; at?: string | Point; walkIn?: Point; face?: Facing } // change room (at = spot id or point)
  | { walkTo: string | Point; who?: string } // walk (and wait), spot id or point
  | { face: Facing | string; who?: string } // a direction, or another character/hotspot id to face
  | { anim: string; who?: string; once?: boolean } // play an animation (once = wait, then back to idle)
  | { place: string; at: string | Point; face?: Facing } // put a character somewhere instantly
  | { show: string } // a character or prop id
  | { hide: string }
  | { sound: string; volume?: number; delay?: number } // path under public/assets/sfx, e.g. 'door/creak.mp3'
  | { music: string | null } // switch track ('none' or null = silence)
  | { wait: number } // milliseconds
  | { talk: string; node?: string } // start a dialogue (dialogue id, optional node)
  | { run: string } // run one of the room's named `scripts`
  | { oneOf: Branch[] } // the first branch whose condition holds
  | { anyOf: Step[][] } // one at random
  | { shake: number; strength?: number }
  | { fade: 'out' | 'in'; duration?: number }
  | { startAct: number }
  | { theEnd: string }
  | { clip: string; hiding?: string[] } // play one of the room's scene clips and wait (pnc-scene-clip)
  | { module: string; with?: Record<string, unknown> } // an optional module's step (doors, close-ups...): its settings in `with`
);

export type Branch = Cond & { steps: Step[] };
// Using an item on something: the first entry for that item whose condition holds.
export type ItemUse = Cond & { item: string; steps: Step[] };
// A response to a verb: a plain line for the player to say, a list of steps, or branches (first match wins).
export type Response = string | Step[] | Branch[];

// ---------- Rooms ----------
export interface Hotspot extends Cond {
  id: string; // its shape is geo.hotspots[id] in the room's .geo.json
  name: string; // shown in labels: "Look at <name>"
  default?: Verb | 'exit'; // what a tap does (default 'look', or 'exit' when `exit` is set)
  look?: Response;
  use?: Response; // also "Pick up" when `pickup` is set
  talk?: Response;
  pickup?: string; // an item id: Use picks it up (the hotspot vanishes once picked up)
  uses?: ItemUse[]; // dragging an item onto it
  exit?: { to: string; at?: string; walkIn?: Point; face?: Facing; leaveTo?: Point };
  walkTo?: string | Point | 'none' | 'tap'; // where to stand (spot id); 'none' = do it from here
  face?: Facing;
}

export interface Prop extends Cond {
  id: string;
  image: string; // under public/assets/, e.g. 'props/garden/hedge.png'
  x: number; // top-left, room pixels
  y: number;
  // Draw order. 'front' = over everything (foreground cut-outs like trees at the screen edge);
  // 'back' = just over the background; a number = baseline y (characters above it pass behind).
  layer?: 'front' | 'back' | number;
  parallax?: number; // scroll factor for wide rooms (1 = with the room; >1 foreground drift)
  alpha?: number;
  blur?: number; // reserved: foreground depth-of-field (module)
  placeholder?: { w: number; h: number; color: string }; // drawn while the image doesn't exist yet
  hotspot?: string; // shown only while that hotspot is there (a painted pickup vanishes when it's taken)
}

export interface RoomCharacter extends Cond {
  id: string;
  at: string | Point; // spot id or point
  face?: Facing;
  talk?: string; // dialogue id (Talk / tap on them)
  look?: Response;
  uses?: ItemUse[];
}

export interface Trigger extends Cond {
  id: string; // its shape is geo.triggers[id]
  steps: Step[];
  once?: boolean;
}

export interface Room {
  id: string;
  name: string;
  background: string; // under public/assets/, e.g. 'backgrounds/garden.jpg'
  width?: number; // wider than the screen = scrolls with the player
  music?: string; // under public/assets/music/
  ambience?: string; // looping sfx
  hotspots?: Hotspot[];
  props?: Prop[];
  characters?: RoomCharacter[];
  triggers?: Trigger[];
  onEnter?: Branch[]; // first match runs each time the room opens
  firstVisit?: Step[];
  scripts?: Record<string, Step[]>;
  // Colours for the placeholder painting while there's no background art yet.
  placeholder?: { sky?: string; ground?: string; horizonY?: number };
  modules?: Record<string, unknown>; // settings for optional modules (effects, night...)
  clips?: Record<string, SceneClip>; // animated squares of the room, played by `clip` steps
}

// A scene clip (the pnc-scene-clip skill): a box of the game snapped with the player on a spot, animated by
// a video model, and cut to a soft-edged mask of what moves. It plays once over the room at (x, y), hiding the
// player (and `hide`) while it runs, so the player must be standing where the snap was taken.
export interface SceneClip {
  atlas: string; // a multi-page atlas JSON under public/assets/ (img scene-clip): each frame trimmed to what moves in it
  frames: number; // frames f000, f001, ...
  frameRate: number;
  x: number; // room position of the clip's top-left corner
  y: number;
  scale?: number; // the frames were made smaller (to save memory): drawn this much bigger
  hide?: string[]; // people and props hidden while it plays, besides the player
}

// The room's geometry, edited in-game (E with ?debug) and saved to <room>.geo.json.
export interface RoomGeo {
  walk: Polygon[]; // walkable areas (may overlap or touch)
  blocks?: Polygon[]; // holes in them (a well, a table's foot)
  scale: { farY: number; farScale: number; nearY: number; nearScale: number }; // perspective
  hotspots: Record<string, Polygon>;
  triggers?: Record<string, Polygon>;
  spots: Record<string, Point & { face?: Facing }>; // named places to stand: 'start', 'by-door'...
}

// ---------- Characters ----------
export interface AnimDef {
  sheet: string; // under public/assets/
  frameWidth: number;
  frameHeight: number;
  frames: number;
  firstFrame?: number;
  frameRate: number;
  repeat?: number; // -1 loop (default for idle/walk/talk), 0 once
  repeatDelay?: number;
  feetY?: number; // pixel row of the feet in the frame (default: frame bottom)
  scale?: number; // extra scale for a sheet drawn larger/smaller than the others
  // Seconds to rest on the first frame between plays, picked at random in [min, max]. Default for idle and
  // idleBack: [3, 7] (a constant breathing loop looked like hyperventilating); false = loop without rests.
  pause?: [number, number] | false;
}

export interface Character {
  id: string;
  name: string;
  color: string; // speech colour
  voice?: string; // TTS voice id (design/characters/<id>.md says how it was chosen)
  voiceSpeed?: number; // recordings sped up/slowed (same pitch) when processed
  scale?: number; // at perspective scale 1
  walkSpeed?: number; // px/s at scale 1
  artFacing?: 'left' | 'right'; // which way the side-on sheets face (mirrored for the other)
  // Engine animation names: idle, walk (side), walkUp, walkDown, talk; optional idleBack, talkBack, reach.
  animations?: Record<string, AnimDef>;
  placeholder?: { body: string; head?: string; height?: number };
}

// ---------- Items ----------
export interface Item {
  id: string;
  name: string;
  icon: string; // under public/assets/, e.g. 'items/rake.png'
  look?: Response;
  
}

export interface Combination {
  items: [string, string]; // either order
  steps: Step[];
}

// ---------- Dialogue ----------
export interface Choice extends Cond {
  text: string;
  next: string; // node id, or 'end'
  silent?: boolean; // the player doesn't say it aloud ("Ask about...", "Back")
  once?: boolean; // disappears after it's chosen
}

export interface DialogueNode {
  steps?: Step[];
  choices?: Choice[]; // never more than four visible at once (validator warns)
  next?: string; // where to go after the steps if there are no choices ('end' to finish)
}

export interface Dialogue {
  id: string;
  with: string; // the character id
  start: string;
  nodes: Record<string, DialogueNode>;
}

// ---------- The whole game ----------
export interface GameData {
  rooms: Record<string, { room: Room; geo: RoomGeo }>;
  characters: Record<string, Character>;
  items: Record<string, Item>;
  combinations: Combination[];
  dialogue: Record<string, Dialogue>;
  player: string; // character id
  startRoom: string;
  startItems?: string[];
  acts?: Record<number, { title: string }>;
  // Game-wide sounds (paths under public/assets/sfx). pickup: whenever an item goes into the bag.
  sounds?: { pickup?: string };
  // Default lines when nothing is set up (picked at random).
  fallback: { look: string[]; use: string[]; talk: string[]; useItem: string[] };
}
