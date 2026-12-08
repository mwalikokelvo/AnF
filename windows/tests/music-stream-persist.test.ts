import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SpotubeStreamService,
  getCachedStreamTrack,
  registerResolvedStream,
  streamMetadataToAudioTrack,
  type StreamTrackMetadata,
} from '../src/workspace/streaming-provider.js';
import { skipTrackIds } from '../src/workspace/audio-queue.js';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent.js';

const FULL = 'https://rr1.googlevideo.com/full-song';
const PREVIEW = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/clip.m4a';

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
    const item: StreamTrackMetadata = { id: '7', title: 'Wimbo Wangu', artist: 'JTC', source: 'spotube', previewUrl: PREVIEW, duration: 240 };
    const s = new SpotubeStreamService();
    s.registerResolvedStream(item, { streamUrl: FULL, mimeType: 'audio/mp4', duration: 240 });
    assert.ok(JSON.parse(store['anf-spotube-cached-tracks'] ?? '[]').some((t: any) => t.id === '7' && t.streamUrl === FULL));

    // A reload is a fresh service over the same localStorage.
    const reloaded = new SpotubeStreamService();
    const found = reloaded.getCachedStreamTrack('stream:7');
    assert.ok(found);
    assert.equal(found.streamUrl, FULL);
    assert.equal(found.previewUrl, PREVIEW);
    assert.equal(reloaded.getCachedStreamTrack('7')?.streamUrl, FULL);
  });

  test('a preview-only resolution is stored as previewUrl, never as a full stream', () => {
    mockStorage();
    const item: StreamTrackMetadata = { id: '9', title: 'Clip Only', artist: 'X', source: 'spotube', previewUrl: PREVIEW };
    registerResolvedStream(item, { streamUrl: PREVIEW, preview: true });
    const found = getCachedStreamTrack('stream:9');
    assert.ok(found);
    assert.equal(found.streamUrl, undefined);
    assert.equal(found.previewUrl, PREVIEW);
    const track = streamMetadataToAudioTrack(found);
    assert.equal(track.preview, true);
    assert.equal(track.streamUrl, PREVIEW);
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
    assert.equal(yt.preview, false);
    assert.equal(yt.blob.size, 0);
    const audius = streamMetadataToAudioTrack({ id: 'audius:YmJWK', title: 'Lofi', artist: 'DJ', source: 'audius', streamUrl: FULL });
    assert.equal(audius.id, 'audius:YmJWK');
    assert.equal(audius.format, 'audio/mpeg');
  });
});

describe('step() skips preview-only tracks instead of stalling', () => {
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
