// A CHARACTER ON SCREEN: sprite, animations, facing, walking a route, perspective size and draw order.
//
// Sheets: side-on walks face `artFacing` and are mirrored for the other way; `walkUp`/`walkDown` are
// used when the route goes mostly up or down the screen (falling back to the side walk). Talking
// swaps idle for talk (`talkBack` when facing up). Missing sheets fall back to a placeholder person.
import Phaser from 'phaser';
import type { Character, Facing, Point, Room } from './types';
import { DEPTH, TEST } from './config';
import { animsToLoad, hasTexture, sheetKey } from './assets';
import { placeholderCharacter, PH_FRAMES } from './placeholders';
import { scaleAt } from './nav';
import type { RoomGeo } from './types';
import { gameSpeed } from './speed';

const IDLE_PAUSE: [number, number] = [3, 7]; // seconds between idle plays (AnimDef.pause)

export class Actor {
  sprite: Phaser.GameObjects.Sprite;
  facing: Facing = 'right';
  talking = false;
  private anims = new Map<string, { key: string; scale: number; feet: number; pause: [number, number] | null }>();
  private resting = false; // an idle resting on its first frame between plays (AnimDef.pause)
  private playToken = 0; // bumped by every play(), so a rest's timer knows it's been replaced
  private walkTween: Phaser.Tweens.Tween | null = null;
  private current = '';
  private hold: string | null = null; // an animation held by an `anim` step

  constructor(public scene: Phaser.Scene, public def: Character, room: Room, private geo: RoomGeo, at: Point) {
    this.buildAnimations(room);
    const first = this.anims.get('idle') ?? [...this.anims.values()][0]!;
    this.sprite = scene.add.sprite(at.x, at.y, scene.anims.get(first.key)!.frames[0]!.textureKey!);
    this.sprite.setData('actor', this);
    this.play('idle');
    this.refreshScale();
  }

  get id() { return this.def.id; }
  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  private buildAnimations(room: Room) {
    const scene = this.scene;
    const usable = animsToLoad(room, this.def).filter(([, a]) => hasTexture(scene, sheetKey(a)));
    for (const [name, a] of usable) {
      const key = `${this.id}:${name}`;
      if (!scene.anims.exists(key)) {
        const start = a.firstFrame ?? 0;
        scene.anims.create({
          key,
          frames: scene.anims.generateFrameNumbers(sheetKey(a), { start, end: start + a.frames - 1 }),
          frameRate: a.frameRate,
          repeat: a.repeat ?? -1,
          repeatDelay: a.repeatDelay ?? 0,
        });
      }
      const pause = a.pause === false ? null : a.pause ?? (name === 'idle' || name === 'idleBack' ? IDLE_PAUSE : null);
      this.anims.set(name, { key, scale: a.scale ?? 1, feet: (a.feetY ?? a.frameHeight) / a.frameHeight, pause });
    }
    if (!this.anims.has('idle')) {
      // No art yet: the placeholder person.
      const tex = placeholderCharacter(scene, this.def);
      for (const [name, frames] of Object.entries(PH_FRAMES)) {
        const key = `${this.id}:ph:${name}`;
        if (!scene.anims.exists(key)) {
          scene.anims.create({ key, frames: frames.map((f) => ({ key: tex, frame: f })), frameRate: name === 'talk' ? 8 : 6, repeat: -1 });
        }
        if (!this.anims.has(name)) this.anims.set(name, { key, scale: 1, feet: 0.98, pause: null });
      }
    }
  }

  has(name: string) { return this.anims.has(name); }

