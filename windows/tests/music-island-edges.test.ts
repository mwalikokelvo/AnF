// Edge tests for the music island cover ambience (#400/#403). (Grok, Test Writer, Dec 13 evening)
import test from 'node:test';
import assert from 'node:assert/strict';
import { coverAmbience, trackBadge } from '../src/workspace/music-hub.js';

const rgb = (s: string) => s.match(/\d+/g)!.map(Number);
const px = (...rows: number[][]) => new Uint8ClampedArray(rows.flat());

test('see-through, near-black and near-white pixels never tint the glow', () => {
  assert.equal(coverAmbience(px([200, 40, 40, 100])), null); // mostly transparent
  assert.equal(coverAmbience(px([10, 10, 10, 255], [250, 250, 250, 255])), null);
  // A blue cover with a transparent red border stays blue.
  const [r, , b] = rgb(coverAmbience(px([255, 0, 0, 0], [30, 60, 200, 255]))!);
  assert.ok(b > r);
});

test('saturated colour outweighs grey on the same cover', () => {
  const [r, g, b] = rgb(coverAmbience(px([128, 128, 128, 255], [128, 128, 128, 255], [200, 30, 30, 255]))!);
  assert.ok(r > g && r > b && r - g > 20, `${r},${g},${b}`);
});

test('glow stays deep: every channel between the dark shell floor and mid-tone', () => {
  for (const p of [[25, 25, 25, 255], [245, 245, 245, 255], [245, 24, 24, 255], [24, 245, 130, 255]]) {
    for (const v of rgb(coverAmbience(px(p))!)) assert.ok(v >= 31 && v <= 153, `${p} -> ${v}`);
  }
  // RGB data with no alpha channel (3 values) still reads as opaque.
  assert.ok(coverAmbience([200, 40, 40]));
});

test('YouTube embed lane tracks, including pasted playlists, wear the YouTube badge', () => {
  const base = { title: 't', artist: 'a', name: 't', kind: 'music', blob: new Blob(), created: 0 } as any;
  assert.equal(trackBadge({ ...base, id: 'stream:yt:dQw4w9WgXcQ', format: 'youtube-embed' }).kind, 'youtube');
  assert.equal(trackBadge({ ...base, id: 'stream:ytlist:PL1234567890abc', format: 'youtube-embed' }).kind, 'youtube');
});
