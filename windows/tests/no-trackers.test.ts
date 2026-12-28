// Hostile no-tracker gate (audit lane A, Dec 27): shipped entry surfaces and
// default config must carry no tracker/analytics/third-party script, font or
// beacon load. The media ad shield is deliberately excluded: it names ad hosts
// only to block them inside the user-played YouTube embed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TRACKERS = [
  'googletagmanager.com', 'google-analytics.com', 'connect.facebook.net',
  'static.hotjar.com', 'edge.fullstory.com', 'clarity.ms', 'cdn.mxpnl.com',
  'cdn.segment.com', 'cdn.amplitude.com', 'sentry.io', 'app.posthog.com',
  'analytics.tiktok.com', 'snap.licdn.com', 'fonts.googleapis.com',
  'fonts.gstatic.com', 'cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com',
  'sendBeacon', 'fingerprintjs',
];
const SURFACES = [
  '../index.html', '../workspace.html', '../settings.html', '../companion.html',
  '../kevo-float.html', '../package.json', '../src-tauri/tauri.conf.json',
  '../../android/web/index.html', '../../android/package.json', '../../docs/index.html',
];

test('no tracker URL or beacon in shipped entry surfaces or default config', () => {
  for (const surface of SURFACES) {
    const text = read(surface);
    for (const tracker of TRACKERS) {
      assert.ok(!text.includes(tracker), `${surface} must not reference ${tracker}`);
    }
    assert.doesNotMatch(text, /<script[^>]+src=["']https?:\/\//, `${surface}: no remote script`);
    assert.doesNotMatch(text, /<link[^>]+href=["']https?:\/\//, `${surface}: no remote stylesheet/font`);
    assert.doesNotMatch(text, /<iframe[^>]+src=["']https?:\/\//, `${surface}: no pre-loaded third-party iframe`);
  }
});

test('CSP keeps scripts self-only on desktop and Android shells', () => {
  assert.match(read('../src-tauri/tauri.conf.json'), /script-src 'self'/);
  assert.match(read('../../android/web/index.html'), /script-src 'self'/);
});

test('YouTube embed does not load before the play tap (restore stays unloaded)', () => {
  const hub = read('../src/workspace/music-hub.ts');
  assert.doesNotMatch(hub, /ytFrame\.src=[^;]*autoplay=0/, 'no paused-embed pre-load');
  assert.match(hub, /ytFrame\.removeAttribute\('src'\);/, 'unplayed embed has no src');
  assert.match(hub, /if\(!ytFrame\.getAttribute\('src'\)\)\{/, 'resume() checks for an unloaded embed');
  assert.match(hub, /ytFrame\.src=source;\}/, 'resume() loads the embed on play');
});
