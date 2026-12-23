import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendHistoryEvent, coListenedIds, countsAsListen, mostPlayed, parseSmartQuery,
  restoreNamedQueue, sanitizeHistoryEvents, sanitizeNamedQueues, trackEndDecision,
  trackMatchesSmart, upsertNamedQueue, DEFAULT_HISTORY_THRESHOLD,
} from '../src/workspace/music-sessions';

test('named queue persists, replaces by name, and restores queue/current/position', () => {
  let queues = upsertNamedQueue([], { name: 'Evening', queue: ['a', 'b', 'c'], current: 'b', position: 42 }, 1000);
  queues = upsertNamedQueue(queues, { name: 'evening', queue: ['a', 'c'], current: 'c', position: 7 }, 2000);
  assert.equal(queues.length, 1);
  assert.deepEqual(restoreNamedQueue(queues[0], ['a', 'c']), { queue: ['a', 'c'], current: 'c', position: 7 });
  // Round-trip through JSON like localStorage.
  const revived = sanitizeNamedQueues(JSON.parse(JSON.stringify(queues)));
  assert.deepEqual(revived, queues);
});

test('restore drops vanished tracks and never keeps a stale position', () => {
  const [q] = upsertNamedQueue([], { name: 'Trip', queue: ['gone', 'b', 'c'], current: 'gone', position: 99 });
  assert.deepEqual(restoreNamedQueue(q, ['b', 'c']), { queue: ['b', 'c'], current: 'b', position: 0 });
  assert.deepEqual(restoreNamedQueue(q, []), { queue: [], position: 0 });
  assert.deepEqual(sanitizeNamedQueues([{ name: '', queue: ['a'] }, 'junk', null]), []);
});

test('history threshold: a 5-second skip never counts; seconds or percent bar counts', () => {
  const t = DEFAULT_HISTORY_THRESHOLD; // 30s or 50%
  assert.equal(countsAsListen(5, 200, t), false);
  assert.equal(countsAsListen(29, 200, t), false);
  assert.equal(countsAsListen(30, 200, t), true);
  assert.equal(countsAsListen(15, 20, t), true); // short track, 75%
  assert.equal(countsAsListen(45, 0, t), true); // unknown duration, seconds bar
  assert.equal(countsAsListen(10, 0, t), false);
  assert.equal(countsAsListen(10, 100, { minSeconds: 0, minPercent: 0 }), true);
  assert.equal(countsAsListen(0, 100, t), false);
  // 2x speed: 40 wall seconds = whole 80s track in media time.
  assert.equal(countsAsListen(40, 80, { minSeconds: 0, minPercent: 75 }, 80), true);
  assert.equal(countsAsListen(40, 80, { minSeconds: 0, minPercent: 75 }), false);
});

test('most-played over any range, boundaries [from, to)', () => {
  const day = 86400000;
  let events = sanitizeHistoryEvents([
    { trackId: 'a', at: 10 * day, seconds: 100 },
    { trackId: 'a', at: 20 * day, seconds: 100 },
    { trackId: 'b', at: 20 * day, seconds: 300 },
    { trackId: 'b', at: 40 * day, seconds: 300 },
    { trackId: 'bad', at: -1, seconds: 5 },
  ]);
  events = appendHistoryEvent(events, { trackId: 'c', at: 20 * day, seconds: 50 });
  assert.deepEqual(mostPlayed(events, 0, 100 * day).map(r => r.trackId), ['b', 'a', 'c']); // tie on plays breaks by seconds
  assert.deepEqual(mostPlayed(events, 15 * day, 25 * day).map(r => [r.trackId, r.plays]), [['b', 1], ['a', 1], ['c', 1]]);
  assert.deepEqual(mostPlayed(events, 20 * day, 20 * day), []);
  assert.deepEqual(mostPlayed(events, 0, 100 * day, 1).length, 1);
});

test('smart rules in search: genre, mood, rating, year range, free text', () => {
  const jazz = { id: '1', title: 'Blue Note', artist: 'Synthetic Trio', genre: 'Jazz', year: 1962 };
  const rock = { id: '2', title: 'City Signals', artist: 'Synthetic Band', genre: 'Rock', year: 2020, rating: 5 };
  assert.equal(trackMatchesSmart(jazz, parseSmartQuery('genre:jazz year:1960-1969')), true);
  assert.equal(trackMatchesSmart(rock, parseSmartQuery('genre:jazz')), false);
  assert.equal(trackMatchesSmart(jazz, parseSmartQuery('mood:chill')), true);
  assert.equal(trackMatchesSmart(rock, parseSmartQuery('mood:energy rating>=4')), true);
  assert.equal(trackMatchesSmart(jazz, parseSmartQuery('rating>=4')), false);
  assert.equal(trackMatchesSmart(jazz, parseSmartQuery('rating>=4'), { favorites: ['1'] }), true); // liked = 5
  assert.equal(trackMatchesSmart(rock, parseSmartQuery('year>=2010 signals')), true);
  assert.equal(trackMatchesSmart(rock, parseSmartQuery('year<=2010')), false);
  assert.equal(parseSmartQuery('plain words').hasRules, false);
  assert.equal(parseSmartQuery('genre:jazz').hasRules, true);
});

test('co-listened: same named queue or listens within 30 minutes', () => {
  const queues = upsertNamedQueue([], { name: 'Mix', queue: ['seed', 'q1'], current: 'seed', position: 0 });
  const events = [
    { trackId: 'seed', at: 1000000, seconds: 60 },
    { trackId: 'near', at: 1000000 + 10 * 60000, seconds: 60 },
    { trackId: 'far', at: 1000000 + 5 * 3600000, seconds: 60 },
  ];
  const got = coListenedIds('seed', events, queues);
  assert.deepEqual([...got].sort(), ['near', 'q1']);
  const q = parseSmartQuery('with:Seed');
  assert.equal(trackMatchesSmart({ id: 'near', title: 'Near' }, q, { coListened: got }), true);
  assert.equal(trackMatchesSmart({ id: 'far', title: 'Far' }, q, { coListened: got }), false);
});

test('repeat-N and sleep-by-tracks decisions, sleep wins', () => {
  assert.deepEqual(trackEndDecision({ repeatRemaining: 2, sleepTracksRemaining: null }),
    { action: 'repeat', repeatRemaining: 1, sleepTracksRemaining: null });
  assert.deepEqual(trackEndDecision({ repeatRemaining: 0, sleepTracksRemaining: 2 }),
    { action: 'next', repeatRemaining: 0, sleepTracksRemaining: 1 });
  assert.deepEqual(trackEndDecision({ repeatRemaining: 3, sleepTracksRemaining: 1 }),
    { action: 'stop', repeatRemaining: 3, sleepTracksRemaining: null });
  assert.deepEqual(trackEndDecision({ repeatRemaining: 0, sleepTracksRemaining: null }),
    { action: 'next', repeatRemaining: 0, sleepTracksRemaining: null });
});
