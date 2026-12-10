// OPTIONAL MODULES: features a game switches on (effects, day/night, world map, act cards, doors,
// close-ups...). Each registers itself here; RoomScene calls `roomModules` as a room opens (a module
// reads its settings from `room.modules[name]`) and `runModuleStep` for a `{ module: 'name', ... }` step.
// docs/plan.md lists the planned modules and what each will do. src/engine/modules/README.md shows how to add one.
import type { RoomScene } from '../scenes/RoomScene';
import type { Step } from '../types';

export interface Module {
  name: string;
  /** Called as each room opens (after it's built). */
  room?(scene: RoomScene, settings: unknown): void;
  /** A `{ module: name, ... }` step. */
  step?(scene: RoomScene, step: Step & { module: string }): Promise<void>;
}

const modules = new Map<string, Module>();
export function registerModule(m: Module) { modules.set(m.name, m); }

export function roomModules(scene: RoomScene) {
  for (const [name, settings] of Object.entries(scene.room.modules ?? {})) {
    const m = modules.get(name);
    if (m?.room) m.room(scene, settings);
    else if (!m) console.warn(`Room ${scene.room.id}: module "${name}" isn't registered (src/game/index.ts)`);
  }
}

export async function runModuleStep(scene: RoomScene, step: Step & { module: string }) {
  const m = modules.get(step.module);
  if (!m?.step) return console.warn(`No module step "${step.module}"`);
  return m.step(scene, step);
}
