/**
 * AnF stage: which state the orb shows. (The DOM and motion are checked by scripts/app-qa/jarvis-layout.mjs.)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { anfHudReporter, anfState } from '../src/workspace/jarvis/jarvis-hud';

describe('AnF orb state', () => {
  const s = (o: Partial<Parameters<typeof anfState>[0]>) => anfState({ micOn: true, awake: false, thinking: false, speaking: false, ...o });
  it('is off without the microphone and waits for its name with it', () => {
    assert.equal(s({ micOn: false }), 'off');
    assert.equal(s({}), 'idle');
  });
  it('listens once called, then thinks, then speaks', () => {
    assert.equal(s({ awake: true }), 'listening');
    assert.equal(s({ awake: true, thinking: true }), 'thinking');
    assert.equal(s({ awake: true, thinking: true, speaking: true }), 'speaking');
  });
  it('still shows a reply being spoken after the microphone is turned off', () => {
    assert.equal(s({ micOn: false, speaking: true }), 'speaking');
  });
});

describe('AnF state sent to the float HUD', () => {
  it('calls anf_hud_set exactly once for each change of anfState()', async () => {
    const calls: unknown[] = [];
    const report = anfHudReporter(async (cmd, args) => { calls.push([cmd, args.state]); });
    const s = (o: Partial<Parameters<typeof anfState>[0]>) => anfState({ micOn: true, awake: false, thinking: false, speaking: false, ...o });
    // The desk refreshes on every listener and speaker callback, so the same state is often computed again.
    for (const o of [{ micOn: false }, { micOn: false }, {}, {}, { awake: true }, { awake: true, thinking: true }, { thinking: true },
      { speaking: true }, { speaking: true }, { awake: true }, { awake: true }, {}, { micOn: false }]) report(s(o));
    assert.deepEqual(calls, [
      ['anf_hud_set', 'off'], ['anf_hud_set', 'idle'], ['anf_hud_set', 'listening'], ['anf_hud_set', 'thinking'],
      ['anf_hud_set', 'speaking'], ['anf_hud_set', 'listening'], ['anf_hud_set', 'idle'], ['anf_hud_set', 'off'],
    ]);
  });
  it('keeps working when there is no Tauri to call', async () => {
    let n = 0;
    const report = anfHudReporter(() => { n++; return Promise.reject(new Error('no Tauri')); });
    report('idle');
    report('listening');
    await new Promise((r) => setImmediate(r));
    assert.equal(n, 2);
  });
});
