import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { searchAudiusTracks, formatAudiusResults } from '../src/workspace/jarvis/voice/audius-search';

describe('audius-search', () => {
  it('returns empty for empty query', async () => {
    assert.deepEqual(await searchAudiusTracks(''), []);
    assert.deepEqual(await searchAudiusTracks('   '), []);
  });

  it('formats results for speech', () => {
    const tracks = [
      { id: '1', title: 'Test Song', artist: 'Artist' },
      { id: '2', title: 'Another', artist: 'Other' },
    ];
    assert.ok(formatAudiusResults(tracks).includes('Test Song by Artist'));
    assert.equal(formatAudiusResults([]), 'No tracks found on Audius.');
  });

  it('a network failure is an honest failure, not an empty success', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new Error('network'))) as typeof fetch;
    try {
      await assert.rejects(searchAudiusTracks('test'), /Audius did not answer/);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('an HTTP error is an honest failure, not an empty success', async () => {
    await assert.rejects(
      searchAudiusTracks('test', 5, async () => ({ ok: false, status: 500, json: async () => ({}) })),
      /Audius answered 500/,
    );
  });

  it('a hanging service hits the shared onlineGet deadline', async () => {
    // onlineGet's own 8 s deadline is covered by the forecast/joke tests;
    // here the injected fetch proves search goes through it: a rejection
    // surfaces as "did not answer", never as [].
    await assert.rejects(
      searchAudiusTracks('test', 5, async () => { throw new Error('socket hang up'); }),
      /Audius did not answer\. Check the internet connection\./,
    );
  });
});
