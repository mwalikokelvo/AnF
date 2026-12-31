import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SessionTimeline, SessionClock, applyBlueprint, SESSION_BLUEPRINT,
} from '../src/workspace/jarvis/session-timeline.js';

function seeded(): SessionTimeline {
  const t = new SessionTimeline();
  t.logStatic('/camera', 'state', 'not connected in this session');
  t.log('/mic', 'state', 'on', { wall: 1_700_000_000_000n, media: 0n, turn: 0n });
  t.log('/wake', 'state', 'heard', { wall: 1_700_000_001_000n, media: 1000n, turn: 1n });
  t.log('/asr', 'text', 'turn the lights on', { wall: 1_700_000_002_000n, media: 2000n, turn: 1n });
  t.log('/asr', 'scalar', 0.92, { media: 2000n, turn: 1n });
  t.log('/tts', 'state', 'speaking', { wall: 1_700_000_003_000n, media: 3000n, turn: 1n });
  t.log('/tts', 'text', 'Lights on.', { media: 3000n, turn: 1n });
  t.log('/mic', 'state', 'off', { wall: 1_700_000_009_000n, media: 9000n, turn: 2n });
  return t;
}

test('entity paths are a closed set; unknown paths and bad stamps refuse', () => {
  const t = new SessionTimeline();
  assert.throws(() => t.log('/lidar' as never, 'state', 'on', { media: 0n }), /unknown entity/);
  assert.throws(() => t.log('/mic', 'state', 'on', {}), /at least one/);
  assert.throws(() => t.log('/mic', 'state', 'on', { media: 2n ** 63n }), /not an i64/);
  assert.throws(() => t.log('/mic', 'scalar', Number.NaN, { media: 0n }), /finite/);
});

test('latest-at: temporal holds until replaced; before first stamp is empty', () => {
  const t = seeded();
  assert.equal(t.latestAt('/mic', 'state', 'media', 0n)?.value, 'on');
  assert.equal(t.latestAt('/mic', 'state', 'media', 8999n)?.value, 'on');
  assert.equal(t.latestAt('/mic', 'state', 'media', 9000n)?.value, 'off');
  assert.equal(t.latestAt('/asr', 'text', 'media', 1999n), null);
  assert.equal(t.latestAt('/asr', 'text', 'media', 2000n)?.value, 'turn the lights on');
});

test('static holds at every cursor and is replaced by a newer static fact', () => {
  const t = seeded();
  assert.equal(t.latestAt('/camera', 'state', 'media', 0n)?.value, 'not connected in this session');
  assert.equal(t.latestAt('/camera', 'state', 'wall', 0n)?.value, 'not connected in this session');
  t.logStatic('/camera', 'state', 'connected');
  assert.equal(t.latestAt('/camera', 'state', 'media', 0n)?.value, 'connected');
  // A temporal entry in effect beats the static fact.
  t.log('/camera', 'state', 'frame', { media: 500n });
  assert.equal(t.latestAt('/camera', 'state', 'media', 499n)?.value, 'connected');
  assert.equal(t.latestAt('/camera', 'state', 'media', 500n)?.value, 'frame');
});

test('timelines are independent: a stamp on one never leaks into another', () => {
  const t = seeded();
  // /tts text has media+turn stamps only: invisible on wall, visible on turn.
  assert.equal(t.latestAt('/tts', 'text', 'wall', 9_999_999_999_999n), null);
  assert.equal(t.latestAt('/tts', 'text', 'turn', 1n)?.value, 'Lights on.');
  assert.equal(t.latestAt('/tts', 'text', 'turn', 0n), null);
  assert.deepEqual(t.bounds('turn'), { min: 0n, max: 2n });
  assert.equal(new SessionTimeline().bounds('media'), null);
});

test('range returns stamp order, honours entity filter and empty windows', () => {
  const t = seeded();
  const all = t.range('media', 1000n, 3000n);
  assert.deepEqual(all.map((e) => `${e.entity}:${e.kind}`),
    ['/wake:state', '/asr:text', '/asr:scalar', '/tts:state', '/tts:text']);
  assert.deepEqual(t.range('media', 0n, 9000n, '/mic').map((e) => e.value), ['on', 'off']);
  assert.deepEqual(t.range('media', 3000n, 1000n), []);
  assert.deepEqual(t.range('media', 4000n, 8000n), []);
});

