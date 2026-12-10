// SOUND: music (crossfaded per room), sound effects, and recorded voices.
//
// Voices are found by who says a line and its exact text (`${who}|${text}`) in
// public/assets/voice/manifest.json, written by `npm run voice -- fetch` (the pnc-voice skill). Change a
// line's words and it simply loses its recording until it's re-recorded. Voices load when said and are
// freed straight after: decoded audio is big, and a room's worth made iPad Safari reload.
import Phaser from 'phaser';
import { MUSIC_FADE_MS, TEST } from './config';
import { ASSET_ROOT, missing } from './assets';
import type { Options } from './save';

let voiceManifest: Record<string, string> = {};
let options: Pick<Options, 'music' | 'sfx' | 'voice'> = { music: 0.6, sfx: 0.9, voice: 1 };
let musicPath: string | null = null;
let music: Phaser.Sound.BaseSound | null = null;
let voice: Phaser.Sound.BaseSound | null = null;
let ambience: Phaser.Sound.BaseSound | null = null;
let ambiencePath: string | null = null;

export function setVolumes(o: Pick<Options, 'music' | 'sfx' | 'voice'>) {
  options = { ...o };
  if (music) (music as Phaser.Sound.WebAudioSound).setVolume(o.music);
  if (ambience) (ambience as Phaser.Sound.WebAudioSound).setVolume(o.sfx * 0.6);
}

export async function loadVoiceManifest() {
  try {
    const r = await fetch(`${ASSET_ROOT}voice/manifest.json`);
    if (r.ok) voiceManifest = await r.json();
  } catch { /* no voices yet */ }
}

export const voiceKey = (who: string, text: string) => `${who}|${text}`;
export const hasVoice = (who: string, text: string) => Boolean(voiceManifest[voiceKey(who, text)]);

/** Load one audio file now (resolves false if it's missing). */
function loadAudio(scene: Phaser.Scene, path: string): Promise<boolean> {
  if (scene.cache.audio.exists(path)) return Promise.resolve(true);
  if (missing.has(path)) return Promise.resolve(false);
  return new Promise((resolve) => {
    scene.load.audio(path, ASSET_ROOT + path);
    const done = () => resolve(scene.cache.audio.exists(path));
    scene.load.once(Phaser.Loader.Events.COMPLETE, done);
    scene.load.start();
  });
}

export async function playMusic(scene: Phaser.Scene, path: string | null | undefined) {
  if (path === 'none') path = null;
  if ((path ?? null) === musicPath) return;
  musicPath = path ?? null;
  const old = music;
  music = null;
  if (old) {
    scene.tweens.add({ targets: old, volume: 0, duration: MUSIC_FADE_MS, onComplete: () => { old.stop(); old.destroy(); } });
  }
  if (!path || TEST) return;
  if (!(await loadAudio(scene, `music/${path}`)) || musicPath !== path) return;
  const next = scene.sound.add(`music/${path}`, { loop: true, volume: 0 });
  next.play();
  music = next;
  scene.tweens.add({ targets: next, volume: options.music, duration: MUSIC_FADE_MS });
}

export async function playAmbience(scene: Phaser.Scene, path: string | null | undefined) {
  if ((path ?? null) === ambiencePath) return; // carries on across rooms that share it
  ambiencePath = path ?? null;
  ambience?.stop();
  ambience?.destroy();
  ambience = null;
  if (!path || TEST) return;
  if (!(await loadAudio(scene, `sfx/${path}`)) || ambiencePath !== path) return;
  ambience = scene.sound.add(`sfx/${path}`, { loop: true, volume: options.sfx * 0.6 });
  ambience.play();
}

export async function playSfx(scene: Phaser.Scene, path: string, volume = 1) {
  if (TEST) return;
  if (await loadAudio(scene, `sfx/${path}`)) scene.sound.play(`sfx/${path}`, { volume: volume * options.sfx });
}

/**
 * Play a line's recording, if there is one. Resolves with its length in ms (0 if there's none), as soon
 * as it starts; `voiceDone()` resolves when it ends.
 */
export async function playVoice(scene: Phaser.Scene, who: string, text: string): Promise<number> {
  stopVoice(scene);
  const file = voiceManifest[voiceKey(who, text)];
  if (!file || TEST) return 0;
  const path = `voice/${file}`;
  if (!(await loadAudio(scene, path))) return 0;
  const s = scene.sound.add(path, { volume: options.voice });
  voice = s;
  s.once(Phaser.Sound.Events.COMPLETE, () => stopVoice(scene));
  s.play();
  return (s.duration || 0) * 1000;
}

export function stopVoice(scene: Phaser.Scene) {
  if (!voice) return;
  const key = voice.key;
  voice.stop();
  voice.destroy();
  voice = null;
  scene.cache.audio.remove(key); // free the decoded audio now
}
