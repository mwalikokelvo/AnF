import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { SpotubeStreamService, STREAM_INSTANCES, PIPED_INSTANCES } from '../src/workspace/streaming-provider.js';
import { setOnlineLookups } from '../src/workspace/online-lookups.js';
import { clearUserInvidiousInstance, normalizeInvidiousInstance, setUserInvidiousInstance } from '../src/workspace/user-invidious.js';

const ID = 'zn1FHSWPaTk';
const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });

describe('user Invidious instance only', () => {
  const realFetch = globalThis.fetch;
  let calls: string[] = [];
  const stub = (answer: (path: string, search: URLSearchParams) => Response | undefined) => {
    calls = [];
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      calls.push(u.hostname + u.pathname + u.search);
      if (u.hostname !== 'inv.example.org') return new Response('busy', { status: 503 });
      return answer(u.pathname, u.searchParams) ?? new Response('not found', { status: 404 });
    }) as typeof fetch;
  };
  afterEach(() => { setOnlineLookups(false); clearUserInvidiousInstance(); globalThis.fetch = realFetch; });

  test('no bundled instances; consent and https required', () => {
    assert.deepEqual(STREAM_INSTANCES, []);
    assert.deepEqual(PIPED_INSTANCES, []);
    assert.equal(normalizeInvidiousInstance('http://inv.example.org'), null);
    assert.equal(normalizeInvidiousInstance('https://user:pass@inv.example.org'), null);
    assert.equal(normalizeInvidiousInstance('https://inv.example.org/'), 'https://inv.example.org');
    assert.throws(() => setUserInvidiousInstance('https://inv.example.org', false), /acknowledge/);
  });

  test('no instance set: search asks nobody', async () => {
    setOnlineLookups(true);
    stub(() => json([]));
    assert.deepEqual(await new SpotubeStreamService().searchYouTube('x'), []);
    assert.deepEqual(calls, []);
  });

  test('pasted video: metadata from user instance, playback is the embed only', async () => {
    setOnlineLookups(true);
    setUserInvidiousInstance('https://inv.example.org', true);
    stub(path => path === `/api/v1/videos/${ID}` ? json({
      title: 'Inv Title', author: 'Inv Artist', lengthSeconds: 187,
      adaptiveFormats: [{ type: 'audio/webm', url: 'https://rr1.googlevideo.com/high' }],
    }) : undefined);
    const res = await new SpotubeStreamService().resolveDirectUrl(`https://youtu.be/${ID}`);
    assert.equal(res?.track.title, 'Inv Title');
    assert.ok(res?.stream.streamUrl.startsWith('https://www.youtube-nocookie.com/embed/'));
    assert.ok(calls.every(c => c.startsWith('inv.example.org/api/v1/')), calls.join(' '));
  });

  test('search and playlist use /api/v1 on the user instance', async () => {
    setOnlineLookups(true);
    setUserInvidiousInstance('https://inv.example.org', true);
    stub((path, q) => path === '/api/v1/search' && q.get('type') === 'video' ? json([
      { type: 'video', videoId: ID, title: 'Inv Song', author: 'Inv Band', lengthSeconds: 201, videoThumbnails: [{ url: 'https://inv.example.org/vi/x.jpg' }] },
    ]) : path === '/api/v1/playlists/PLabc123' ? json({
      title: 'Inv List', author: 'Curator', videos: [{ videoId: ID, title: 'One', author: 'A', lengthSeconds: 90 }],
    }) : undefined);
    const service = new SpotubeStreamService();
    const found = await service.searchYouTube('inv song');
    assert.deepEqual(found.map(t => [t.id, t.title]), [[`yt:${ID}`, 'Inv Song']]);
    assert.equal(found[0].artworkUrl, `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
    const col = await service.resolveYouTubePlaylist('PLabc123');
    assert.equal(col?.title, 'Inv List');
  });
});
