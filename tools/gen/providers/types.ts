// THE PROVIDER INTERFACE. An adapter implements whichever of these its service offers; tools/gen/cli.ts
// picks the adapter from game.config.json `providers.<kind>` (or --provider). To add a provider
// (OpenAI, Replicate, Stability...): write <name>.ts implementing this, add it to index.ts, add its
// key to .env.example, its models' prices to game.config.json `costs`. Nothing else changes.

export interface ImageRequest {
  key: string; // a name for the result (used for batch results and file names)
  prompt: string;
  refs: string[]; // file paths, in order (the layout guide LAST: models take shape from the last image)
  aspect?: string; // '16:9', '1:1'...
  size?: string; // '1K' | '2K' | '4K' (adapters map this as best they can)
  model: string;
  n?: number;
  input?: Record<string, unknown>; // extra model-specific input, merged in as-is
  transparent?: boolean; // ask for a real alpha channel (models that support it)
}

/** Split a picture into a clean background plus one transparent, full-canvas layer per named thing. */
export interface LayersRequest {
  key: string;
  image: string; // the picture to split
  layers: { name: string; description: string }[]; // foreground things, bottom to top
  aspect?: string;
  size?: string;
  model: string;
}

export interface VideoRequest {
  key: string;
  prompt: string;
  image: string; // first frame
  endImage?: string; // last frame (for loops: the same picture)
  refs?: string[]; // subject references (the prompt calls them Image 1, Image 2...): models whose profile has `refs`
  seconds: number;
  profile?: VideoProfile; // how this model takes its length (game.config.json videoModels)
  model: string;
  input?: Record<string, unknown>;
}

export interface VideoProfile {
  length?: 'seconds' | 'seconds-int' | 'seconds-string' | 'frames' | 'fixed';
  fps?: number;
  frameStep?: number; // frames must be frameStep*n+1 (LTX: 8)
  refs?: string; // the field for subject reference images (MiniMax reference-to-video: reference_image_urls)
  input?: Record<string, unknown>;
}

/** How a music/sound model on a multi-model provider (fal) takes its input (game.config.json `audioModels`). */
export interface AudioProfile {
  prompt?: string; // the field the description goes in: prompt (default), tags (ACE-Step), text (ElevenLabs)
  // the field the seconds go in (duration, seconds_total, duration_seconds), or in-prompt ("About N seconds
  // long." is added) or none
  length?: string;
  wholeSeconds?: boolean; // the length must be a whole number (rounded up)
  loop?: string; // the field of the model's own seamless-loop switch, set by --loop (ElevenLabs: loop)
  input?: Record<string, unknown>; // fixed extras (e.g. is_instrumental: true, negative_prompt)
}

export interface AudioRequest {
  key: string;
  model: string;
  prompt: string; // the line to speak, or the sound / music description
  voice?: string; // speech only
  speed?: number;
  seconds?: number;
  loop?: boolean;
  input?: Record<string, unknown>;
  profile?: AudioProfile;
}

/** Work that finishes later (a batch, a queued video). Saved to art/jobs/ so any session can collect it. */
export interface PendingJob { provider: string; ref: string; keys: string[]; model: string }

export type Fetched = { state: 'pending' } | { state: 'failed'; error: string } | { state: 'done'; results: { key: string; data?: Buffer; ext: string; error?: string }[] };

export interface Provider {
  name: string;
  keyEnv: string;
  image?(req: ImageRequest): Promise<Buffer[]>;
  imageBatch?(reqs: ImageRequest[]): Promise<PendingJob>;
  layers?(req: LayersRequest): Promise<Buffer[]>; // [background, layer 1, layer 2...]
  layersBatch?(req: LayersRequest): Promise<PendingJob>; // the same at batch price; results keyed layers__<id>#<n>
  video?(req: VideoRequest): Promise<PendingJob>;
  removeBackground?(file: string, model: string): Promise<Buffer>;
  speech?(req: AudioRequest): Promise<Buffer>;
  sfx?(req: AudioRequest): Promise<Buffer>;
  music?(req: AudioRequest): Promise<Buffer>;
  fetch?(job: PendingJob): Promise<Fetched>;
}

export const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
