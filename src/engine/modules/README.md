# Optional modules

A module is a feature some games want and others don't. It lives in its own file here, registers
itself with `registerModule`, and a game switches it on by importing it in `src/game/index.ts`.

```ts
// src/engine/modules/closeup.ts
import { registerModule } from './index';
registerModule({
  name: 'closeup',
  async step(scene, step) { /* show step.with.image full screen until tapped */ },
});
```

- Room settings: `room.modules.<name>` (e.g. `modules: { effects: { fog: true } }`) reach `room(scene, settings)`.
- Steps: `{ module: 'closeup', with: { image: 'closeups/letter.jpg' } }` reach `step(scene, step)`.
- Keep a module to one file under ~300 lines, with a header comment showing its data, so Claude can
  read just that file. Note it in docs/engine.md's module list.
