import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { inferenceLabel, createJarvisCommandDesk } from '../src/workspace/jarvis/jarvis-command-desk';
import { engineResidencyNote } from '../src/workspace/first-run-setup';
import { runKevoSelfTest } from '../src/workspace/jarvis/kevo-selftest';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { KevoEarsListener } from '../src/workspace/jarvis/voice/kevo-ears-listener';
import { Bridge } from '../src/core/bridge';

// Edges for the TypeScript side of #396 "honest engine label": nothing in the
// UI or the self-test report says CPU unless the engine said CPU. The Rust side
// (pinned CPU launch on low RAM, local_ai.rs) is not run here. (Grok, Test Writer)

const GIB = 1073741824;
const B = Bridge as any;
const saved = { ...B };
afterEach(() => { Object.assign(B, saved); });

describe('#396 inferenceLabel', () => {
  it('an empty device string is not a device', () => {
    assert.equal(inferenceLabel(''), 'Local');
  });

  it('passes through whatever the engine reported, CPU fallback included', () => {
    assert.equal(inferenceLabel('CPU'), 'Local CPU');
    assert.equal(inferenceLabel('GPU (Vulkan)'), 'Local GPU (Vulkan)');
  });

  it('the Rust placeholder "Local" (nothing launched yet) is not doubled', () => {
    assert.equal(inferenceLabel('Local'), 'Local');
    assert.doesNotMatch(inferenceLabel('Local'), /Local Local/);
  });
});

describe('#396 engineResidencyNote device', () => {
  it('a running engine that reports no device never reads as CPU', () => {
    const note = engineResidencyNote({ running: true, tier: '4B routine', residentBytes: 2.9 * GIB }, 4 * GIB);
    assert.doesNotMatch(note, /CPU/);
    assert.match(note, /^Engine local · 4B routine · resident 2\.9 GB$/);
  });

  it('the pinned low-RAM launch reports CPU and the note says CPU', () => {
    const note = engineResidencyNote({ running: true, device: 'CPU', tier: '4B routine', residentBytes: 2.9 * GIB, context: 4096, loadMode: 'mmap+mlock' }, 0.5 * GIB);
    assert.match(note, /^Engine CPU · 4B routine · resident 2\.9 GB · ctx 4096 · load mmap\+mlock/);
    assert.match(note, /Low free RAM/);
  });
});

describe('#396 self-test report device', () => {
  function deps() {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, dryRun: true, openApp: async (n: string) => n, announce: () => {} } as any);
    const listener = new KevoEarsListener({ eventSource: { onEvent: () => {}, start: async () => {}, stop: async () => {} } } as any);
    B.kevoSelftestGetClips = async () => JSON.stringify({ version: 1, clips: [] });
    B.systemStats = async () => ({ os: 'Windows_NT', cpuCores: 4 });
    B.kevoGraphicsCard = async () => 'Intel UHD Graphics';
    B.kevoSelftestSaveResult = async () => '~/AnF-Kevo/selftest-test.json';
    B.kevoEarsStart = async () => {};
    return {
      agent, listener,
      playClipAudio: async () => {},
      appVersion: '0.1.67',
      sleepMs: async () => {},
      simulateTimerFire: true,
      onIdleCpuMeasure: async () => 0.5,
      onOwnVoiceMeasure: async () => true,
      onBargeInMeasure: async () => 140,
    } as any;
  }

  it('records the device the engine reports', async () => {
    const d = deps();
    B.kevoModelDevice = async () => 'GPU (Vulkan)';
    assert.equal((await runKevoSelfTest(d)).device, 'GPU (Vulkan)');
  });

  it('records "Local", not CPU, when the bridge answers nothing (plain browser or failed call)', async () => {
    const d = deps();
    B.kevoModelDevice = async () => null;
    assert.equal((await runKevoSelfTest(d)).device, 'Local');
  });

  it('records "Local" when the build has no device command at all', async () => {
    const d = deps();
    B.kevoModelDevice = undefined;
    assert.equal((await runKevoSelfTest(d)).device, 'Local');
  });
});

class FakeEl {
  children: FakeEl[] = [];
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  listeners: Record<string, ((e: unknown) => void)[]> = {};
  classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
  className = ''; textContent = ''; innerHTML = ''; value = ''; hidden = false; disabled = false;
  constructor(public tag: string) {}
  append(...c: (FakeEl | string)[]) {
    for (const item of c) {
      if (typeof item === 'string') { const t = new FakeEl('span'); t.textContent = item; this.children.push(t); } else this.children.push(item);
    }
  }
  prepend(...c: (FakeEl | string)[]) { for (const item of c.reverse()) { if (typeof item === 'string') { const t = new FakeEl('span'); t.textContent = item; this.children.unshift(t); } else this.children.unshift(item); } }
  appendChild(c: FakeEl) { this.children.push(c); return c; }
  replaceChildren(...c: FakeEl[]) { this.children = c; }
  setAttribute(k: string, v: string) { (this as any)[k] = v; }
  remove() {}
  get lastElementChild() { return this.children[this.children.length - 1] ?? null; }
  addEventListener(type: string, fn: (e: unknown) => void) { (this.listeners[type] ??= []).push(fn); }
  all(): FakeEl[] { return [this, ...this.children.flatMap((c) => c.all())]; }
}

function setupDom() {
  const g = globalThis as any;
  g.window = { matchMedia: () => ({ matches: false }) };
  g.document = { createElement: (tag: string) => new FakeEl(tag), getElementById: () => null, head: new FakeEl('head'), hidden: false, listeners: {} as Record<string, unknown[]>, addEventListener(t: string, fn: unknown) { ((this as any).listeners[t] ??= []).push(fn); }, removeEventListener(t: string, fn: unknown) { (this as any).listeners[t] = ((this as any).listeners[t] ?? []).filter((f: unknown) => f !== fn); } };
}

async function inferenceShown(): Promise<string[]> {
  setupDom();
  const desk = createJarvisCommandDesk({ log: { append: async () => {}, save: async () => '', openFolder: async () => {} } } as any);
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
  const html = (desk.root as unknown as FakeEl).all().map((e) => e.innerHTML).join('');
  return [...html.matchAll(/<span>Inference<\/span><strong>([^<]*)<\/strong>/g)].map((m) => m[1]);
}

describe('#396 Command Desk Inference card', () => {
  it('shows CPU only when the engine reports CPU (the pinned low-RAM launch)', async () => {
    B.kevoModelDevice = async () => 'CPU';
    assert.deepEqual(await inferenceShown(), ['Local CPU']);
  });

  it('shows the device the engine reports', async () => {
    B.kevoModelDevice = async () => 'GPU (Vulkan)';
    assert.deepEqual(await inferenceShown(), ['Local GPU (Vulkan)']);
  });

  it('shows plain "Local", never "Local CPU", when the device call fails', async () => {
    B.kevoModelDevice = async () => { throw new Error('no engine'); };
    assert.deepEqual(await inferenceShown(), ['Local']);
  });
});
