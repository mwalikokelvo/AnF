import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SpotubeStreamService, StreamResolutionError, STREAM_INSTANCES, resetInstanceHealth } from '../src/workspace/streaming-provider.js';
import { setOnlineLookups } from '../src/workspace/online-lookups.js';
import { clearUserInvidiousInstance, setUserInvidiousInstance } from '../src/workspace/user-invidious.js';

const ID = 'b8CMDOzLi9Q';
const URL_ = `https://www.youtube.com/watch?v=${ID}&list=RD${ID}&start_radio=1&pp=0gcJCfwAo7VqN5tD`;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const okPiped = () => json({ title: 'T', author: 'U', lengthSeconds: 200 });
const hostOf = (u: string) => new URL(u).hostname;

describe('YouTube resolution via the user instance', () => {
  const realFetch = globalThis.fetch;
  let calls: string[] = [];
  const stub = (answer: (u: URL, n: number) => Response | Promise<Response>) => {
    calls = [];
    globalThis.fetch = (async (input: any) => { calls.push(String(input)); return answer(new URL(String(input)), calls.length); }) as typeof fetch;
  };
  beforeEach(() => { resetInstanceHealth(); setOnlineLookups(true); setUserInvidiousInstance('https://inv.example.org', true); });
  afterEach(() => { setOnlineLookups(false); clearUserInvidiousInstance(); globalThis.fetch = realFetch; resetInstanceHealth(); });
  const fail = (): Promise<StreamResolutionError> => new SpotubeStreamService().resolveDirectUrl(URL_).then(() => { throw Error('expected a failure'); }, e => e);

  test('every instance unreachable: says so, tries all, same message family as before', async () => {
    stub(() => { throw new TypeError('network down'); });
    const e = await fail();
    assert.equal(e.code, 'youtube-unresolved');
    assert.match(e.message, /no instance answered/i);
    assert.match(e.message, /try again/i);
    assert.equal(calls.length, 1);
  });

  test('rate limited or blocked instances (429, bot check) count as unreachable, not as a bad video', async () => {
    stub((_u, n) => n % 2 ? json({ error: 'Too many requests' }, 429) : json({ message: "Sign in to confirm you're not a bot" }, 500));
    assert.equal((await fail()).code, 'youtube-unresolved');
    assert.equal(calls.length, 1);
  });

  test('an instance that says the video is unavailable is believed: no further instances are asked', async () => {
    stub(() => json({ error: 'ContentNotAvailableException', message: 'This video is unavailable' }, 500));
    const e = await fail();
    assert.equal(e.code, 'youtube-unavailable');
    assert.match(e.message, /unavailable/i);
    assert.doesNotMatch(e.message, /no instance answered/i);
    assert.equal(calls.length, 1);
  });

  test('a 404 is also "unavailable"', async () => {
    stub(() => json({ error: 'not found' }, 404));
    assert.equal((await fail()).code, 'youtube-unavailable');
  });

  test('metadata without audio streams still resolves to the embed', async () => {
    stub(() => json({ title: 'Live', author: 'U', lengthSeconds: 60 }));
    const res = await new SpotubeStreamService().resolveDirectUrl(URL_);
    assert.ok(res?.stream.streamUrl.startsWith('https://www.youtube-nocookie.com/embed/'));
  });




  test('a YouTube search result resolves to the embed, never extraction', async () => {
    stub(() => json({ message: 'This video is unavailable' }, 500));
    const s = new SpotubeStreamService();
    const r = await s.resolveStream({ id: `yt:${ID}`, title: 'x', artist: 'y', source: 'youtube' });
    assert.ok(r?.streamUrl.startsWith('https://www.youtube-nocookie.com/embed/'));
  });
});

describe('the instance list', () => {
  const conf = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  const connect = (key: string) => new Set<string>((conf.app.security[key] as string).split(';').map(d => d.trim().split(/\s+/)).find(d => d[0] === 'connect-src')!.slice(1));
  test('bundles no instance and CSP names no instance host', () => {
    assert.deepEqual(STREAM_INSTANCES, []);
    for (const key of ['csp', 'devCsp']) for (const host of ['https://inv.nadeko.net', 'https://invidious.nerdvpn.de', 'https://pipedapi.kavin.rocks', 'https://pipedapi.leptons.xyz', 'https://piped-api.privacy.com.de', 'https://pipedapi.adminforge.de']) assert.ok(!connect(key).has(host), key + ' still allows ' + host);
  });
});
