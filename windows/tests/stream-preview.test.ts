import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { SpotubeStreamService, rankFullSongCandidates, shouldResolveCatalogueTrack, type StreamTrackMetadata } from '../src/workspace/streaming-provider.js';
import { setOnlineLookups } from '../src/workspace/online-lookups.js';

const PREVIEW = 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/clip.m4a';
const itunes = { results: [{ trackId: 7, trackName: 'WIMBO WANGU', artistName: 'JTC ARUSHA', collectionName: 'WIMBO WANGU - Single', trackTimeMillis: 240000, artworkUrl100: 'https://is1-ssl.mzstatic.com/a.jpg', previewUrl: PREVIEW }] };
const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });

describe('full-length matches outrank 30 s clips', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { setOnlineLookups(false); globalThis.fetch = realFetch; });

  test('a 30 s upload is dropped when the song is longer, and the closest full recording is first', () => {
    const ranked = rankFullSongCandidates([
      { id: 'clip', title: 'Song (Preview)', duration: 30 },
      { id: 'live', title: 'Song live', duration: 400 },
      { id: 'full', title: 'Song', duration: 242 },
    ], 240);
    assert.deepEqual(ranked.map(c => c.id), ['full', 'live']);
  });

  test('a dead close match falls through to the next full recording, not the 30 s clip', async () => {
    setOnlineLookups(true);
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.hostname === 'itunes.apple.com') return json(itunes);
      if (u.pathname.startsWith('/search')) return json({ items: [
        { url: '/watch?v=shortclip11', title: 'WIMBO WANGU (Preview)', duration: 30 },
        { url: '/watch?v=closest1111', title: 'WIMBO WANGU', duration: 242 },
        { url: '/watch?v=liveversion', title: 'WIMBO WANGU live', duration: 400 },
      ] });
      if (u.pathname.includes('closest1111')) return new Response('down', { status: 503 });
      if (u.pathname.includes('shortclip11')) return json({ duration: 30, audioStreams: [{ url: 'https://rr1.googlevideo.com/clip30', mimeType: 'audio/mp4', bitrate: 96000 }] });
      return json({ title: 'WIMBO WANGU live', duration: 400, audioStreams: [{ url: 'https://rr1.googlevideo.com/live', mimeType: 'audio/mp4', bitrate: 128000 }] });
    }) as typeof fetch;
    const s = new SpotubeStreamService();
    const [t] = await s.searchTracks('wimbo wangu');
    const r = await s.resolveStream(t);
    assert.ok(r);
    assert.equal(r.streamUrl, 'https://rr1.googlevideo.com/live');
    assert.equal(r.duration, 400);
  });

  test('every hit being a clip leaves nothing to play as the song', () => {
    assert.deepEqual(rankFullSongCandidates([{ id: 'clip', title: 'Song', duration: 30 }], 240), []);
  });

  test('a music-filter clip does not hide the full recording on the general search', async () => {
    setOnlineLookups(true);
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.hostname === 'itunes.apple.com') return json(itunes);
      if (u.pathname.startsWith('/search') && u.searchParams.get('filter') === 'music_songs') {
        return json({ items: [{ url: '/watch?v=shortclip11', title: 'WIMBO WANGU', duration: 30 }] });
      }
      if (u.pathname.startsWith('/search')) {
        return json({ items: [{ url: '/watch?v=zn1FHSWPaTk', title: 'WIMBO WANGU', uploaderName: 'JTC ARUSHA', duration: 240 }] });
      }
      if (u.pathname.includes('shortclip11')) return json({ title: 'WIMBO WANGU', duration: 30, audioStreams: [{ url: 'https://rr1.googlevideo.com/clip30', mimeType: 'audio/mp4', bitrate: 96000 }] });
      return json({ title: 'WIMBO WANGU', uploader: 'JTC ARUSHA', duration: 240, audioStreams: [{ url: 'https://rr1.googlevideo.com/full', mimeType: 'audio/mp4', bitrate: 128000 }] });
    }) as typeof fetch;
    const s = new SpotubeStreamService();
    const [t] = await s.searchTracks('wimbo wangu');
    t.streamUrl = PREVIEW;
    const r = await s.resolveStream(t);
    assert.ok(r);
    assert.equal(r.streamUrl, 'https://rr1.googlevideo.com/full');
    assert.notEqual(r.streamUrl, PREVIEW);
    assert.equal(r.duration, 240);
  });

  test('a 30 s hit reported in milliseconds does not block the full recording', async () => {
    setOnlineLookups(true);
    let queries = 0;
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.hostname === 'itunes.apple.com') return json(itunes);
      if (u.pathname.startsWith('/search')) {
        queries += 1;
        const q = u.searchParams.get('q') || '';
        if (q.includes('audio')) {
          return json({ items: [{ url: '/watch?v=zn1FHSWPaTk', title: 'WIMBO WANGU', duration: 240 }] });
        }
        return json({ items: [{ url: '/watch?v=shortclip11', title: 'WIMBO WANGU', duration: 30000 }] });
      }
      if (u.pathname.includes('shortclip11')) return json({ title: 'WIMBO WANGU', duration: 30, audioStreams: [{ url: 'https://rr1.googlevideo.com/clip30', mimeType: 'audio/mp4', bitrate: 96000 }] });
      return json({ title: 'WIMBO WANGU', duration: 240, audioStreams: [{ url: 'https://rr1.googlevideo.com/full', mimeType: 'audio/mp4', bitrate: 128000 }] });
    }) as typeof fetch;
    const s = new SpotubeStreamService();
    const [t] = await s.searchTracks('wimbo wangu');
    const r = await s.resolveStream(t);
    assert.ok(r);
    assert.equal(r.streamUrl, 'https://rr1.googlevideo.com/full');
    assert.notEqual(r.streamUrl, PREVIEW);
    assert.equal(r.duration, 240);
    assert.ok(queries >= 2);
  });
});

