// LOCALISATION. Text is written in the default language straight into the data (easy to author and
// read). Other languages map that exact text to a translation: src/game/locales/<lang>.json, made and
// kept up to date by `npm run strings` (it lists every string and flags untranslated or stale ones).
// Voice recordings are found the same way: by who says it and the exact text (src/engine/audio.ts).
import { config } from './config';

const locales = import.meta.glob('../game/locales/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, string>>;
let table: Record<string, string> = {};
export let locale = config.locales[0];

export function setLocale(lang: string) {
  locale = lang;
  table = lang === config.locales[0] ? {} : locales[`../game/locales/${lang}.json`] ?? {};
}

/** Translate a line of game text (returns it unchanged in the default language or if missing). */
export function t(text: string): string {
  return table[text] || text;
}

/** Fill {name} placeholders: fmt('Use {a} on {b}', { a, b }) (the template itself is translated). */
export function fmt(template: string, values: Record<string, string>): string {
  return t(template).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
}
