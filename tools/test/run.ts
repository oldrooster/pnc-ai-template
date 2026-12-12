// PLAYTEST: plays the game in headless Chrome.
//   npm test                 the walkthrough (src/game/walkthrough.ts), start to finish
//   npm test -- --rooms      open every room: no errors, texture memory under the limit
//   npm test -- --shots      also save screenshots (the walkthrough's `shot` steps, every room with --rooms)
//                            to tools/test/shots/ (look at them only when needed: images cost tokens)
// It starts its own Vite server and runs the game with ?test (instant speech, fast walking, no audio).
// Output is short on purpose: one line per step, the first failure in full.
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { walkthrough } from '../../src/game/walkthrough';
import { loadConfig } from '../lib/config';

const args = new Set(process.argv.slice(2));
const SHOTS = args.has('--shots');
const ROOMS = args.has('--rooms');
const shotDir = path.resolve('tools/test/shots');
const cfg = loadConfig();
const errors: string[] = [];

const server = await createServer({ server: { port: 5299, host: '127.0.0.1', strictPort: false }, logLevel: 'error' });
await server.listen();
const url = `http://127.0.0.1:${server.config.server.port}/?test&debug`;
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: cfg.resolution.width / 2, height: cfg.resolution.height / 2 } });
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(url);
  await settle(page);
  if (SHOTS) fs.mkdirSync(shotDir, { recursive: true });
  if (ROOMS) await everyRoom(page);
  else await playWalkthrough(page);
  console.log(`PASS ${ROOMS ? 'rooms' : `walkthrough (${walkthrough.length} steps)`}`);
} catch (e) {
  failed = true;
  console.log(`FAIL ${(e as Error).message}`);
} finally {
  // Missing-asset 404s are expected while art is placeholder; other errors are real.
  const real = errors.filter((e) => !/404|Failed to load resource|Failed to process file/.test(e));
  if (real.length) { failed = true; console.log(real.slice(0, 10).join('\n')); }
  await browser.close();
  await server.close();
  process.exit(failed ? 1 : 0);
}

async function settle(page: Page, timeout = 20000) {
  await page.waitForFunction(() => {
    const p = (window as any).__pnc;
    return p && (p.idle() || p.choices().length > 0);
  }, undefined, { timeout });
  await page.waitForTimeout(50);
}

async function playWalkthrough(page: Page) {
  for (const [i, step] of walkthrough.entries()) {
    const label = `#${i + 1} ${JSON.stringify(step)}`;
    try {
      if ('shot' in step) {
        if (SHOTS) await page.screenshot({ path: path.join(shotDir, `${step.shot}.png`) });
        continue;
      }
      if ('expect' in step) {
        const { room, ...cond } = step.expect;
        const ok = await page.evaluate(([room, cond]) => {
          const p = (window as any).__pnc;
          return (!room || p.room === room) && p.met(cond);
        }, [room, cond] as const);
        if (!ok) {
          const s = await page.evaluate(() => { const p = (window as any).__pnc; return { room: p.room, inventory: p.state.inventory, flags: Object.keys(p.state.flags) }; });
          throw new Error(`expectation not met; state: ${JSON.stringify(s)}`);
        }
      } else {
        await page.evaluate((st) => {
          const p = (window as any).__pnc;
          if ('interact' in st) p.interact(st.interact, st.verb);
          else if ('use' in st) p.useItem(st.use, st.on);
          else if ('combine' in st) p.combine(st.combine[0], st.combine[1]);
          else if ('choose' in st) p.choose(st.choose);
        }, step);
        await page.waitForTimeout(100);
        await settle(page);
        // Every item in the bag must have had its icon loaded (or found missing): not a placeholder by mistake.
        const loaded = await page.waitForFunction(() => (window as any).__pnc.unloadedIcons().length === 0, null, { timeout: 3000 }).then(() => true, () => false);
        if (!loaded) throw new Error(`icons never loaded for: ${await page.evaluate(() => (window as any).__pnc.unloadedIcons().join(', '))}`);
      }
      console.log(`ok ${label}`);
    } catch (e) {
      throw new Error(`${label}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
}

async function everyRoom(page: Page) {
  const ids: string[] = await page.evaluate(() => (window as any).__pnc.rooms());
  for (const id of ids) {
    await page.evaluate((id) => (window as any).__pnc.goTo(id), id);
    await page.waitForFunction((id) => (window as any).__pnc?.room === id, id);
    await page.waitForTimeout(300);
    await settle(page);
    const mb = await page.evaluate(() => (window as any).__pnc.textureMB());
    console.log(`ok ${id}: ${mb.toFixed(0)} MB textures`);
    if (mb > cfg.memory.maxTextureMB) throw new Error(`${id}: ${mb.toFixed(0)} MB is over the ${cfg.memory.maxTextureMB} MB limit`);
    if (SHOTS) await page.screenshot({ path: path.join(shotDir, `room-${id}.png`) });
  }
}
