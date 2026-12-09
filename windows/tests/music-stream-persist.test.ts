import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SpotubeStreamService,
  getCachedStreamTrack,
  streamMetadataToAudioTrack,
  type StreamTrackMetadata,
} from '../src/workspace/streaming-provider.js';
import { skipTrackIds, streamRehydrateWanted } from '../src/workspace/audio-queue.js';
import { isClipOnlyTrack } from '../src/workspace/music-hub.js';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent.js';

const FULL = 'https://rr1.googlevideo.com/full-song';

function mockStorage(seed: Record<string, string> = {}) {
  const store: Record<string, string> = { ...seed };
  let writes = 0;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { writes++; store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
  };
  return { store, writes: () => writes };
}

describe('streamed-track metadata survives a reload', () => {
  const prev = (globalThis as any).localStorage;
  afterEach(() => {
    if (prev === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prev;
  });

  test('a resolved full stream is registered and rehydrated by a fresh service', () => {
    const { store } = mockStorage();
    const item: StreamTrackMetadata = { id: '7', title: 'Wimbo Wangu', artist: 'JTC', source: 'spotube', duration: 240 };
    const s = new SpotubeStreamService();
    s.registerResolvedStream(item, { streamUrl: FULL, mimeType: 'audio/mp4', duration: 240 });
    assert.ok(JSON.parse(store['anf-spotube-cached-tracks'] ?? '[]').some((t: any) => t.id === '7' && t.streamUrl === FULL));

    // A reload is a fresh service over the same localStorage.
    const reloaded = new SpotubeStreamService();
    const found = reloaded.getCachedStreamTrack('stream:7');
    assert.ok(found);
    assert.equal(found.streamUrl, FULL);
    assert.equal(reloaded.getCachedStreamTrack('7')?.streamUrl, FULL);
  });

  test('a metadata record with no full stream rehydrates with no stream URL, never the clip', () => {
    mockStorage();
    const item: StreamTrackMetadata = { id: '9', title: 'Clip Only', artist: 'X', source: 'spotube' };
    const s = new SpotubeStreamService();
    s.registerMetadata(item);
    const found = s.getCachedStreamTrack('stream:9');
    assert.ok(found);
    assert.equal(found.streamUrl, undefined);
    const track = streamMetadataToAudioTrack(found);
    assert.equal(track.streamUrl, undefined);
    assert.equal('preview' in track, false);
  });

  test('registering identical metadata twice does not rewrite storage', () => {
    const storage = mockStorage();
    const s = new SpotubeStreamService();
    const meta: StreamTrackMetadata = { id: 'audius:YmJWK', title: 'Lofi Mix', artist: 'DJ', source: 'audius', streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/YmJWK/stream?app_name=AnF', duration: 1690 };
    s.registerMetadata(meta);
    const afterFirst = storage.writes();
    assert.equal(afterFirst, 1);
    s.registerMetadata({ ...meta });
    assert.equal(storage.writes(), afterFirst);
  });

  test('stream metadata converts to a hub track id the queue and playlists resolve', () => {
    const yt = streamMetadataToAudioTrack({ id: 'yt:zn1FHSWPaTk', title: 'Song', artist: 'A', source: 'youtube', streamUrl: FULL, duration: 240 });
    assert.equal(yt.id, 'stream:yt:zn1FHSWPaTk');
    assert.equal(yt.streamUrl, FULL);
    assert.equal('preview' in yt, false);
    assert.equal(yt.blob.size, 0);
    const audius = streamMetadataToAudioTrack({ id: 'audius:YmJWK', title: 'Lofi', artist: 'DJ', source: 'audius', streamUrl: FULL });
    assert.equal(audius.id, 'audius:YmJWK');
    assert.equal(audius.format, 'audio/mpeg');
  });

  test('a stream:audius: id round-trips through the cache (voice/streaming-tab path)', () => {
    mockStorage();
    const item: StreamTrackMetadata = { id: 'audius:YmJWK', title: 'Lofi Mix', artist: 'DJ', source: 'audius', streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/YmJWK/stream?app_name=AnF', duration: 1690 };
    const s = new SpotubeStreamService();
    // resolveStreamingTrack registers under the metadata id (audius:xxx) while the hub queue holds stream:audius:xxx.
    s.registerResolvedStream(item, { streamUrl: item.streamUrl!, mimeType: 'audio/mpeg', duration: 1690 });
    const reloaded = new SpotubeStreamService();
    const meta = reloaded.getCachedStreamTrack('stream:audius:YmJWK');
    assert.ok(meta);
    // Without the requested hub id the converter returns 'audius:YmJWK' and refresh() drops it as unknown.
    assert.equal(streamMetadataToAudioTrack(meta).id, 'audius:YmJWK');
    const track = streamMetadataToAudioTrack(meta, 'stream:audius:YmJWK');
    assert.equal(track.id, 'stream:audius:YmJWK');
    assert.equal(track.streamUrl, item.streamUrl);
    assert.equal('preview' in track, false);
    // Same for a Subsonic track queued the same way.
    const sub: StreamTrackMetadata = { id: 'subsonic:abc123', title: 'Sub Song', artist: 'S', source: 'subsonic', streamUrl: FULL, duration: 200 };
    s.registerResolvedStream(sub, { streamUrl: FULL, mimeType: 'audio/mpeg', duration: 200 });
    const subMeta = new SpotubeStreamService().getCachedStreamTrack('stream:subsonic:abc123');
    assert.ok(subMeta);
    assert.equal(streamMetadataToAudioTrack(subMeta, 'stream:subsonic:abc123').id, 'stream:subsonic:abc123');
  });

  test('the saved queue is in the rehydration set even when the live queue is still empty (startup)', () => {
    // At startup refresh() runs while the live queue is [], so prefs.queue is the only copy of the saved queue.
    const wanted = streamRehydrateWanted([], ['stream:audius:YmJWK', 'stream:7'], ['stream:7'], [['stream:9']], 'stream:7');
    assert.ok(wanted.includes('stream:audius:YmJWK'));
    assert.ok(wanted.includes('stream:7'));
    assert.ok(wanted.includes('stream:9'));
    assert.equal(new Set(wanted).size, wanted.length);
    assert.deepEqual(streamRehydrateWanted(['a'], [], [], [], undefined), ['a']);
  });

  test('resolving an Internet Archive stream persists the resolved URL', async () => {
    const { store } = mockStorage();
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({ files: [{ name: 'chapter01.mp3' }, { name: 'chapter02.mp3' }] }),
    })) as typeof fetch;
    try {
      const s = new SpotubeStreamService();
      s.registerMetadata({ id: 'ia:somebook', title: 'Some Book', artist: 'LibriVox', source: 'audiobook' });
      const resolved = await s.resolveInternetArchiveStream('ia:somebook');
      assert.ok(resolved);
      assert.equal(resolved.streamUrl, 'https://archive.org/download/somebook/chapter01.mp3');
      // The resolved URL must reach localStorage: mutating the cached record in place used to make the dedup compare the object against itself and skip the write.
      const stored = JSON.parse(store['anf-spotube-cached-tracks'] ?? '[]');
      const record = stored.find((t: any) => t.id === 'ia:somebook');
      assert.ok(record);
      assert.equal(record.streamUrl, 'https://archive.org/download/somebook/chapter01.mp3');
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test('an audiobook follow part rehydrates as an audiobook, not music', () => {
    // Follow parts are built with kind 'audiobook' in the hub, so they must be registered with source 'audiobook' to keep listening-position restore after a reload.
    const part = streamMetadataToAudioTrack({ id: 'ia:somebook:2', title: 'Chapter 2', artist: 'LibriVox', album: 'Some Book', source: 'audiobook', streamUrl: 'https://archive.org/download/somebook/chapter02.mp3' });
    assert.equal(part.id, 'stream:ia:somebook:2');
    assert.equal(part.kind, 'audiobook');
  });
});

describe('skipTrackIds skips flagged tracks instead of looping', () => {
  const queue = ['a', 'b', 'c', 'd'];
  const isPreview = (id: string) => id === 'b' || id === 'c';

  test('forward step lands on the next full track', () => {
    assert.equal(skipTrackIds(queue, 'b', 'off', false, isPreview, 1), 'd');
  });

  test('a full first candidate is returned unchanged', () => {
    assert.equal(skipTrackIds(queue, 'd', 'off', false, isPreview, 1), 'd');
  });

  test('backward step lands on the previous full track', () => {
    assert.equal(skipTrackIds(queue, 'c', 'off', false, isPreview, -1), 'a');
  });

  test('repeat-all wraps past previews to the first full track', () => {
    assert.equal(skipTrackIds(['a', 'b', 'c'], 'c', 'all', true, isPreview, 1), 'a');
  });

  test('a queue of only previews terminates instead of looping', () => {
    assert.equal(skipTrackIds(['b', 'c'], 'b', 'all', true, isPreview, 1), undefined);
    assert.equal(skipTrackIds(['b', 'c'], 'b', 'off', false, () => true, 1), undefined);
  });

  test('a clip-only track id is skipped to the next full song, in either direction', () => {
    // The predicate step() and nextPlayableId() use: a queue id is skipped
    // exactly when the library track behind it is a clip-only track.
    const queue = ['a', 'clip', 'b'];
    const isClip = (id: string) => isClipOnlyTrack({ streamUrl: id === 'clip' ? 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/clip.m4a' : undefined });
    assert.equal(skipTrackIds(queue, 'clip', 'off', false, isClip, 1), 'b');
    assert.equal(skipTrackIds(queue, 'clip', 'off', false, isClip, -1), 'a');
    assert.equal(skipTrackIds(['clip'], 'clip', 'off', false, isClip, 1), undefined);
  });
});

describe('voice "play X" never confirms a preview-only clip', () => {
  test('preview-only failure says only a 30-second clip is available', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      searchMusic: async () => false,
      searchMusicFailure: () => 'preview-only',
    });
    const res = await agent.processVoiceInput('play Wimbo wangu');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'search_play_music');
    assert.match(res.speechReply, /30-second clip is available/);
    assert.doesNotMatch(res.speechReply, /Playing "Wimbo wangu"/);
  });

  test('a plain not-found failure keeps the generic reply', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      searchMusic: async () => false,
    });
    const res = await agent.processVoiceInput('play Wimbo wangu');
    assert.ok(res.handled);
    assert.match(res.speechReply, /Searched Music Hub for "Wimbo wangu"/);
    assert.doesNotMatch(res.speechReply, /30-second clip/);
  });

  test('a real play still says Playing', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      searchMusic: async () => true,
    });
    const res = await agent.processVoiceInput('play Wimbo wangu');
    assert.ok(res.handled);
    assert.match(res.speechReply, /Playing "Wimbo wangu" for you now/);
  });
});
