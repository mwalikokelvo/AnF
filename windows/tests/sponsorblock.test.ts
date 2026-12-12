import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SponsorBlockEngine,
  fetchSponsorBlockSegments,
  parseSponsorBlockSegments,
  sponsorBlockVideoId,
} from '../src/workspace/media/sponsorblock.js';

const VIDEO_ID = 'dQw4w9WgXcQ';

function stubFetch(body: unknown, status = 200): { fetchImpl: typeof fetch; seen: string[] } {
  const seen: string[] = [];
  const fetchImpl = (async (input: string | URL) => {
    seen.push(String(input));
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as unknown as Response;
  }) as unknown as typeof fetch;
  return { fetchImpl, seen };
}

test('sponsorBlockVideoId reads the YouTube id from yt: and stream:yt: track ids', () => {
  assert.equal(sponsorBlockVideoId({ id: `yt:${VIDEO_ID}` }), VIDEO_ID);
  assert.equal(sponsorBlockVideoId({ id: `stream:yt:${VIDEO_ID}` }), VIDEO_ID);
  assert.equal(sponsorBlockVideoId({ id: 'local:123' }), null);
  assert.equal(sponsorBlockVideoId({ id: 'yt:tooshort' }), null);
  assert.equal(sponsorBlockVideoId({}), null);
});

test('parseSponsorBlockSegments keeps valid segments and drops malformed entries', () => {
  const segments = parseSponsorBlockSegments([
    { segment: [10, 20], category: 'sponsor', actionType: 'skip', UUID: 'a' },
    { segment: [30, 45], category: 'intro', actionType: 'skip', UUID: 'b' },
    { segment: [50, 40], category: 'sponsor', actionType: 'skip' },
    { segment: [60], category: 'sponsor', actionType: 'skip' },
    { segment: ['70', 80], category: 'sponsor', actionType: 'skip' },
    { segment: [90, 100], category: '', actionType: 'skip' },
    { segment: [110, 120], category: 'sponsor', actionType: '' },
    'not-an-object',
  ]);
  assert.deepEqual(segments, [
    { category: 'sponsor', startSec: 10, endSec: 20, actionType: 'skip' },
    { category: 'intro', startSec: 30, endSec: 45, actionType: 'skip' },
  ]);
  assert.deepEqual(parseSponsorBlockSegments(null), []);
  assert.deepEqual(parseSponsorBlockSegments({}), []);
});

test('parseSponsorBlockSegments drops categories outside sponsor/intro', () => {
  const segments = parseSponsorBlockSegments([
    { segment: [10, 20], category: 'music_offtopic', actionType: 'skip' },
    { segment: [30, 31], category: 'poi_highlight', actionType: 'skip' },
    { segment: [40, 50], category: 'sponsor', actionType: 'skip' },
  ]);
  assert.deepEqual(segments, [
    { category: 'sponsor', startSec: 40, endSec: 50, actionType: 'skip' },
  ]);
});

test('fetchSponsorBlockSegments asks for sponsor and intro segments and parses the answer', async () => {
  const { fetchImpl, seen } = stubFetch([
    { segment: [0, 15], category: 'intro', actionType: 'skip' },
    { segment: [120, 180], category: 'sponsor', actionType: 'skip' },
  ]);
  const segments = await fetchSponsorBlockSegments(VIDEO_ID, fetchImpl);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].startsWith('https://sponsorblock.info/api/skipSegments?videoID=dQw4w9WgXcQ'));
  assert.ok(seen[0].includes(encodeURIComponent('["sponsor","intro"]')));
  assert.deepEqual(segments, [
    { category: 'intro', startSec: 0, endSec: 15, actionType: 'skip' },
    { category: 'sponsor', startSec: 120, endSec: 180, actionType: 'skip' },
  ]);
  const engine = new SponsorBlockEngine(segments);
  assert.equal(engine.checkTimestamp(5).jumpToSec, 15);
  assert.equal(engine.checkTimestamp(150).jumpToSec, 180);
  assert.equal(engine.checkTimestamp(50).shouldSkip, false);
});

test('fetchSponsorBlockSegments treats a 404 as no segments and throws on other failures', async () => {
  const notFound = stubFetch(null, 404);
  assert.deepEqual(await fetchSponsorBlockSegments(VIDEO_ID, notFound.fetchImpl), []);
  const serverError = stubFetch(null, 500);
  await assert.rejects(fetchSponsorBlockSegments(VIDEO_ID, serverError.fetchImpl));
});

test('fetchSponsorBlockSegments refuses a bad video id without fetching', async () => {
  const { fetchImpl, seen } = stubFetch([]);
  await assert.rejects(fetchSponsorBlockSegments('nope', fetchImpl));
  assert.equal(seen.length, 0);
});