test('one cursor drives state, text and scalar views together via blueprint', () => {
  const t = seeded();
  const at2000 = applyBlueprint(t.snapshotAt('media', 2000n));
  const byTitle = Object.fromEntries(at2000.map((v) => [v.title, v]));
  assert.equal(byTitle['State'].rows.find((r) => r.entity === '/mic')?.value, 'on');
  assert.equal(byTitle['State'].rows.find((r) => r.entity === '/tts')?.value, null);
  assert.equal(byTitle['Text entries (may be partial)'].rows.find((r) => r.entity === '/asr')?.value, 'turn the lights on');
  assert.equal(byTitle['Numbers'].rows.find((r) => r.entity === '/asr')?.value, 0.92);
  const cam = byTitle['State'].rows.find((r) => r.entity === '/camera');
  assert.deepEqual([cam?.value, cam?.isStatic], ['not connected in this session', true]);

  // A different blueprint re-lays-out the same snapshot without touching data.
  const before = t.size;
  const slim = applyBlueprint(t.snapshotAt('media', 2000n),
    { panels: [{ title: 'Only mic', kind: 'state', entities: ['/mic'] }] });
  assert.deepEqual(slim, [{ title: 'Only mic', kind: 'state', rows: [{ entity: '/mic', value: 'on', isStatic: false }] }]);
  assert.equal(t.size, before);
  assert.equal(SESSION_BLUEPRINT.panels.length, 3);
});

test('cap drops oldest temporal entries, static facts survive, text is capped', () => {
  const t = new SessionTimeline(10);
  t.logStatic('/camera', 'state', 'not connected in this session');
  for (let i = 0; i < 30; i++) t.log('/asr', 'text', `phrase ${i}`, { media: BigInt(i) });
  assert.equal(t.size, 10);
  assert.equal(t.latestAt('/camera', 'state', 'media', 0n)?.value, 'not connected in this session');
  assert.equal(t.latestAt('/asr', 'text', 'media', 29n)?.value, 'phrase 29');
  const long = t.log('/tts', 'text', 'x'.repeat(900), { media: 100n });
  assert.equal(String(long.value).length, 500);
});

test('same-stamp ties resolve to the later insertion', () => {
  const t = new SessionTimeline();
  t.log('/asr', 'text', 'interim one', { media: 100n });
  t.log('/asr', 'text', 'interim two', { media: 100n });
  assert.equal(t.latestAt('/asr', 'text', 'media', 100n)?.value, 'interim two');
});

test('session clock stamps wall, monotonic media and turn together', () => {
  let mono = 5000;
  const clock = new SessionClock(() => 1_700_000_000_123, () => mono);
  assert.deepEqual(clock.stamps(), { wall: 1_700_000_000_123n, media: 0n, turn: 0n });
  mono = 6500;
  assert.equal(clock.nextTurn(), 1);
  assert.deepEqual(clock.stamps(), { wall: 1_700_000_000_123n, media: 1500n, turn: 1n });
});

test('consecutive identical interim text is recorded once', () => {
  const t = new SessionTimeline();
  t.log('/asr', 'text', 'turn the', { media: 100n });
  t.log('/asr', 'text', 'turn the', { media: 150n });
  t.log('/asr', 'text', 'turn the lights', { media: 200n });
  assert.equal(t.size, 2);
  assert.equal(t.latestAt('/asr', 'text', 'media', 150n)?.value, 'turn the');
});

test('cap eviction never drops a held state (Codex P2)', () => {
  const t = new SessionTimeline(10);
  t.logStatic('/mic', 'state', 'off');
  t.log('/mic', 'state', 'on', { media: 0n, turn: 0n });
  for (let i = 1; i <= 30; i++) t.log('/asr', 'text', `partial ${i}`, { media: BigInt(i), turn: 0n });
  assert.equal(t.latestAt('/mic', 'state', 'media', 30n)?.value, 'on');
  assert.equal(t.latestAt('/asr', 'text', 'media', 30n)?.value, 'partial 30');
});

test('identical final text in a new turn is kept with its stamps (Codex P2)', () => {
  const t = new SessionTimeline();
  t.log('/asr', 'text', 'turn the lights on', { media: 100n, turn: 0n });
  t.log('/asr', 'text', 'turn the lights on', { media: 200n, turn: 1n });
  assert.equal(t.size, 2);
  assert.deepEqual(t.range('turn', 1n, 1n, '/asr').map((e) => e.value), ['turn the lights on']);
});

test('clear erases the recording but static facts remain; event stamps are unique and sorted', () => {
  const t = seeded();
  assert.deepEqual(t.eventStamps('media'), [0n, 1000n, 2000n, 3000n, 9000n]);
  assert.deepEqual(t.eventStamps('turn'), [0n, 1n, 2n]);
  t.clear();
  assert.equal(t.size, 1);
  assert.deepEqual(t.eventStamps('media'), []);
  assert.equal(t.bounds('media'), null);
  assert.equal(t.latestAt('/mic', 'state', 'media', 9000n), null);
  assert.equal(t.latestAt('/camera', 'state', 'media', 9000n)?.value, 'not connected in this session');
});

test('blueprint numbers show only entities that record scalars (no empty camera/mic rows)', () => {
  const numbers = SESSION_BLUEPRINT.panels.find((panel) => panel.title === 'Numbers');
  assert.deepEqual(numbers?.entities, ['/asr', '/tts']);
});
