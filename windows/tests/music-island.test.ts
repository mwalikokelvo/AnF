import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coverAmbience, islandMiniForView } from '../src/workspace/music-hub.js';

test('cover ambience averages saturated cover pixels, deepened for the shell', () => {
  const red = new Uint8ClampedArray([200, 40, 40, 255, 180, 30, 30, 255]);
  const color = coverAmbience(red)!;
  const [r, g, b] = color.match(/\d+/g)!.map(Number);
  assert.ok(r > g && r > b, color);
  assert.equal(coverAmbience(new Uint8ClampedArray([0, 0, 0, 255])), null);
  assert.equal(coverAmbience(new Uint8ClampedArray([])), null);
});

test('island is mini off the Music tab, full on it', () => {
  assert.equal(islandMiniForView(true), false);
  assert.equal(islandMiniForView(false), true);
});

test('island wiring: clear, auto-mini, hover expand, reduced motion', () => {
  const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/workspace/music-hub.css', import.meta.url), 'utf8');
  assert.match(hub, /Clear player/);
  assert.match(hub, /anf-view-changed/);
  assert.match(css, /music-island-mini:hover/);
  assert.match(css, /music-island-mini:focus-within/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /--island-ambience/);
});

test('cascade: island rules beat the legacy !important pill, mobile included', () => {
  const css = readFileSync(new URL('../src/workspace/music-hub.css', import.meta.url), 'utf8');
  const island = css.slice(css.indexOf('Music island (Kelvin'));
  assert.match(island, /music-player-art\{width:44px!important/);
  assert.match(island, /@media\(max-width:767px\)\{[^}]*width:calc\(100vw - 32px\)!important/);
  assert.match(island, /music-island-mini:not\(\.music-full-player\)\{[^}]*bottom:calc\(var\(--mobile-player-bottom/);
  assert.match(island, /@media\(max-width:900px\)\{[^}]*music-island-clear\{display:grid!important/);
  assert.match(island, /\.music-player\.music-full-player \.music-now>\.music-island-clear\{display:none!important\}/);
});

test('hover keeps ambience glow; restore + title-intercept pinned', () => {
  const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/workspace/music-hub.css', import.meta.url), 'utf8');
  assert.match(css, /\.music-player:not\(\.music-full-player\):hover\{box-shadow:[^}]*--island-ambience[^}]*!important\}/);
  assert.match(css, /button\.music-play\{width:38px!important/);
  assert.equal((hub.match(/dock\.hidden=false;syncIsland\(\)/g) || []).length, 2);
  assert.match(hub, /closest\('\.music-now-info'\)[\s\S]{0,200}stopPropagation/);
});
