// THE ROOM: draws a room from its data, handles taps, and is the Stage the Director plays steps on.
//
// Sections: lifecycle (preload/create/update) - building (background, props, people) - input (tap,
// hold for the verb coin, drag from the bag) - interactions (look/use/talk/items) - Stage (what steps do).
// Optional modules plug in through src/engine/modules/index.ts; debug tools through src/engine/debug/.
import Phaser from 'phaser';
import type { Facing, Hotspot, Point, Room, RoomCharacter, RoomGeo, Step, Verb } from '../types';
import { WIDTH, HEIGHT, DEPTH, UI, HOLD_MS, DRAG_PX, DEBUG, TEST } from '../config';
import { game } from '../registry';
import { state, met, giveItem } from '../state';
import { NavMesh, pointInPolygon, polygonBottom, polygonCenter } from '../nav';
import { Actor } from '../actor';
import { Director, stepsOf, type Stage } from '../actions';
import { queueRoom, loadItemIcon, missing, trackMissing, releaseUnused, hasTexture, charactersIn, textureMB } from '../assets';
import { placeholderBackground, placeholderItem, placeholderProp } from '../placeholders';
import { playMusic, playAmbience, playSfx, playVoice, stopVoice } from '../audio';
import { save, loadOptions, type Options } from '../save';
import { t, fmt } from '../i18n';
import { SpeechText, readingMs } from '../ui/speech';
import { openVerbCoin, type CoinVerb } from '../ui/verbcoin';
import { showChoices } from '../ui/choices';
import { Bag } from '../ui/inventory';
import { Menu } from '../ui/menu';
import { iconButton, uiText } from '../ui/widgets';
import { theme, UI_ART } from '../ui/theme';
import { runModuleStep, roomModules } from '../modules';
import { attachDebug } from '../debug/debug';

type Thing = { kind: 'hotspot'; h: Hotspot } | { kind: 'actor'; a: Actor; rc: RoomCharacter };

interface Arrival { at?: string | Point; walkIn?: Point; face?: Facing }

export class RoomScene extends Phaser.Scene implements Stage {
  room!: Room;
  geo!: RoomGeo;
  nav!: NavMesh;
  player!: Actor;
  actors = new Map<string, Actor>();
  props = new Map<string, Phaser.GameObjects.Image>();
  director!: Director;
  bag!: Bag;
  options: Options = loadOptions();
  leaving = false;
  editing = false; // the debug geometry editor has the pointer
  pendingChoice: ((i: number) => void) | null = null;
  choiceTexts: string[] = [];

  private arrival: Arrival = {};
  private assetKeys: string[] = [];
  private hidden = new Set<string>();
  private hoverLabel!: Phaser.GameObjects.Text;
  private selectedItem: string | null = null;
  private skipLine: (() => void) | null = null;
  private intent = 0; // bumped by every new tap, so a superseded walk doesn't act on arrival
  private menu: Menu | null = null;
  private insideTriggers = new Set<string>();

  constructor() { super('Room'); }

  // ---------------------------------------------------------------- lifecycle

  init(data: Arrival) {
    this.arrival = data ?? {};
    this.leaving = false;
    this.actors.clear();
    this.props.clear();
    this.hidden.clear();
    this.insideTriggers.clear();
    this.selectedItem = null;
    const entry = game().rooms[state.room];
    if (!entry) throw new Error(`No room "${state.room}" (src/game/rooms/index.ts)`);
    this.room = entry.room;
    this.geo = entry.geo;
  }

  preload() {
    trackMissing(this);
    this.assetKeys = queueRoom(this, this.room.id);
    for (const path of Object.values(UI_ART)) if (!this.textures.exists(path)) this.load.image(path, `assets/${path}`);
  }

