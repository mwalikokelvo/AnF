import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('expand lyrics: synced lines, matching selectors, Esc focus restore', () => {
  const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/workspace/music-hub.css', import.meta.url), 'utf8');
  assert.match(hub, /parseLyrics\(flowTrack\.lyrics\)/);
  assert.match(hub, /activeLine\(flowLyrics, audio\.currentTime/);
  assert.match(hub, /'aria-expanded': 'false'/);
  assert.match(hub, /KeyboardEvent\)\.key === 'Escape'/);
  assert.match(hub, /expandBtn\.focus\(\)/);
  assert.match(css, /\.expanded \.music-flow-current-line/);
  assert.match(css, /\.expanded \.music-flow-next-line/);
  assert.doesNotMatch(css, /music-flow-lyric-current|music-flow-lyric-next/);
});
