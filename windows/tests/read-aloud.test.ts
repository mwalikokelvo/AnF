/**
 * Writing-view read-aloud: the status only claims reading after the voice
 * actually starts, and a voice that never starts is reported, not claimed.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readAloudDraft } from '../src/workspace/read-aloud';

const g = globalThis as any;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class FakeUtterance {
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  voice: unknown = undefined;
  rate = 1;
  pitch = 1;
  constructor(public text: string) {}
}

describe('writing read-aloud status', () => {
  let status: string[];
  let utterances: FakeUtterance[];
  let fire: ((u: FakeUtterance) => void) | null;
  let saved: Record<string, unknown>;

  beforeEach(() => {
    status = [];
    utterances = [];
    fire = null;
    saved = { SpeechSynthesisUtterance: g.SpeechSynthesisUtterance };
    g.SpeechSynthesisUtterance = FakeUtterance;
  });
  afterEach(() => { g.SpeechSynthesisUtterance = saved.SpeechSynthesisUtterance; });

  function synth() {
    return {
      getVoices: () => [{ name: 'Test', lang: 'en-US', localService: true }],
      cancel: () => {},
      speak: (u: FakeUtterance) => { utterances.push(u); fire?.(u); },
    };
  }

  it('a voice that never starts says failed, not "reading"', async () => {
    readAloudDraft({ text: 'Hello there.', synth: synth() as any, onStatus: (m) => status.push(m), startTimeoutMs: 30 });
    await sleep(150);
    assert.deepEqual(status, ['Read-aloud did not start. Check installed voices.']);
    assert.equal(utterances.length, 1);
  });

  it('claims reading only after the voice starts, then reports completion', async () => {
    fire = (u) => { queueMicrotask(() => u.onstart?.()); queueMicrotask(() => u.onend?.()); };
    readAloudDraft({ text: 'Hello there.', synth: synth() as any, onStatus: (m) => status.push(m), startTimeoutMs: 1000 });
    await sleep(100);
    assert.deepEqual(status, ['Reading aloud with the selected Windows voice. Punctuation is preserved.', 'Finished reading aloud.']);
  });

  it('a voice error reports failure', async () => {
    fire = (u) => { queueMicrotask(() => u.onerror?.()); };
    readAloudDraft({ text: 'Hello there.', synth: synth() as any, onStatus: (m) => status.push(m), startTimeoutMs: 1000 });
    await sleep(100);
    assert.deepEqual(status, ['Read-aloud failed. Check installed voices.']);
  });

  it('a late start after the watchdog fired does not flip the status back to reading', async () => {
    readAloudDraft({ text: 'Hello there.', synth: synth() as any, onStatus: (m) => status.push(m), startTimeoutMs: 30 });
    await sleep(100);
    assert.deepEqual(status, ['Read-aloud did not start. Check installed voices.']);
    utterances[0].onstart?.();
    utterances[0].onend?.();
    await sleep(50);
    assert.deepEqual(status, ['Read-aloud did not start. Check installed voices.']);
  });

  it('an empty draft and a missing engine are reported, not thrown', () => {
    readAloudDraft({ text: '   ', synth: synth() as any, onStatus: (m) => status.push(m) });
    readAloudDraft({ text: 'Hello there.', synth: null, onStatus: (m) => status.push(m) });
    assert.deepEqual(status, ['Write or generate text first.', 'Windows read-aloud voices are unavailable in this WebView.']);
  });
});