  create() {
    releaseUnused(this, [...this.assetKeys, ...Object.values(UI_ART)]);
    this.nav = new NavMesh(this.geo.walk, this.geo.blocks);
    this.director = new Director(this);
    const width = this.room.width ?? WIDTH;
    this.cameras.main.setBounds(0, 0, width, HEIGHT);

    this.buildBackground();
    this.buildProps();
    this.buildPeople();
    this.buildUi();
    this.setUpInput();
    roomModules(this);
    if (DEBUG) attachDebug(this);
    this.exposeTestApi();

    playMusic(this, this.room.music ?? null);
    playAmbience(this, this.room.ambience ?? null);
    this.cameras.main.fadeIn(TEST ? 1 : 350, 0, 0, 0);
    this.arrive();
  }

  update(_time: number, delta: number) {
    state.playMs += delta;
    if (this.player?.walking) this.checkTriggers();
  }

  // ---------------------------------------------------------------- building

  private buildBackground() {
    const key = hasTexture(this, this.room.background) ? this.room.background : placeholderBackground(this, this.room, this.geo);
    this.add.image(0, 0, key).setOrigin(0).setDepth(DEPTH.background);
    if (!hasTexture(this, this.room.background)) {
      // No painting yet: outline the hotspots so the room can be played (not those a prop already shows).
      const g = this.add.graphics().setDepth(DEPTH.back);
      const drawn = new Set((this.room.props ?? []).map((p) => p.hotspot));
      for (const h of this.room.hotspots ?? []) {
        const poly = this.geo.hotspots[h.id];
        if (!poly || drawn.has(h.id)) continue;
        g.fillStyle(h.exit ? 0x2b2b44 : 0x6b4a2b, 0.45).lineStyle(3, 0xffffff, 0.5);
        g.fillPoints(toPoints(poly), true).strokePoints(toPoints(poly), true);
        const c = polygonCenter(poly);
        this.add.text(c.x, c.y, h.name, { fontFamily: theme.uiFont, fontSize: '26px', color: '#fff', stroke: '#000', strokeThickness: 5 })
          .setOrigin(0.5).setDepth(DEPTH.back + 1).setName(`label:${h.id}`);
      }
    }
  }

  private buildProps() {
    for (const p of this.room.props ?? []) {
      let key = p.image;
      if (!hasTexture(this, key)) {
        if (!p.placeholder) continue;
        key = placeholderProp(this, p.id, p.placeholder.w, p.placeholder.h, p.placeholder.color);
      }
      const img = this.add.image(p.x, p.y, key).setOrigin(0).setAlpha(p.alpha ?? 1);
      const layer = p.layer ?? 'back';
      img.setDepth(layer === 'front' ? DEPTH.front : layer === 'back' ? DEPTH.back : DEPTH.world + layer);
      if (p.parallax) img.setScrollFactor(p.parallax, 1);
      this.props.set(p.id, img);
    }
    this.refreshProps();
  }

  private buildPeople() {
    const start = this.arrival.walkIn ?? (this.arrival.at ? this.point(this.arrival.at) : state.position ?? this.spot('start'));
    this.player = new Actor(this, game().characters[game().player], this.room, this.geo, start);
    this.player.face(this.arrival.face ?? (this.arrival.at ? this.spotFace(this.arrival.at) : undefined) ?? state.facing);
    this.actors.set(game().player, this.player);
    if ((this.room.width ?? WIDTH) > WIDTH) this.cameras.main.startFollow(this.player.sprite, true, 0.08, 0);
    this.refreshPeople();
  }

  private refreshPeople() {
    for (const rc of this.room.characters ?? []) {
      const want = met(rc) && !this.hidden.has(rc.id);
      const have = this.actors.get(rc.id);
      if (want && !have) {
        const a = new Actor(this, game().characters[rc.id], this.room, this.geo, this.point(rc.at));
        a.face(rc.face ?? this.spotFace(rc.at) ?? 'left');
        this.actors.set(rc.id, a);
      } else if (!want && have) {
        have.destroy();
        this.actors.delete(rc.id);
      }
    }
    this.player.sprite.setVisible(!this.hidden.has(game().player));
  }

  private refreshProps() {
    for (const p of this.room.props ?? []) {
      const linked = p.hotspot ? this.room.hotspots?.find((h) => h.id === p.hotspot) : undefined;
      this.props.get(p.id)?.setVisible(met(p) && !this.hidden.has(p.id) && (!linked || this.hotspotLive(linked)));
    }
  }