  play(name: string, once = false): Promise<void> {
    const a = this.anims.get(name) ?? this.anims.get('idle')!;
    if (!once && name === this.current && this.resting) return Promise.resolve(); // mid-rest: let it rest
    this.current = name;
    this.resting = false;
    const token = ++this.playToken;
    this.sprite.setOrigin(0.5, a.feet);
    if (a.pause && !once) {
      // Play once, rest on the first frame for a random [min, max] s (shorter at a faster game speed), again.
      const cycle = () => {
        if (token !== this.playToken) return;
        this.resting = false;
        this.sprite.play({ key: a.key, repeat: 0 });
        this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
          if (token !== this.playToken) return;
          this.resting = true;
          this.sprite.setFrame(this.sprite.anims.currentAnim!.frames[0].frame.name);
          const [lo, hi] = a.pause!;
          this.scene.time.delayedCall(((lo + Math.random() * (hi - lo)) * 1000) / gameSpeed(), cycle);
        });
      };
      cycle();
    } else this.sprite.play({ key: a.key, repeat: once ? 0 : undefined }, true);
    this.applyFlip();
    this.refreshScale();
    if (!once) return Promise.resolve();
    return new Promise((resolve) => this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => resolve()));
  }

  /** The resting animation: idle, talk, or one held by an `anim` step. */
  settle() {
    if (this.hold) return void this.play(this.hold);
    const back = this.facing === 'up';
    if (this.talking) this.play(back && this.has('talkBack') ? 'talkBack' : 'talk');
    else this.play(back && this.has('idleBack') ? 'idleBack' : 'idle');
  }

  setHold(name: string | null) { this.hold = name; this.settle(); }

  face(dir: Facing) {
    this.facing = dir;
    this.applyFlip();
    if (!this.walkTween) this.settle();
  }

  faceTowards(p: Point) {
    const dx = p.x - this.x, dy = p.y - this.y;
    this.face(Math.abs(dx) >= Math.abs(dy) * 0.6 ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  }

  private applyFlip() {
    const art = this.def.artFacing ?? 'right';
    const side = this.facing === 'left' || this.facing === 'right';
    this.sprite.setFlipX(side && this.facing !== art && !this.current.startsWith('walkUp') && !this.current.startsWith('walkDown'));
  }

  refreshScale() {
    const s = scaleAt(this.y, this.geo.scale) * (this.def.scale ?? 1) * (this.anims.get(this.current)?.scale ?? 1);
    this.sprite.setScale(s);
    this.sprite.setDepth(DEPTH.world + this.y);
  }

  setTalking(on: boolean) {
    this.talking = on;
    if (!this.walkTween) this.settle();
  }

  /** Walk a route (a list of points). Resolves on arrival, or early if stopped. */
  walk(route: Point[], speedOverride?: number): Promise<void> {
    this.stop();
    return new Promise((resolve) => {
      const legs = [...route];
      const next = () => {
        const to = legs.shift();
        if (!to) { this.walkTween = null; this.settle(); return resolve(); }
        const dx = to.x - this.x, dy = to.y - this.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) return next();
        const vertical = Math.abs(dy) > Math.abs(dx) * 1.2;
        this.facing = vertical ? (dy < 0 ? 'up' : 'down') : dx < 0 ? 'left' : 'right';
        const anim = vertical ? (dy < 0 ? 'walkUp' : 'walkDown') : 'walk';
        this.play(this.has(anim) ? anim : 'walk');
        // Speed shrinks with distance into the room, so steps look the same size.
        const midScale = scaleAt((this.y + to.y) / 2, this.geo.scale);
        const speed = (speedOverride ?? this.def.walkSpeed ?? 420) * midScale * gameSpeed() * (TEST ? 8 : 1); // gameSpeed: the Options slider
        this.walkTween = this.scene.tweens.add({
          targets: this.sprite,
          x: to.x,
          y: to.y,
          duration: (len / speed) * 1000,
          onUpdate: () => this.refreshScale(),
          onComplete: next,
          onStop: () => { this.walkTween = null; this.settle(); resolve(); },
        });
      };
      next();
    });
  }

  get walking() { return this.walkTween !== null; }

  stop() {
    if (this.walkTween) {
      const t = this.walkTween;
      this.walkTween = null;
      t.stop();
    }
  }

  place(p: Point, face?: Facing) {
    this.stop();
    this.sprite.setPosition(p.x, p.y);
    if (face) this.facing = face;
    this.settle();
    this.refreshScale();
  }

  /** The top of their head, for speech. */
  headTop(): Point {
    const b = this.sprite.getBounds();
    return { x: this.x, y: b.top };
  }

  destroy() { this.playToken++; this.stop(); this.sprite.destroy(); } // the token cancels a pending idle rest
}
