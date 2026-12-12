import type { Provider } from './types';
import { gemini } from './gemini';
import { fal } from './fal';
import { elevenlabs } from './elevenlabs';
import { local } from './local';

export const providers: Record<string, Provider> = { gemini, fal, elevenlabs, local };

export function provider(name: string): Provider {
  const p = providers[name];
  if (!p) throw new Error(`Unknown provider "${name}" (have: ${Object.keys(providers).join(', ')}). Add one in tools/gen/providers/.`);
  return p;
}
