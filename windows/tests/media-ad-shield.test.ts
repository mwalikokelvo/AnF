import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// The shield is a plain script injected by lib.rs into every workspace frame;
// run it here in a sandbox that stands in for one frame.
const SOURCE = readFileSync(new URL('../src-tauri/src/media_ad_shield.js', import.meta.url), 'utf8');

class FakeXhr {
  aborted = false; sent = false;
  open(_method: string, _url: string) {}
  send() { this.sent = true; }
  abort() { this.aborted = true; }
}

function frame(href: string) {
  const fetched: string[] = [];
  const beacons: string[] = [];
  const styles: { id: string; textContent: string }[] = [];
  const win: any = {
    location: new URL(href),
    URL,
    JSON: { parse: JSON.parse, stringify: JSON.stringify },
    Promise,
    Response,
    Object,
    XMLHttpRequest: class extends FakeXhr {},
    navigator: { sendBeacon: (url: string) => { beacons.push(url); return true; } },
    fetch: async (input: string) => { fetched.push(String(input)); return new Response('{"ok":true}'); },
    document: {
      head: { appendChild: (el: any) => styles.push(el) },
      documentElement: {},
      getElementById: (id: string) => styles.find(s => s.id === id) || null,
      createElement: () => ({ id: '', textContent: '' }),
      querySelector: () => null,
      addEventListener: () => {},
    },
    MutationObserver: class { observe() {} },
    isFinite,
  };
  win.window = win;
  const originalFetch = win.fetch;
  vm.runInNewContext(SOURCE, win);
  return { win, fetched, beacons, styles, originalFetch };
}

test('leaves every non-YouTube frame, including the app itself, untouched', () => {
  for (const href of ['http://tauri.localhost/workspace.html', 'https://discoveryprovider.audius.co/', 'https://notyoutube.com/']) {
    const { win, originalFetch, styles } = frame(href);
    assert.equal(win.fetch, originalFetch, href);
    assert.equal(win.JSON.parse, JSON.parse, href);
    assert.equal(styles.length, 0, href);
  }
});

test('strips the ad schedule from player data decoded with JSON.parse', () => {
  const { win } = frame('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  const data = win.JSON.parse(JSON.stringify({
    playerResponse: { adPlacements: [{ kind: 'preroll' }], playerAds: [1], videoDetails: { videoId: 'dQw4w9WgXcQ' } },
    adSlots: [{ slot: 1 }],
  }));
  assert.deepEqual(data, { playerResponse: { videoDetails: { videoId: 'dQw4w9WgXcQ' } } });
  assert.equal(win.JSON.parse('3'), 3);
  assert.equal(win.JSON.parse('null'), null);
});

test('strips ads from fetched player responses and the initial player response', async () => {
  const { win } = frame('https://www.youtube.com/embed/abc');
  const res = new win.Response(JSON.stringify({ adPlacements: [1], streamingData: { formats: [] } }));
  assert.deepEqual(await res.json(), { streamingData: { formats: [] } });
  win.ytInitialPlayerResponse = { adSlots: [1], playabilityStatus: { status: 'OK' } };
  assert.deepEqual(win.ytInitialPlayerResponse, { playabilityStatus: { status: 'OK' } });
});

test('answers ad and ad-measurement requests locally and lets the video through', async () => {
  const { win, fetched } = frame('https://www.youtube-nocookie.com/embed/abc');
  for (const url of [
    'https://googleads.g.doubleclick.net/pagead/id',
    'https://www.youtube.com/api/stats/ads?ver=2',
    '/pagead/adview?ai=1',
    'https://www.youtube.com/get_midroll_info?ei=1',
    'https://static.doubleclick.net/instream/ad_status.js',
    'https://imasdk.googleapis.com/js/sdkloader/ima3.js',
  ]) {
    const res = await win.fetch(url);
    assert.equal(res.status, 204, url);
  }
  assert.deepEqual(fetched, []);
  await win.fetch('https://www.youtube.com/youtubei/v1/player?key=x');
  await win.fetch(new Request('https://rr1---sn-abc.googlevideo.com/videoplayback?id=1'));
  assert.equal(fetched.length, 2);
});

test('blocks ad XHRs and beacons but not ordinary ones', () => {
  const { win, beacons } = frame('https://m.youtube.com/embed/abc');
  const ad = new win.XMLHttpRequest();
  ad.open('GET', 'https://www.youtube.com/pagead/viewthroughconversion/1');
  ad.send();
  assert.equal(ad.sent, false);
  assert.equal(ad.aborted, true);
  const ok = new win.XMLHttpRequest();
  ok.open('POST', 'https://www.youtube.com/youtubei/v1/next');
  ok.send();
  assert.equal(ok.sent, true);
  assert.equal(win.navigator.sendBeacon('https://www.youtube.com/api/stats/ads?x=1'), true);
  win.navigator.sendBeacon('https://www.youtube.com/api/stats/watchtime?x=1');
  assert.deepEqual(beacons, ['https://www.youtube.com/api/stats/watchtime?x=1']);
});

test('adds the ad-hiding style once per YouTube frame', () => {
  const { styles } = frame('https://www.youtube.com/embed/abc');
  assert.equal(styles.length, 1);
  assert.match(styles[0].textContent, /\.ytp-ad-module/);
  assert.match(styles[0].textContent, /display:none!important/);
});
