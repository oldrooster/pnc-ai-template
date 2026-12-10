// game.config.json for the tools, plus .env (keys are read from the environment, never printed).
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export type GameConfig = typeof import('../../game.config.json');
export function loadConfig(): GameConfig {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'game.config.json'), 'utf8'));
}

export function requireKey(name: string): string {
  loadEnv();
  const v = process.env[name];
  if (!v) {
    console.error(`No ${name}: add it to .env (see .env.example). Never paste keys into the chat.`);
    process.exit(1);
  }
  return v;
}
