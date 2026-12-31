/**
 * Reader read-aloud players (workspace + audio copies): a voice that never
 * starts, and a native call that never reports back, must be surfaced with a
 * message instead of leaving the player stuck on Pause forever. A hung
 * neural engine must fall back to system speech.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechPlayer as createWorkspacePlayer } from '../src/workspace/speech-player';
import { createSpeechPlayer as createAudioPlayer } from '../src/workspace/audio/speech-player';
import {
  VoiceStudioTtsProvider,
  createMemoryVoiceDisk,
  registerNeuralSpeechProvider,
  setNeuralSpeechEnabled,
} from '../src/workspace/neural-speech';

const g = globalThis as any;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class FakeNode {
  constructor(public textContent: string = '') {}
}

class FakeEl {
  children: (FakeEl | FakeNode)[] = [];
  attributes: Record<string, string> = {};
  listeners: Record<string, ((e: any) => void)[]> = {};
  className = '';
  textContent = '';
  value = '';
  hidden = false;
  constructor(public tag: string) {}
  append(...items: (FakeEl | FakeNode)[]) { this.children.push(...items); }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  addEventListener(type: string, fn: (e: any) => void) { (this.listeners[type] ??= []).push(fn); }
  click() { for (const fn of this.listeners.click ?? []) fn({ preventDefault() {} }); }
}

class FakeUtterance {
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  voice: unknown = undefined;
  rate = 1;
  pitch = 1;
  constructor(public text: string) {}
}

const storageMem = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storageMem.get(key) ?? null,
    setItem: (key: string, value: string) => { storageMem.set(key, value); },
    removeItem: (key: string) => { storageMem.delete(key); },
    clear: () => storageMem.clear(),
    key: () => null,
    length: 0,
  },
});

describe('reader speech players', () => {
  let spoken: FakeUtterance[];
  let fire: ((u: FakeUtterance) => void) | null;
  let nativeCalls: string[];
  let nativeStopped: boolean;
  let saved: Record<string, unknown>;

  function synth() {
    return {
      getVoices: () => [],
      cancel: () => {},
      speak: (u: FakeUtterance) => { spoken.push(u); fire?.(u); },
    };
  }

  function installWindow(withNative: boolean) {
    const win: any = { speechSynthesis: synth() };
    if (withNative) {
      win.AnFAndroid = {
        speakPart: (_text: string, _rate: number, id: string) => { nativeCalls.push(id); },
        stopSpeaking: () => { nativeStopped = true; },
      };
    }
    g.window = win;
  }

  beforeEach(() => {
    spoken = [];
    fire = null;
    nativeCalls = [];
    nativeStopped = false;
    saved = {
      window: g.window,
      document: g.document,
      SpeechSynthesisUtterance: g.SpeechSynthesisUtterance,
    };
    g.document = {
      createElement: (tag: string) => new FakeEl(tag),
      createTextNode: (text: string) => new FakeNode(text),
    };
    g.SpeechSynthesisUtterance = FakeUtterance;
    installWindow(false);
  });
  afterEach(() => {
    g.window = saved.window;
    g.document = saved.document;
    g.SpeechSynthesisUtterance = saved.SpeechSynthesisUtterance;
  });

  function infoAndPlay(player: { root: unknown }) {
    const root = player.root as any;
    return { info: root.children[0] as FakeEl, play: root.children[2] as FakeEl };
  }

  it('workspace player: a voice that never starts reports instead of sticking on Pause', async () => {
    const player = createWorkspacePlayer({ watchdogMs: 50 });
    const { info, play } = infoAndPlay(player);
    player.load('Hello world.');
    assert.equal(play.textContent, 'Pause');
    await sleep(250);
    assert.equal(info.textContent, 'Voice unavailable. Check installed speech data.');
    assert.equal(play.textContent, 'Play');
  });

  it('workspace player: normal speech still completes', async () => {
    fire = (u) => { queueMicrotask(() => u.onstart?.()); queueMicrotask(() => u.onend?.()); };
    const player = createWorkspacePlayer({ watchdogMs: 1000 });
    const { info } = infoAndPlay(player);
    player.load('Hello world.');
    await sleep(200);
    assert.equal(info.textContent, 'Reading complete.');
    assert.equal(spoken.length, 1);
  });

  it('workspace player: a native call that never reports back is surfaced', async () => {
    installWindow(true);
    const player = createWorkspacePlayer({ watchdogMs: 50 });
    const { info, play } = infoAndPlay(player);
    player.load('Hi.');
    await sleep(1200);
    assert.equal(nativeCalls.length, 1, 'the native call was attempted');
    assert.equal(info.textContent, 'Voice unavailable. Check installed speech data.');
    assert.equal(play.textContent, 'Play');
    assert.equal(nativeStopped, true);
  });

  it('workspace player: a hung neural engine falls back to system speech', async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (() => new Promise(() => {})) as any;
      const disk = createMemoryVoiceDisk();
      // The provider outlives the race (500 ms vs 50 ms) so the fallback below proves the player's
      // own neural timeout, not the provider's timeout.
      const provider = new VoiceStudioTtsProvider({ serverUrl: 'http://localhost:3900', timeoutMs: 500 });
      const config = { providerId: 'voicestudio', voiceId: 'alloy', format: 'wav' as const, sampleRate: 22050 };
      registerNeuralSpeechProvider({ disk, provider, config });
      setNeuralSpeechEnabled(true);
      fire = (u) => { queueMicrotask(() => u.onstart?.()); queueMicrotask(() => u.onend?.()); };
      const player = createWorkspacePlayer({ provider, disk, config, neuralTimeoutMs: 50, watchdogMs: 1000 });
      const { info } = infoAndPlay(player);
      player.load('Hello world.');
      // The fallback must already be complete well before the 500 ms provider timeout: that is what
      // proves the player's own 50 ms race fired, rather than the provider timing out on its own.
      await sleep(300);
      assert.equal(spoken.length, 1, 'system speech spoke the sentence after the neural fallback');
      assert.equal(info.textContent, 'Reading complete.');
    } finally {
      globalThis.fetch = originalFetch;
      registerNeuralSpeechProvider(null);
      setNeuralSpeechEnabled(false);
    }
  });

  it('workspace player: stopping during a hung neural sentence speaks nothing afterwards', async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (() => new Promise(() => {})) as any;
      const disk = createMemoryVoiceDisk();
      const provider = new VoiceStudioTtsProvider({ serverUrl: 'http://localhost:3900', timeoutMs: 5000 });
      const config = { providerId: 'voicestudio', voiceId: 'alloy', format: 'wav' as const, sampleRate: 22050 };
      registerNeuralSpeechProvider({ disk, provider, config });
      setNeuralSpeechEnabled(true);
      const player = createWorkspacePlayer({ provider, disk, config, neuralTimeoutMs: 50, watchdogMs: 1000 });
      const { play } = infoAndPlay(player);
      player.load('Hello world.');
      await sleep(10);
      player.stop();
      await sleep(300);
      assert.equal(spoken.length, 0, 'the stale neural timeout must not speak the old sentence after Stop');
      assert.equal(play.textContent, 'Play');
    } finally {
      globalThis.fetch = originalFetch;
      registerNeuralSpeechProvider(null);
      setNeuralSpeechEnabled(false);
    }
  });

  it('workspace player: a failed voice preview is surfaced, not silent', async () => {
    fire = (u) => { queueMicrotask(() => u.onerror?.()); };
    const player = createWorkspacePlayer({ watchdogMs: 1000 });
    const root = player.root as any;
    const info = root.children[0] as FakeEl;
    const preview = root.children[9] as any;
    const clicks = preview.listeners.click;
    assert.equal(clicks?.length, 1, 'preview button registers one click listener');
    clicks[0]({});
    await sleep(50);
    assert.equal(info.textContent, 'Voice unavailable. Check installed speech data.');
  });

  it('audio player: a voice that never starts reports instead of sticking on Pause', async () => {
    const player = createAudioPlayer({ watchdogMs: 50 });
    const { info, play } = infoAndPlay(player);
    player.load('Hello world.');
    assert.equal(play.textContent, 'Pause');
    await sleep(250);
    assert.equal(info.textContent, 'Voice unavailable. Check installed speech data.');
    assert.equal(play.textContent, 'Play');
  });

  it('audio player: a native call that never reports back is surfaced', async () => {
    installWindow(true);
    const player = createAudioPlayer({ watchdogMs: 50 });
    const { info, play } = infoAndPlay(player);
    player.load('Hi.');
    await sleep(1200);
    assert.equal(nativeCalls.length, 1, 'the native call was attempted');
    assert.equal(info.textContent, 'Voice unavailable. Check installed speech data.');
    assert.equal(play.textContent, 'Play');
    assert.equal(nativeStopped, true);
  });
});
