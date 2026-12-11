// SNAP: a square of the running game at 1:1, for a scene clip (the pnc-scene-clip skill).
//   npm run snap -- --room garden --spot by-pond --id fish-key [--size 768] [--aspect 16:9] [--center x,y] [--face left]
//                   [--flags gotHandle,shedUnlocked] [--items rake] [--hide rake,gnome]
// Stands the player on the spot (facing the spot's way unless --face), sets the flags and bag, hides the UI,
// speech and anything in --hide, and saves art/takes/clips/<id>/start.png (with the player),
// empty.png (without: the difference is the player's outline) and snap.json (where the square is in the room).
// The box is --size pixels tall (and square, or --aspect wide: 16:9 for actions that reach out sideways, a long
// rake, a ladder), centred on --center (room coordinates) or on the player's body.
//   npm run snap -- --id fish-key --check     after `img scene-clip` and the room's `clips` entry: the same set-up
//        from snap.json, then plays the room clip <id> in the game and saves art/takes/clips/<id>/check.jpg
//        (six moments of it, as the player will see them: position, seams, colour).
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, ROOT } from '../lib/config';
import { parseArgs } from '../lib/args';

const { opt, has } = parseArgs(process.argv.slice(2));
const check = has('check');
const saved = check && opt('id') ? JSON.parse(fs.readFileSync(path.join(ROOT, 'art/takes/clips', opt('id')!, 'snap.json'), 'utf8')) : null;
if (saved) { // --check repeats the snap's set-up
  const o = { room: saved.room, spot: saved.spot, flags: saved.flags.join(','), items: saved.items.join(','), hide: saved.hide.join(','), face: saved.face ?? undefined } as Record<string, string | undefined>;
  for (const [k, v] of Object.entries(o)) if (opt(k) === undefined && v) process.argv.push(`--${k}`, v);
}
const room = parseArgs(process.argv.slice(2)).opt('room'), spot = parseArgs(process.argv.slice(2)).opt('spot'), id = opt('id');
if (!room || !spot || !id) {
  console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  process.exit(1);
}
const cfg = loadConfig();
const W = cfg.resolution.width, H = cfg.resolution.height;
const size = Math.min(Number(opt('size', '768')), H);
const [aw, ah] = (opt('aspect') ?? '1:1').split(':').map(Number);
const width = Math.min(Math.round((size * aw) / ah / 2) * 2, W); // even, for video encoders
const list = (k: string) => (opt(k) ?? '').split(',').filter(Boolean);
const out = path.join(ROOT, 'art/takes/clips', id);

const server = await createServer({ server: { port: 5298, host: '127.0.0.1', strictPort: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${server.config.server.port}/?test`);
  const idle = () => page.waitForFunction(() => (window as any).__pnc?.idle(), undefined, { timeout: 20000 });
  await idle();
  await page.evaluate(([r]) => (window as any).__pnc.goTo(r), [room]);
  await page.waitForFunction((r) => (window as any).__pnc?.room === r && (window as any).__pnc.idle(), room, { timeout: 20000 });
  const player = await page.evaluate(([s, face, flags, items, hide]) => {
    const p = (window as any).__pnc;
    for (const f of flags as string[]) p.state.flags[f] = true;
    for (const i of items as string[]) if (!p.state.inventory.includes(i)) p.state.inventory.push(i);
    for (const h of hide as string[]) p.scene.setVisible(h, false);
    p.refresh();
    p.place('player', s, face || undefined);
    p.snapMode(true);
    const a = p.scene.player;
    return { x: a.x, y: a.y, top: a.headTop().y, cam: p.camera() };
  }, [spot, opt('face') ?? '', list('flags'), list('items'), list('hide')] as const);
  await page.waitForTimeout(400); // a few frames to settle (idle animation on its first frame)
  // The square: centred on --center, or on the player's body; kept inside the room.
  if (saved) { // play the clip and grab six moments of the square
    const clip = { x: saved.x - player.cam.x, y: saved.y - player.cam.y, width: saved.width ?? saved.size, height: saved.height ?? saved.size };
    const def = await page.evaluate((c) => (window as any).__pnc.scene.room.clips?.[c], id);
    if (!def) throw new Error(`No clip '${id}' in ${room}'s clips`);
    const ms = (def.frames / def.frameRate) * 1000;
    await page.evaluate((c) => { (window as any).__pnc.scene.clip(c); }, id);
    const shots: Buffer[] = [];
    const t0 = Date.now();
    for (const t of [0.02, 0.2, 0.4, 0.6, 0.8, 0.97]) {
      await page.waitForTimeout(Math.max(0, t * ms - (Date.now() - t0)));
      shots.push(await page.screenshot({ clip }));
    }
    const sharp = (await import('sharp')).default;
    const tw = 256, th = Math.round((256 * clip.height) / clip.width);
    const tiles = await Promise.all(shots.map((b) => sharp(b).resize(tw, th).png().toBuffer()));
    const file = path.join(out, 'check.jpg');
    await sharp({ create: { width: tw * 3, height: th * 2, channels: 3, background: '#000' } })
      .composite(tiles.map((input, i) => ({ input, left: (i % 3) * tw, top: Math.floor(i / 3) * th }))).jpeg({ quality: 80 }).toFile(file);
    console.log(`Saved ${path.relative(ROOT, file)}: six moments of '${id}' playing in ${room} (headless timing is rough)`);
  } else {
  const [cx, cy] = opt('center') ? opt('center')!.split(',').map(Number) : [player.x, (player.top + player.y) / 2];
  const roomW = Math.max(W, (await page.evaluate(() => (window as any).__pnc.scene.room.width ?? 0)) as number);
  const x = Math.round(Math.min(Math.max(cx - width / 2, 0), roomW - width));
  const y = Math.round(Math.min(Math.max(cy - size / 2, 0), H - size));
  const clip = { x: x - player.cam.x, y: y - player.cam.y, width, height: size };
  fs.mkdirSync(out, { recursive: true });
  await page.evaluate(() => (window as any).__pnc.snapMode(true));
  await page.screenshot({ path: path.join(out, 'start.png'), clip });
  await page.evaluate(() => (window as any).__pnc.showPlayer(false));
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(out, 'empty.png'), clip });
  const info = { room, spot, x, y, size, width, height: size, player: { x: Math.round(player.x), y: Math.round(player.y) }, flags: list('flags'), items: list('items'), hide: list('hide'), face: opt('face') ?? null };
  fs.writeFileSync(path.join(out, 'snap.json'), JSON.stringify(info, null, 2) + '\n');
  console.log(`Saved ${path.relative(ROOT, out)}/start.png, empty.png, snap.json: ${width}x${size} at ${x},${y} in ${room} (player at ${info.player.x},${info.player.y})`);
  }
} finally {
  await browser.close();
  await server.close();
}
