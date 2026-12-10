// Music follow-ups from the Dec 7 diagnosis (COORDINATION.md):
// 1. A persisted YouTube signed URL (`expire=` in the query, Unix seconds) goes
//    stale; after a reload it must not be handed back as the track's stream, so
//    the track resolves again on play instead of failing.
// 2. The persisted stream cache is capped at 500 records. The cap must never
//    drop the track that was just resolved, nor a resolved track in favour of
//    Audius search results.
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SpotubeStreamService,
  isStreamExpired,
  streamMetadataToAudioTrack,
  type StreamTrackMetadata,
} from '../src/workspace/streaming-provider.js';
import { setOnlineLookups } from '../src/workspace/online-lookups.js';

const KEY = 'anf-spotube-cached-tracks';
const signed = (expireSec: number) => `https://rr3---sn-abc.googlevideo.com/videoplayback?expire=${expireSec}&itag=140&sig=x`;
const nowSec = () => Math.floor(Date.now() / 1000);

function mockStorage(seed: Record<string, string> = {}) {
  const store: Record<string, string> = { ...seed };
  (globalThis as any).localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
  };
  return store;
}

const prevStorage = (globalThis as any).localStorage;
const realFetch = globalThis.fetch;
afterEach(() => {
  if (prevStorage === undefined) delete (globalThis as any).localStorage;
  else (globalThis as any).localStorage = prevStorage;
  globalThis.fetch = realFetch;
  setOnlineLookups(false);
});

describe('persisted signed stream URLs expire', () => {
  test('an expired signed YouTube URL is not rehydrated after a reload', () => {
    mockStorage();
    const item: StreamTrackMetadata = { id: 'yt:zn1FHSWPaTk', title: 'Song', artist: 'A', source: 'youtube', duration: 240 };
    new SpotubeStreamService().registerResolvedStream(item, { streamUrl: signed(nowSec() - 60), mimeType: 'audio/mp4' });
    const reloaded = new SpotubeStreamService();
    const meta = reloaded.getCachedStreamTrack('stream:yt:zn1FHSWPaTk');
    assert.ok(meta, 'the metadata survives so the queue can rehydrate the track');
    assert.equal(meta.streamUrl, undefined, 'the stale URL is dropped so play resolves again');
    assert.equal(streamMetadataToAudioTrack(meta, 'stream:yt:zn1FHSWPaTk').streamUrl, undefined);
  });

  test('an expired signed URL is not handed back in the same session either', () => {
    mockStorage();
    const s = new SpotubeStreamService();
    s.registerResolvedStream({ id: 'yt:abcdefghijk', title: 'S', artist: 'A', source: 'youtube' }, { streamUrl: signed(nowSec() - 1) });
    assert.equal(s.getCachedStreamTrack('stream:yt:abcdefghijk')?.streamUrl, undefined);
  });

  test('a signed URL that has not expired is kept', () => {
    mockStorage();
    const url = signed(nowSec() + 6 * 3600);
    new SpotubeStreamService().registerResolvedStream({ id: 'yt:abcdefghijk', title: 'S', artist: 'A', source: 'youtube' }, { streamUrl: url });
    assert.equal(new SpotubeStreamService().getCachedStreamTrack('stream:yt:abcdefghijk')?.streamUrl, url);
  });

  test('isStreamExpired reads the expire parameter of a signed URL', () => {
    assert.equal(isStreamExpired({ streamUrl: signed(nowSec() - 10) }), true);
    assert.equal(isStreamExpired({ streamUrl: signed(nowSec() + 600) }), false);
    assert.equal(isStreamExpired({ streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/x/stream?app_name=AnF' }), false);
    assert.equal(isStreamExpired({ streamUrl: 'https://rr1.googlevideo.com/videoplayback?expire=notanumber' }), false);
  });
});

describe('the capped stream cache keeps resolved tracks', () => {
  const filler = (n: number): StreamTrackMetadata[] =>
    Array.from({ length: n }, (_, i) => ({ id: `old${i}`, title: `Old ${i}`, artist: 'X', source: 'spotube' as const }));

  test('a track resolved when storage is full survives a reload', () => {
    mockStorage({ [KEY]: JSON.stringify(filler(500)) });
    new SpotubeStreamService().registerResolvedStream(
      { id: 'new1', title: 'Fresh', artist: 'B', source: 'spotube' },
      { streamUrl: 'https://rr1.googlevideo.com/full-song' },
    );
    const reloaded = new SpotubeStreamService();
    assert.equal(reloaded.getCachedStreamTrack('stream:new1')?.streamUrl, 'https://rr1.googlevideo.com/full-song');
  });

  test('re-resolving an old track makes it recent, so newer additions do not push it out', () => {
    mockStorage({ [KEY]: JSON.stringify(filler(500)) });
    const s = new SpotubeStreamService();
    s.registerResolvedStream(filler(1)[0], { streamUrl: 'https://rr1.googlevideo.com/again' });
    s.registerResolvedStream({ id: 'new1', title: 'Fresh', artist: 'B', source: 'spotube' }, { streamUrl: 'https://rr1.googlevideo.com/full-song' });
    const reloaded = new SpotubeStreamService();
    assert.equal(reloaded.getCachedStreamTrack('stream:old0')?.streamUrl, 'https://rr1.googlevideo.com/again');
    assert.ok(reloaded.getCachedStreamTrack('stream:new1'));
  });

  test('Audius search results never push a resolved track out of storage', async () => {
    mockStorage();
    setOnlineLookups(true);
    const data = Array.from({ length: 600 }, (_, i) => ({ id: `s${i}`, title: `Hit ${i}`, user: { name: 'DJ' }, duration: 200 }));
    globalThis.fetch = (async () => new Response(JSON.stringify({ data }), { headers: { 'content-type': 'application/json' } })) as typeof fetch;
    const s = new SpotubeStreamService();
    s.registerResolvedStream({ id: 'first', title: 'First', artist: 'A', source: 'spotube' }, { streamUrl: 'https://rr1.googlevideo.com/first' });
    assert.equal((await s.searchAudius('hits', 600)).length, 600);
    s.registerResolvedStream({ id: 'second', title: 'Second', artist: 'A', source: 'spotube' }, { streamUrl: 'https://rr1.googlevideo.com/second' });
    const reloaded = new SpotubeStreamService();
    assert.ok(reloaded.getCachedStreamTrack('stream:first'), 'the earlier resolved track is kept');
    assert.ok(reloaded.getCachedStreamTrack('stream:second'), 'the newest resolved track is kept');
  });
});