describe('30 s previews are never presented as the full song', () => {
  const realFetch = globalThis.fetch;
  let youtubeUp = false;
  const stub = () => {
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.hostname === 'itunes.apple.com') return json(itunes);
      if (!youtubeUp) return new Response('busy', { status: 503 });
      if (u.pathname.startsWith('/search')) return json({ items: [{ url: '/watch?v=zn1FHSWPaTk', title: 'Full', uploaderName: 'JTC', duration: 240 }] });
      return json({ title: 'Full', uploader: 'JTC', duration: 240, audioStreams: [{ url: 'https://rr1.googlevideo.com/full', mimeType: 'audio/mp4', bitrate: 128000 }] });
    }) as typeof fetch;
  };
  afterEach(() => { setOnlineLookups(false); globalThis.fetch = realFetch; youtubeUp = false; });

  const find = async () => { setOnlineLookups(true); stub(); const s = new SpotubeStreamService(); const [t] = await s.searchTracks('wimbo wangu'); assert.ok(t); return { s, t }; };

  test('iTunes search results carry no clip URL at all', async () => {
    const { t } = await find();
    assert.equal(t.streamUrl, undefined);
    assert.equal('previewUrl' in t, false);
  });

  test('no full source found: resolveStream returns null, never the clip', async () => {
    const { s, t } = await find();
    const r = await s.resolveStream(t);
    assert.equal(r, null);
  });

  test('a full YouTube match wins over the preview and is not flagged', async () => {
    const { s, t } = await find();
    youtubeUp = true;
    const r = await s.resolveStream(t);
    assert.ok(r);
    assert.equal(r.streamUrl, 'https://rr1.googlevideo.com/full');
  });

  test('a playable 30 s first hit is skipped when a later result is the full song', async () => {
    setOnlineLookups(true);
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.hostname === 'itunes.apple.com') return json(itunes);
      if (u.pathname.startsWith('/search')) return json({ items: [
        { url: '/watch?v=shortclip11', title: 'WIMBO WANGU (Preview)', uploaderName: 'JTC', duration: 30 },
        { url: '/watch?v=zn1FHSWPaTk', title: 'WIMBO WANGU', uploaderName: 'JTC ARUSHA', duration: 240 },
      ] });
      if (u.pathname.includes('shortclip11')) return json({ title: 'WIMBO WANGU (Preview)', duration: 30, audioStreams: [{ url: 'https://rr1.googlevideo.com/clip30', mimeType: 'audio/mp4', bitrate: 96000 }] });
      return json({ title: 'WIMBO WANGU', uploader: 'JTC ARUSHA', duration: 240, audioStreams: [{ url: 'https://rr1.googlevideo.com/full', mimeType: 'audio/mp4', bitrate: 128000 }] });
    }) as typeof fetch;
    const s = new SpotubeStreamService();
    const [t] = await s.searchTracks('wimbo wangu');
    assert.equal(t.duration, 240);
    const r = await s.resolveStream(t);
    assert.ok(r);
    assert.equal(r.streamUrl, 'https://rr1.googlevideo.com/full');
    assert.equal(r.duration, 240);
  });

  test('only a 30 s upload is not played as the song: resolveStream returns null', async () => {
    setOnlineLookups(true);
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.hostname === 'itunes.apple.com') return json(itunes);
      if (u.pathname.startsWith('/search')) return json({ items: [{ url: '/watch?v=shortclip11', title: 'WIMBO WANGU (Preview)', uploaderName: 'JTC', duration: 30 }] });
      return json({ title: 'WIMBO WANGU (Preview)', duration: 30, audioStreams: [{ url: 'https://rr1.googlevideo.com/clip30', mimeType: 'audio/mp4', bitrate: 96000 }] });
    }) as typeof fetch;
    const s = new SpotubeStreamService();
    const [t] = await s.searchTracks('wimbo wangu');
    const r = await s.resolveStream(t);
    assert.equal(r, null);
  });

  test('a catalogue row with no stream is resolved again; a row with a full stream is not', () => {
    const full = 'https://rr1.googlevideo.com/full';
    assert.equal(shouldResolveCatalogueTrack({}), true);
    assert.equal(shouldResolveCatalogueTrack({ streamUrl: full }), false);
    assert.equal(shouldResolveCatalogueTrack({ blobSize: 1200, streamUrl: full }), false);
    assert.equal(shouldResolveCatalogueTrack({ blobSize: 1200 }), false);
  });

  test('stored tracks from older versions had the preview as streamUrl: the clip is dropped, never kept', () => {
    const store: Record<string, string> = { 'anf-spotube-cached-tracks': JSON.stringify([{ id: '7', title: 'Old', artist: 'A', source: 'spotube', streamUrl: PREVIEW }, { id: 'yt:zn1FHSWPaTk', title: 'Y', artist: 'B', source: 'youtube', streamUrl: 'https://rr1.googlevideo.com/x' }, { id: '8', title: 'Upper', artist: 'A', source: 'spotify', streamUrl: 'https://AUDIO-SSL.ITUNES.APPLE.COM/itunes-assets/AudioPreview/v4/clip.m4a' }, { id: '9', title: 'Lookalike', artist: 'A', source: 'spotube', streamUrl: 'https://audio-ssl.itunes.apple.com.evil.example/x.mp3' }]) };
    (globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
    try {
      const s = new SpotubeStreamService();
      return Promise.all([s.getTrack('7'), s.getTrack('yt:zn1FHSWPaTk'), s.getTrack('8'), s.getTrack('9')]).then(([old, yt, upper, lookalike]) => {
        const o = old as StreamTrackMetadata;
        assert.equal(o.streamUrl, undefined);
        assert.equal('previewUrl' in o, false);
        assert.equal(yt?.streamUrl, 'https://rr1.googlevideo.com/x');
        // Hostnames are case-insensitive: an uppercase-host clip is still dropped.
        assert.equal(upper?.streamUrl, undefined);
        // A lookalike host merely containing the iTunes host as a substring is not one.
        assert.equal(lookalike?.streamUrl, 'https://audio-ssl.itunes.apple.com.evil.example/x.mp3');
      });
    } finally { delete (globalThis as any).localStorage; }
  });
});
