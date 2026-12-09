import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  playsDirectInElement,
  isPlayableDirectStream,
  isClipOnlyTrack,
} from '../src/workspace/music-hub.js';

// A dead Audius / Archive.org link answering with an HTML error page used to
// reach the <audio> element (in select() and in the background prefetch) and
// log "Missing decoder: text/html" from GStreamer on Linux. Only pasted
// custom links were checked (verifyAudioUrl in the paste flow); catalogue,
// restored and prefetched streams were handed over unverified.
describe('direct-to-element streams are checked for audio before playback', () => {
  test('Audius and Archive.org streams go straight to the element, so they need the check', () => {
    assert.equal(playsDirectInElement('https://discoveryprovider.audius.co/v1/tracks/123/stream?app_name=AnF'), true);
    assert.equal(playsDirectInElement('https://archive.org/download/some-book/track01.mp3'), true);
    assert.equal(playsDirectInElement('https://ia800000.us.archive.org/1/items/x/y.mp3'), true);
  });

  test('Rust-fetched and iTunes / googlevideo URLs never reach the element unchecked', () => {
    assert.equal(playsDirectInElement('https://rr1---sn.googlevideo.com/videoplayback?x=1'), false);
    assert.equal(playsDirectInElement('https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a'), false);
  });

  test('not an https URL, or no URL at all, is never a direct stream', () => {
    assert.equal(playsDirectInElement(''), false);
    assert.equal(playsDirectInElement('http://example.org/song.mp3'), false);
    assert.equal(playsDirectInElement('not a url'), false);
    assert.equal(playsDirectInElement('blob:https://example.org/abc'), false);
  });

  // The probe behind verifyAudioUrl: HEAD first, then a Range GET when HEAD
  // fails or answers without a length.
  const stubFetch = (head: Response, range?: Response) => (async (_url: unknown, init?: any) => {
    if (init?.method === 'HEAD') return head;
    return range ?? new Response('', { status: 500 });
  }) as any;

  test('a page answering text/html is refused', async () => {
    assert.equal(
      await isPlayableDirectStream(
        'https://discoveryprovider.audius.co/v1/tracks/123/stream',
        stubFetch(new Response('<html>gone</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } })),
      ),
      false,
    );
    assert.equal(
      await isPlayableDirectStream(
        'https://archive.org/download/x/y.mp3',
        stubFetch(new Response('{"error":"not found"}', { headers: { 'content-type': 'application/json' } })),
      ),
      false,
    );
  });

  test('real audio is allowed', async () => {
    assert.equal(
      await isPlayableDirectStream(
        'https://discoveryprovider.audius.co/v1/tracks/123/stream',
        stubFetch(new Response(null, { headers: { 'content-type': 'audio/mpeg', 'content-length': '4000000' } })),
      ),
      true,
    );
  });

  test('an inconclusive answer still plays, as before — the player decides then', async () => {
    // The fetch itself fails (offline, or a host the CSP blocks).
    assert.equal(
      await isPlayableDirectStream('https://example.org/song.mp3', (async () => { throw new TypeError('blocked'); }) as any),
      true,
    );
    // HEAD refuses the method and the Range fallback answers with audio.
    assert.equal(
      await isPlayableDirectStream(
        'https://example.org/song.mp3',
        stubFetch(
          new Response('', { status: 405, headers: { 'content-type': 'text/html' } }),
          new Response(null, { status: 206, headers: { 'content-type': 'audio/mpeg', 'content-range': 'bytes 0-0/4000000' } }),
        ),
      ),
      true,
    );
    // Both probes fail with a server error and no usable type: inconclusive.
    assert.equal(
      await isPlayableDirectStream(
        'https://example.org/song.mp3',
        stubFetch(new Response('', { status: 500 })),
      ),
      true,
    );
  });
});

// The clip predicate both select() and searchAndPlay's local branch use:
// an iTunes clip URL can never be a full song, so it is refused honestly
// in both places instead of "Playing…". No hub harness exists (createMusicHub
// needs DOM/IndexedDB), so the decision itself is tested here, the same way
// playsDirectInElement / isPlayableDirectStream are tested above and then
// trusted inside select().
describe('a clip-only track is never played, by any path', () => {
  test('an iTunes clip URL is a clip, whatever the track shape', () => {
    assert.equal(isClipOnlyTrack({ streamUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/clip.m4a' }), true);
    assert.equal(isClipOnlyTrack({ streamUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a' }), true);
  });

  test('a full stream, a local file, or no URL at all is not a clip', () => {
    assert.equal(isClipOnlyTrack({ streamUrl: 'https://rr1.googlevideo.com/full' }), false);
    assert.equal(isClipOnlyTrack({ streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/123/stream' }), false);
    assert.equal(isClipOnlyTrack({}), false);
    assert.equal(isClipOnlyTrack({ streamUrl: '' }), false);
  });
});
