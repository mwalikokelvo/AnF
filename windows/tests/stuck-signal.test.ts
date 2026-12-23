import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSignalExport, detectStuck, emptyStuckState, type StuckEvent} from '../src/workspace/stuck-signal.js';

const now = 1_700_000_000_000;
const ev = (kind: StuckEvent['kind'], agoMs: number, key?: string): StuckEvent => ({kind, at: now - agoMs, key});

test('each detector fires at its threshold with fact, labelled guess and choices', () => {
  const wake = detectStuck([ev('wake-miss', 1000), ev('wake-miss', 2000), ev('wake-miss', 3000)], now);
  assert.equal(wake?.kind, 'wake-miss');
  assert.match(wake!.fact, /missed 3 times/);
  assert.ok(wake!.guess.length > 0 && wake!.choices.length >= 3);

  const repeat = detectStuck([ev('command-repeat', 1, 'open notes'), ev('command-repeat', 2, 'open notes'), ev('command-repeat', 3, 'open notes')], now);
  assert.equal(repeat?.kind, 'command-repeat');

  const rage = detectStuck(Array.from({length: 5}, (_, i) => ev('rage-click', i * 200, 'Save')), now);
  assert.equal(rage?.kind, 'rage-click');
  assert.equal(rage?.count, 5);

  const setup = detectStuck([ev('setup-abandoned', 1000), ev('setup-abandoned', 2000)], now);
  assert.equal(setup?.kind, 'setup-abandoned');
});

test('below threshold, stale events and different commands stay quiet', () => {
  assert.equal(detectStuck([ev('wake-miss', 1), ev('wake-miss', 2)], now), null);
  assert.equal(detectStuck([ev('wake-miss', 11 * 60 * 1000), ev('wake-miss', 12 * 60 * 1000), ev('wake-miss', 13 * 60 * 1000)], now), null);
  assert.equal(detectStuck([ev('command-repeat', 1, 'a'), ev('command-repeat', 2, 'b'), ev('command-repeat', 3, 'c')], now), null);
  assert.equal(detectStuck(['Home', 'Chat', 'Music', 'Audio', 'Settings'].map((k, i) => ev('rage-click', i * 100, k)), now), null);
});

test('productive repeats never count as stuck', () => {
  const events = ['Volume up', 'Shuffle queue', 'Next track', 'Play', 'Pause'].flatMap(label =>
    Array.from({length: 6}, (_, i) => ev('rage-click', i * 100, label)));
  assert.equal(detectStuck(events, now), null);
  const commands = Array.from({length: 5}, (_, i) => ev('command-repeat', i, 'shuffle'));
  assert.equal(detectStuck(commands, now), null);
});

test('dismissed moment stays quiet through its cooldown', () => {
  const state = emptyStuckState();
  state.dismissedUntil['wake-miss'] = now + 1000;
  assert.equal(detectStuck([ev('wake-miss', 1), ev('wake-miss', 2), ev('wake-miss', 3)], now, state), null);
});

test('export is allowlisted: cause, count, correction, version — no heard text or notes', () => {
  const state = emptyStuckState();
  state.counts['wake-miss'] = 2;
  state.corrections['wake-miss'] = 'Noisy room';
  const poisoned = {version: '0.1.67', state, exportedAt: now, heardText: 'secret words', notes: 'private note'} as never;
  const text = buildSignalExport(poisoned);
  const parsed = JSON.parse(text);
  assert.equal(parsed.format, 'anf-signal-export/1');
  assert.equal(parsed.version, '0.1.67');
  assert.deepEqual(parsed.signals, [{kind: 'wake-miss', count: 2, correction: 'Noisy room'}]);
  assert.ok(!text.includes('secret words') && !text.includes('private note'));
  assert.deepEqual(Object.keys(parsed).sort(), ['exportedAt', 'format', 'signals', 'unverified', 'version']);
});