  private buildUi() {
    const m = 90 * UI;
    iconButton(this, m, HEIGHT - m, UI_ART.bag, 'Bag', () => this.bag.toggle());
    iconButton(this, WIDTH - m, m, UI_ART.settings, 'Menu', () => this.openMenu());
    iconButton(this, WIDTH - m * 2.6, m, UI_ART.hint, '?', () => this.showHints(), theme.icon * 0.8);
    this.hoverLabel = uiText(this, 0, 0, '', theme.labelPx).setOrigin(0.5, 1).setDepth(DEPTH.ui + 10);
    this.bag = new Bag(this, {
      items: () => state.inventory,
      icon: (id) => this.itemIcon(id),
      name: (id) => t(game().items[id]?.name ?? id),
      look: (id) => this.lookAtItem(id),
      select: (id) => { this.selectedItem = id; },
      combine: (a, b) => this.combine(a, b),
      useAt: (id, x, y) => { const th = this.thingAt(x, y); if (th) this.interact(th, 'use', id); },
      targetName: (x, y) => { const th = this.thingAt(x, y); return th ? this.thingName(th) : null; },
    });
  }

  itemIcon(id: string): string {
    const it = game().items[id];
    return it && hasTexture(this, it.icon) ? it.icon : placeholderItem(this, id, it?.name ?? id);
  }

  // ---------------------------------------------------------------- arriving

  private async arrive() {
    if (this.arrival.walkIn && this.arrival.at) await this.walk(game().player, this.arrival.at);
    const key = this.room.id;
    if (!state.visited[key]) {
      state.visited[key] = true;
      await this.director.run(this.room.firstVisit);
    }
    await this.director.run(stepsOf(this.room.onEnter));
    if (!this.leaving) this.autosave();
  }

  private autosave() {
    state.position = { x: this.player.x, y: this.player.y };
    this.thumbnail((thumb) => save('auto', thumb ?? undefined));
  }

  /** A small JPEG of the screen, for save slots. */
  thumbnail(done: (dataUrl: string | null) => void) {
    if (TEST) return done(null);
    this.game.renderer.snapshot((img) => {
      try {
        const c = document.createElement('canvas');
        c.width = 320; c.height = Math.round((320 * HEIGHT) / WIDTH);
        c.getContext('2d')!.drawImage(img as HTMLImageElement, 0, 0, c.width, c.height);
        done(c.toDataURL('image/jpeg', 0.7));
      } catch { done(null); }
    });
  }

  // ---------------------------------------------------------------- input

