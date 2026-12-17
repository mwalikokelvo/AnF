import test from 'node:test';
import assert from 'node:assert/strict';
import { NotchMachine, currentLyric, submitAsk, AUTO_MINIMIZE_MS } from '../src/notch/notch-core';

const track = (positionSec: number) => ({
  title: 'Test song', playing: true, positionSec,
  lyrics: { synced: true, lines: [
    { time: 20, text: 'second line' }, { time: 5, text: 'first line' }, { time: 40, text: '  ' },
  ] },
});

test('states: idle -> lyric -> expanded -> ask, Escape steps back', () => {
  const m = new NotchMachine();
  assert.equal(m.state, 'idle');
  assert.equal(m.musicChanged(true, 0), 'lyric');
  assert.equal(m.expand(1), 'expanded');
  assert.equal(m.musicChanged(false, 2), 'expanded'); // music never yanks the user out
  assert.equal(m.openAsk(3), 'ask');
  assert.equal(m.escape(4), 'expanded');
  assert.equal(m.escape(5), 'idle');
  m.musicChanged(true, 6); m.expand(7);
  assert.equal(m.minimize(8), 'lyric');
});

test('auto-minimize: expanded only, after inactivity, never over a parked approval', () => {
  const m = new NotchMachine(); m.expand(0);
  assert.equal(m.tick(AUTO_MINIMIZE_MS - 1), 'expanded');
  assert.equal(m.tick(AUTO_MINIMIZE_MS, true), 'expanded');
  assert.equal(m.tick(AUTO_MINIMIZE_MS), 'idle');
  m.openAsk(0); assert.equal(m.tick(10 * AUTO_MINIMIZE_MS), 'ask');
});

test('lyric sync: current line only, honest intro / unsynced / absent / break', () => {
  assert.deepEqual(currentLyric(track(7)), { kind: 'line', text: 'first line', index: 1 });
  assert.equal((currentLyric(track(25)) as { text: string }).text, 'second line');
  assert.match((currentLyric(track(1)) as { note: string }).note, /Intro/);
  assert.match((currentLyric(track(45)) as { note: string }).note, /Instrumental/);
  assert.match((currentLyric({ ...track(7), lyrics: { synced: false, lines: [{ text: 'x' }] } }) as { note: string }).note, /not time-synced/);
  assert.match((currentLyric({ ...track(7), lyrics: null }) as { note: string }).note, /No lyrics/);
  assert.match((currentLyric(null) as { note: string }).note, /Nothing playing/);
});

test('ask defaults local and private; cloud is explicit', async () => {
  let seen: unknown;
  const out = await submitAsk('what is a psalm?', {}, { askTier: async (r) => { seen = r; return { text: 'A sacred song.', servedBy: 'local', tier: 'local' as const }; } });
  assert.deepEqual(seen, { prompt: 'what is a psalm?', sensitivity: 'private', preferCloud: false });
  assert.equal(out.status, 'answered');
});

test('private ask refused for Tier B before the call, and discarded if it returns B', async () => {
  let calls = 0;
  const deps = { askTier: async () => { calls++; return { text: 'x', servedBy: 'gemini', tier: 'B' as const }; } };
  const planned = await submitAsk('my notes?', { preferCloud: true, plannedTier: 'B' }, deps);
  assert.equal(planned.status, 'refused'); assert.equal(calls, 0);
  const leaked = await submitAsk('my notes?', { preferCloud: true }, deps);
  assert.equal(leaked.status, 'refused'); assert.match((leaked as { note: string }).note, /discarded/);
});

test('approval-class parks, voice never confirms, on-screen confirm only asks', async () => {
  let calls = 0;
  const deps = { askTier: async () => { calls++; return { text: 'Draft ready.', servedBy: 'local', tier: 'local' as const }; } };
  const voice = await submitAsk('send that email and delete the old one', { input: 'voice' }, deps);
  assert.equal(voice.status, 'parked'); assert.equal(calls, 0);
  assert.match((voice as { note: string }).note, /voice alone never/);
  const confirmed = await submitAsk('send that email', { confirmed: true }, deps);
  assert.equal(confirmed.status, 'answered'); assert.equal(calls, 1);
  assert.equal((await submitAsk('   ', {}, deps)).status, 'refused');
});

import { publishNowPlaying, readNowPlaying, readPlayerControls, onNowPlaying } from '../src/notch/now-playing';

test('now-playing push: subscribers hear changes, controls are the hub transport', () => {
  let heard = 0; let toggled = 0;
  const off = onNowPlaying(() => heard++);
  const controls = { previous() {}, next() {}, toggle() { toggled++; } };
  publishNowPlaying({ title: 'A', playing: true, positionSec: 10 }, controls);
  assert.equal(readNowPlaying()?.title, 'A'); assert.ok(heard >= 1);
  const before = heard;
  publishNowPlaying({ title: 'A', playing: true, positionSec: 10.1 }, controls); // no real move, no wake
  assert.equal(heard, before);
  publishNowPlaying({ title: 'A', playing: true, positionSec: 12 }, controls);
  assert.ok(heard > before);
  readPlayerControls()?.toggle(); assert.equal(toggled, 1);
  publishNowPlaying(null, controls); assert.equal(readNowPlaying(), null);
  off();
});
