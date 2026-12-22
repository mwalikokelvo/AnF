import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Glass material, user decisions Dec 22, 2026: full glass panels AND
// floating glass. Cascade-aware: independent review found the first cut
// silently defeated by anf-tonal.css (ID specificity, later import) and
// music-hub !important, while a single-file regex test passed. These
// checks pin import order and the defeating rules, not just the recipe.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../src/workspace/anf-glass.css');
const mainTs = read('../src/workspace/main.ts');
const androidMain = read('../../android/web/main.ts');
const musicCss = read('../src/workspace/music-hub.css');
const designCss = read('../src/workspace/anf-design.css');

test('glass sheet imports last on Windows and Android', () => {
  assert.ok(mainTs.indexOf("import './anf-glass.css'") > mainTs.indexOf("import './anf-tonal.css'"),
    'Windows: glass must import after tonal or tonal solid cards win');
  assert.ok(androidMain.indexOf('anf-glass.css') > androidMain.indexOf("import './anf-color.css'"),
    'Android: glass must import after colour sheets');
  assert.doesNotMatch(designCss, /--glass-panel:/, 'glass tokens must not live in the early sheet');
});

test('music island background is not locked with !important', () => {
  const islands = [...musicCss.matchAll(/\.music-player:not\(\.music-full-player\)\s*\{[^}]*\}/g)].map(m => m[0]);
  assert.ok(islands.length >= 2, 'island rules not found');
  for (const island of islands) {
    assert.doesNotMatch(island, /(background|border|box-shadow|backdrop-filter):[^;]*!important/,
      'island !important would defeat floating glass');
  }
});

test('glass recipe tokens are the measured dark-frost values', () => {
  assert.match(css, /--glass-panel:rgba\(6,32,26,\.58\)/);
  assert.match(css, /--glass-float:rgba\(6,32,26,\.70\)/);
  assert.match(css, /--glass-blur:blur\(18px\) saturate\(1\.25\)/);
  assert.match(css, /--glass-line:rgba\(227,197,101,\.45\)/);
});

test('panels and floating surfaces both use glass, real selectors only', () => {
  for (const sel of ['.resume-card', '.capture-card', '.library-card', '.settings-card',
    '.message.assistant', '.workspace-panel>details']) {
    assert.ok(css.includes(sel), `panel ${sel} not glass`);
  }
  for (const sel of ['.music-player:not(.music-full-player)', '.workspace-header',
    '.reply-dialog', '.writing-tools-dropdown', '.bottom-nav']) {
    assert.ok(css.includes(sel), `floating ${sel} not glass`);
  }
  assert.doesNotMatch(css, /\.writing-tools-menu(?![-\w])/, 'wrapper is not the menu surface');
  assert.match(css, /background:var\(--glass-panel\)/);
  assert.match(css, /background:var\(--glass-float\)/);
});

test('solid fallback for light, system-light, reduced transparency, no backdrop-filter', () => {
  assert.match(css, /@media\(prefers-reduced-transparency:reduce\)\{[^}]*--glass-panel:var\(--surface\)/s);
  assert.match(css, /@media\(prefers-color-scheme:light\)\{[^}]*--glass-panel:var\(--surface\)/s);
  assert.match(css, /@supports not \(backdrop-filter:blur\(1px\)\)\{[^}]*--glass-blur:none/s);
  assert.match(css, /\[data-theme=light\][^{]*\{[^}]*--glass-panel:var\(--surface\)/s);
  // Fallback highlight must be a valid shadow, or box-shadow drops entirely.
  assert.doesNotMatch(css, /--glass-highlight:none/);
  assert.match(css, /--glass-highlight:inset 0 0 0 transparent/);
  // Contour ground falls back too.
  assert.match(css, /--glass-ground:var\(--bg\)/);
});

test('blur is never animated and cream glass never returns', () => {
  assert.doesNotMatch(css, /transition:[^;}]*backdrop-filter/);
  assert.doesNotMatch(css, /--glass-(panel|float):rgba\(2[0-9]{2},/);
});

test('light muted, contour ground and player fallback stay pinned', () => {
  assert.match(css, /--glass-muted-panel:#4a6055/);
  assert.match(css, /body:not\(\.music-view\) #workspace-root \.panel-host/);
  assert.match(css, /--glass-player:#121618/);
  assert.match(css, /background:var\(--glass-player\)/);
  assert.match(css, /color:#f4f7f5;\/\* player ground/);
  assert.match(css, /body:has\(#workspace-root\[data-theme=light\]\)/);
});