  private setUpInput() {
    this.input.mouse?.disableContextMenu();
    let down: { x: number; y: number; time: number; hold: Phaser.Time.TimerEvent } | null = null;

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.menu || this.editing) return;
      if (this.director.busy || this.pendingChoice) { this.skipLine?.(); return; }
      if (this.bag.open) { this.bag.close(); return; }
      if (p.rightButtonDown()) {
        const th = this.thingAt(p.worldX, p.worldY);
        if (th) this.interact(th, 'look');
        return;
      }
      const hold = this.time.delayedCall(HOLD_MS, () => {
        down = null;
        const th = this.thingAt(p.worldX, p.worldY);
        if (th) openVerbCoin(this, p.x, p.y, this.verbsFor(th), (v) => this.interact(th, v));
      });
      down = { x: p.x, y: p.y, time: p.downTime, hold };
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (down && Math.hypot(p.x - down.x, p.y - down.y) > DRAG_PX) { down.hold.remove(); down = null; }
      this.updateHover(p);
    });

    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!down || this.editing) return;
      down.hold.remove();
      down = null;
      this.tap(p.worldX, p.worldY);
    });
  }

  private tap(x: number, y: number) {
    const th = this.thingAt(x, y);
    if (this.selectedItem) {
      const item = this.selectedItem;
      this.selectedItem = null;
      this.hoverLabel.setText('');
      if (th) this.interact(th, 'use', item);
      return;
    }
    if (th) return this.interact(th, this.defaultVerb(th), undefined, { x, y });
    const id = ++this.intent;
    this.player.walk(this.nav.findPath(this.player, { x, y })).then(() => {
      if (id === this.intent) state.position = { x: this.player.x, y: this.player.y };
    });
  }

  private updateHover(p: Phaser.Input.Pointer) {
    if (p.wasTouch && !this.selectedItem) return void this.hoverLabel.setText('');
    const th = this.director.busy ? null : this.thingAt(p.worldX, p.worldY);
    const item = this.selectedItem ? t(game().items[this.selectedItem]?.name ?? '') : null;
    const text = item ? (th ? fmt('Use {a} on {b}', { a: item, b: this.thingName(th) }) : fmt('Use {a}...', { a: item })) : th ? this.thingName(th) : '';
    this.hoverLabel.setText(text).setPosition(Phaser.Math.Clamp(p.x, 200 * UI, WIDTH - 200 * UI), Math.max(p.y - 30 * UI, 60 * UI));
  }

  /** What's at a point in the room: a person (drawn on top) or the topmost hotspot. */
  thingAt(x: number, y: number): Thing | null {
    const people = [...this.actors.values()].filter((a) => a !== this.player && a.sprite.visible)
      .sort((a, b) => b.sprite.depth - a.sprite.depth);
    for (const a of people) {
      if (a.sprite.getBounds().contains(x, y)) {
        const rc = this.room.characters!.find((c) => c.id === a.id)!;
        return { kind: 'actor', a, rc };
      }
    }
    const spots = [...(this.room.hotspots ?? [])].reverse();
    for (const h of spots) {
      const poly = this.geo.hotspots[h.id];
      if (poly && this.hotspotLive(h) && pointInPolygon(x, y, poly)) return { kind: 'hotspot', h };
    }
    return null;
  }

  hotspotLive(h: Hotspot) {
    return met(h) && !this.hidden.has(h.id) && !(h.pickup && state.pickedUp[`${this.room.id}:${h.id}`]);
  }

  private thingName(th: Thing) {
    return t(th.kind === 'actor' ? game().characters[th.a.id].name : th.h.name);
  }

  private defaultVerb(th: Thing): Verb | 'exit' {
    if (th.kind === 'actor') return th.rc.talk ? 'talk' : 'look';
    return th.h.default ?? (th.h.exit ? 'exit' : th.h.pickup ? 'use' : 'look');
  }

  private verbsFor(th: Thing): CoinVerb[] {
    const name = this.thingName(th);
    const v: CoinVerb[] = [{ id: 'look', label: fmt('Look at {a}', { a: name }) }];
    if (th.kind === 'actor') {
      v.push({ id: 'use', label: fmt('Use {a}', { a: name }) });
      if (th.rc.talk) v.push({ id: 'talk', label: fmt('Talk to {a}', { a: name }) });
    } else {
      const h = th.h;
      v.push({ id: 'use', label: h.exit ? fmt('Go to {a}', { a: name }) : h.pickup ? fmt('Pick up {a}', { a: name }) : fmt('Use {a}', { a: name }) });
      if (h.talk) v.push({ id: 'talk', label: fmt('Talk to {a}', { a: name }) });
    }
    return v;
  }

  // ---------------------------------------------------------------- interactions

  /** Walk to a thing, face it, then do the verb (or use an item on it). */
  async interact(th: Thing, verb: Verb | 'exit', item?: string, tapAt?: Point) {
    const id = ++this.intent;
    const stand = this.standPoint(th, tapAt);
    if (stand) await this.player.walk(this.nav.findPath(this.player, stand));
    if (id !== this.intent || this.leaving) return; // the player tapped something else meanwhile
    state.position = { x: this.player.x, y: this.player.y };
    if (th.kind === 'actor') this.player.faceTowards(th.a);
    else if (th.h.face) this.player.face(th.h.face);
    else if (stand) this.player.faceTowards(polygonCenter(this.geo.hotspots[th.h.id]));
    this.hoverLabel.setText('');

    const fb = game().fallback;
    const pick = (lines: string[]) => [{ say: lines[Math.floor(Math.random() * lines.length)] }] as Step[];
    if (item) {
      const uses = th.kind === 'actor' ? th.rc.uses : th.h.uses;
      const u = uses?.find((x) => x.item === item && met(x));
      return this.director.run(u ? u.steps : pick(fb.useItem));
    }
    if (th.kind === 'actor') {
      const ch = game().characters[th.a.id];
      if (th.rc.talk && th.a !== this.player) th.a.faceTowards(this.player);
      if (verb === 'talk' && th.rc.talk) return this.director.dialogue(th.rc.talk);
      if (verb === 'look') return this.director.run(stepsOf(th.rc.look) ?? [{ say: fmt("It's {a}.", { a: t(ch.name) }) }]);
      return this.director.run(pick(fb.use));
    }
    const h = th.h;
    if (verb === 'exit' || (verb === 'use' && h.exit)) return this.exit(h);
    if (verb === 'look') return this.director.run(stepsOf(h.look) ?? pick(fb.look));
    if (verb === 'talk') return this.director.run(stepsOf(h.talk) ?? pick(fb.talk));
    if (h.pickup) {
      const before = stepsOf(h.use);
      if (before) await this.director.run(before);
      if (this.leaving) return;
      state.pickedUp[`${this.room.id}:${h.id}`] = true;
      giveItem(h.pickup);
      this.itemGained(h.pickup);
      this.refresh();
      return;
    }
    return this.director.run(stepsOf(h.use) ?? pick(fb.use));
  }

  private async exit(h: Hotspot) {
    const e = h.exit!;
    if (e.leaveTo) await this.player.walk([e.leaveTo]);
    this.goTo(e.to, e.at, e.walkIn, e.face);
  }

  /** Where to stand to use a thing (null = do it from here). */
  private standPoint(th: Thing, tapAt?: Point): Point | null {
    if (th.kind === 'actor') {
      const side = this.player.x < th.a.x ? -1 : 1;
      return this.nav.nearestWalkable({ x: th.a.x + side * 170 * th.a.sprite.scaleX, y: th.a.y });
    }
    const w = th.h.walkTo;
    if (w === 'none') return null;
    if (w === 'tap' && tapAt) return this.nav.nearestWalkable(tapAt);
    if (w && w !== 'tap') return this.point(w);
    const poly = this.geo.hotspots[th.h.id];
    return this.nav.nearestWalkable({ x: polygonCenter(poly).x, y: polygonBottom(poly) + 12 });
  }

  lookAtItem(id: string) {
    const it = game().items[id];
    this.director.run(stepsOf(it?.look) ?? [{ say: fmt("It's {a}.", { a: t(it?.name ?? id) }) }]);
  }

  combine(a: string, b: string) {
    const c = game().combinations.find((x) => (x.items[0] === a && x.items[1] === b) || (x.items[0] === b && x.items[1] === a));
    const fb = game().fallback.useItem;
    this.director.run(c ? c.steps : [{ say: fb[Math.floor(Math.random() * fb.length)] }]);
  }

  private checkTriggers() {
    for (const tr of this.room.triggers ?? []) {
      const poly = this.geo.triggers?.[tr.id];
      if (!poly) continue;
      const inside = pointInPolygon(this.player.x, this.player.y, poly);
      const was = this.insideTriggers.has(tr.id);
      if (inside && !was) {
        this.insideTriggers.add(tr.id);
        const onceKey = `trigger:${this.room.id}:${tr.id}`;
        if (met(tr) && !(tr.once && state.flags[onceKey])) {
          if (tr.once) state.flags[onceKey] = true;
          this.player.stop();
          this.intent++;
          this.director.run(tr.steps);
        }
      } else if (!inside && was) this.insideTriggers.delete(tr.id);
    }
  }

  private showHints() {
    const g = this.add.graphics().setDepth(DEPTH.ui - 1);
    g.lineStyle(5 * UI, 0xffd76a, 0.9);
    for (const h of this.room.hotspots ?? []) {
      const poly = this.geo.hotspots[h.id];
      if (poly && this.hotspotLive(h)) g.strokePoints(toPoints(poly), true);
    }
    for (const a of this.actors.values()) if (a !== this.player) g.strokeRectShape(a.sprite.getBounds());
    this.tweens.add({ targets: g, alpha: 0, delay: 1200, duration: 500, onComplete: () => g.destroy() });
  }

  private openMenu() {
    if (this.menu) return;
    this.thumbnail((thumb) => {
      this.menu = new Menu(this, {
        options: this.options,
        thumbnail: thumb,
        afterLoad: () => { this.menu = null; this.scene.restart({}); },
        toTitle: () => { this.menu = null; this.scene.start('Title'); },
        onClose: () => { this.menu = null; },
      });
    });
  }

  // ---------------------------------------------------------------- Stage (what steps do)

  /** A spot id ('by-door') or a point. */
  point(p: string | Point): Point {
    return typeof p === 'string' ? this.spot(p) : p;
  }

  spot(id: string): Point {
    const s = this.geo.spots[id];
    if (!s) {
      console.warn(`Room ${this.room.id}: no spot "${id}"`);
      return this.nav.nearestWalkable({ x: WIDTH / 2, y: HEIGHT * 0.85 });
    }
    return { x: s.x, y: s.y };
  }

  private spotFace(p: string | Point): Facing | undefined {
    return typeof p === 'string' ? this.geo.spots[p]?.face : undefined;
  }

  private actor(id: string): Actor | undefined {
    return this.actors.get(id === 'player' ? game().player : id);
  }

  async say(who: string, text: string, at?: Point, anim?: string): Promise<void> {
    if (who === 'narrator') return this.narrate(text);
    const a = at ? undefined : this.actor(who);
    const color = game().characters[who]?.color ?? '#ffffff';
    const line = new SpeechText(this, t(text), color, a ? () => a.headTop() : at ? () => at : null, this.options.textScale);
    if (a) { if (anim) a.setHold(anim); a.setTalking(true); }
    const voiceMs = await playVoice(this, who, text);
    await this.hold(TEST ? 20 : Math.max(voiceMs + 150, voiceMs ? 600 : readingMs(text)));
    stopVoice(this);
    line.destroy();
    if (a) { a.setTalking(false); if (anim) a.setHold(null); }
  }

  async narrate(text: string): Promise<void> {
    const line = new SpeechText(this, t(text), '#f4ecd8', null, this.options.textScale);
    const voiceMs = await playVoice(this, 'narrator', text);
    await this.hold(TEST ? 20 : Math.max(voiceMs + 150, voiceMs ? 600 : readingMs(text)));
    stopVoice(this);
    line.destroy();
  }

  /** Wait, unless the player taps to skip. */
  private hold(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = this.time.delayedCall(ms, () => { this.skipLine = null; resolve(); });
      this.skipLine = () => { timer.remove(); this.skipLine = null; resolve(); };
    });
  }

  async walk(who: string, to: string | Point) {
    const a = this.actor(who);
    if (!a) return;
    const p = this.point(to);
    await a.walk(this.nav.findPath(a, p));
    const f = typeof to === 'string' ? this.spotFace(to) : undefined;
    if (f) a.face(f);
    if (a === this.player) state.position = { x: a.x, y: a.y };
  }

  face(who: string, to: Facing | string) {
    const a = this.actor(who);
    if (!a) return;
    if (['left', 'right', 'up', 'down'].includes(to)) return a.face(to as Facing);
    const other = this.actor(to);
    if (other) return a.faceTowards(other);
    const poly = this.geo.hotspots[to];
    if (poly) a.faceTowards(polygonCenter(poly));
  }

  place(who: string, at: string | Point, face?: Facing) {
    this.actor(who)?.place(this.point(at), face ?? this.spotFace(at));
  }

  async anim(who: string, anim: string, once: boolean) {
    const a = this.actor(who);
    if (!a) return;
    if (once) { await a.play(anim, true); a.settle(); } else a.setHold(anim === 'idle' ? null : anim);
  }

  /** Play one of the room's scene clips once, hiding the player (and `hide`) while it runs. */
  async clip(id: string, extraHide: string[] = []) {
    const c = this.room.clips?.[id];
    if (!c) return console.warn(`clip: no clip "${id}" in ${this.room.id}`);
    if (!hasTexture(this, c.atlas)) return console.warn(`clip: ${c.atlas} isn't loaded`);
    const key = `clip:${this.room.id}:${id}`;
    if (!this.anims.exists(key)) {
      this.anims.create({ key, frames: this.anims.generateFrameNames(c.atlas, { prefix: 'f', start: 0, end: c.frames - 1, zeroPad: 3 }), frameRate: c.frameRate, repeat: 0 });
    }
    // Hide sprites directly (not via `hidden`, which removes people) and put back exactly what was shown.
    const sprites = [game().player, ...(c.hide ?? []), ...extraHide]
      .map((h) => (this.actor(h)?.sprite ?? this.props.get(h)) as Phaser.GameObjects.Components.Visible | undefined)
      .filter((o): o is Phaser.GameObjects.Components.Visible => Boolean(o?.visible));
    // Just under the foreground cut-outs, which are snapped into the clip anyway.
    const sprite = this.add.sprite(c.x, c.y, c.atlas, 'f000').setOrigin(0).setScale(c.scale ?? 1).setDepth(DEPTH.front - 1);
    sprites.forEach((o) => o.setVisible(false));
    await new Promise<void>((done) => {
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => done());
      sprite.play(key);
    });
    sprites.forEach((o) => o.setVisible(true));
    sprite.destroy();
    this.refresh();
  }

  setVisible(id: string, on: boolean) {
    if (on) this.hidden.delete(id); else this.hidden.add(id);
    this.refresh();
  }

  goTo(room: string, at?: string | Point, walkIn?: Point, face?: Facing) {
    if (!game().rooms[room]) return console.warn(`goTo: no room "${room}"`);
    if (this.leaving) return;
    this.leaving = true;
    this.intent++;
    state.facing = this.player.facing;
    state.room = room;
    state.position = null;
    this.cameras.main.fadeOut(TEST ? 1 : 300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ at: at ?? 'start', walkIn, face }));
  }

  refresh() {
    this.refreshProps();
    this.refreshPeople();
    for (const h of this.room.hotspots ?? []) {
      (this.children.getByName(`label:${h.id}`) as Phaser.GameObjects.Text | null)?.setVisible(this.hotspotLive(h));
    }
  }

  async itemGained(id: string) {
    if (game().sounds?.pickup) this.sfx(game().sounds!.pickup!); // every pickup and giveItem comes through here
    await loadItemIcon(this, id); // given mid-room (dialogue, combination, giveItem): its icon may not be loaded yet
    if (!this.scene.isActive()) return;
    const icon = this.add.image(this.player.x, this.player.headTop().y, this.itemIcon(id)).setDepth(DEPTH.ui);
    const cam = this.cameras.main;
    this.tweens.add({
      targets: icon, x: cam.scrollX + 90 * UI, y: cam.scrollY + HEIGHT - 90 * UI, scale: 0.4, duration: TEST ? 1 : 700, ease: 'Cubic.easeIn',
      onComplete: () => icon.destroy(),
    });
  }

  sfx(path: string, volume?: number) { playSfx(this, path, volume); }
  setMusic(path: string | null) { playMusic(this, path); }

  choose(texts: string[]): Promise<number> {
    this.choiceTexts = texts;
    return showChoices(this, texts.map((x) => t(x)), this.options.textScale);
  }

  shake(ms: number, strength = 0.006) {
    if (!this.options.reduceFlashing) this.cameras.main.shake(ms, strength);
  }

  fade(dir: 'in' | 'out', ms = 600): Promise<void> {
    return new Promise((resolve) => {
      const cam = this.cameras.main;
      if (dir === 'out') { cam.fadeOut(TEST ? 1 : ms, 0, 0, 0); cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => resolve()); }
      else { cam.fadeIn(TEST ? 1 : ms, 0, 0, 0); cam.once(Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE, () => resolve()); }
    });
  }

  theEnd(text: string) {
    state.flags.__theEnd = true;
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 0.8).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.modal);
    this.add.text(WIDTH / 2, HEIGHT / 2, t(text), { fontFamily: theme.font, fontSize: `${Math.round(72 * UI)}px`, color: theme.text, align: 'center', wordWrap: { width: WIDTH * 0.7 } })
      .setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH.modal + 1);
    this.time.delayedCall(TEST ? 10 : 4000, () => this.input.once('pointerup', () => this.scene.start('Title')));
  }

  script(name: string) { return this.room.scripts?.[name]; }
  module(step: Step & { module: string }) { return runModuleStep(this, step); }

  // ---------------------------------------------------------------- testing

  /** window.__pnc: what the playtest (tools/test) and debug console drive the game with. */
  private exposeTestApi() {
    const scene = this;
    (window as unknown as { __pnc: unknown }).__pnc = {
      scene,
      state,
      get room() { return state.room; },
      idle: () => !scene.leaving && scene.director.busy === 0 && !scene.player.walking && !scene.pendingChoice && scene.scene.isActive(),
      choosing: () => Boolean(scene.pendingChoice),
      choices: () => (scene.pendingChoice ? scene.choiceTexts : []),
      choose: (text: string) => {
        const i = scene.choiceTexts.findIndex((c) => c.startsWith(text));
        if (!scene.pendingChoice || i < 0) throw new Error(`No choice "${text}" (showing: ${scene.choiceTexts.join(' | ')})`);
        scene.pendingChoice(i);
      },
      met: (c: Parameters<typeof met>[0]) => met(c),
      // Items in the bag whose icon was never even tried (it would show a placeholder though the file may exist).
      unloadedIcons: () => state.inventory.filter((id) => { const i = game().items[id]?.icon; return i && !scene.textures.exists(i) && !missing.has(i); }),
      skip: () => scene.skipLine?.(),
      interact: (id: string, verb: Verb | 'exit' = 'use') => {
        const h = scene.room.hotspots?.find((x) => x.id === id);
        const a = scene.actors.get(id);
        const th: Thing | null = h ? { kind: 'hotspot', h } : a ? { kind: 'actor', a, rc: scene.room.characters!.find((c) => c.id === id)! } : null;
        if (!th) throw new Error(`Nothing called "${id}" in ${state.room}`);
        if (th.kind === 'hotspot' && !scene.hotspotLive(th.h)) throw new Error(`"${id}" isn't available now`);
        scene.interact(th, verb);
      },
      useItem: (item: string, on: string) => {
        if (!state.inventory.includes(item)) throw new Error(`"${item}" isn't in the bag`);
        const h = scene.room.hotspots?.find((x) => x.id === on);
        const a = scene.actors.get(on);
        const th: Thing | null = h ? { kind: 'hotspot', h } : a ? { kind: 'actor', a, rc: scene.room.characters!.find((c) => c.id === on)! } : null;
        if (!th) throw new Error(`Nothing called "${on}" in ${state.room}`);
        scene.interact(th, 'use', item);
      },
      combine: (a: string, b: string) => scene.combine(a, b),
      walkTo: (x: number, y: number) => scene.tap(x, y),
      goTo: (room: string, at?: string) => scene.goTo(room, at),
      textureMB: () => textureMB(scene),
      // For snaps (npm run snap): stand someone somewhere, re-show after flag changes, hide the UI, the player.
      place: (who: string, at: string, face?: Facing) => scene.place(who, at, face),
      refresh: () => scene.refresh(),
      snapMode: (on: boolean) => {
        for (const o of scene.children.list as (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Depth & Phaser.GameObjects.Components.Visible)[]) {
          if (o.depth >= DEPTH.speech) o.setVisible(!on);
        }
      },
      showPlayer: (on: boolean) => scene.player.sprite.setVisible(on),
      camera: () => ({ x: scene.cameras.main.scrollX, y: scene.cameras.main.scrollY }),
      people: () => charactersIn(scene.room),
      rooms: () => Object.keys(game().rooms),
    };
  }
}

const toPoints = (poly: number[]) => {
  const out: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < poly.length; i += 2) out.push(new Phaser.Math.Vector2(poly[i], poly[i + 1]));
  return out;
};
