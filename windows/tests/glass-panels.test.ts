import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Glass material, user decisions Dec 22, 2026: full glass panels AND
// floating glass. Pins the recipe, the solid fallbacks, and the bans
// (cream tint measured 1.41:1; blur never animated).
const css = readFileSync(new URL('../src/workspace/anf-design.css', import.meta.url), 'utf8');

test('glass recipe tokens are the measured dark-frost values', () => {
  assert.match(css, /--glass-panel:rgba\(6,32,26,\.58\)/);
  assert.match(css, /--glass-float:rgba\(6,32,26,\.70\)/);
  assert.match(css, /--glass-blur:blur\(18px\) saturate\(1\.25\)/);
  assert.match(css, /--glass-line:rgba\(227,197,101,\.45\)/);
});

test('panels and floating surfaces both use glass', () => {
  for (const sel of ['.resume-card', '.capture-card', '.settings-card', '.message.assistant']) {
    assert.ok(css.includes(`html:not([data-theme-pack]) body ${sel}`), `panel ${sel} not glass`);
  }
  for (const sel of ['.music-player:not(.music-full-player)', '.workspace-header', '.reply-dialog']) {
    assert.ok(css.includes(`html:not([data-theme-pack]) body ${sel}`), `floating ${sel} not glass`);
  }
  assert.match(css, /background:var\(--glass-panel\)/);
  assert.match(css, /background:var\(--glass-float\)/);
});

test('solid fallback for light, reduced transparency, no backdrop-filter', () => {
  assert.match(css, /@media\(prefers-reduced-transparency:reduce\)\{[^}]*--glass-panel:var\(--surface\)/s);
  assert.match(css, /@supports not \(backdrop-filter:blur\(1px\)\)\{[^}]*--glass-blur:none/s);
  assert.match(css, /\[data-theme=light\]\{[^}]*--glass-panel:var\(--surface\)/s);
});

test('blur is never animated and cream glass never returns', () => {
  assert.doesNotMatch(css, /transition:[^;}]*backdrop-filter/);
  assert.doesNotMatch(css, /--glass-(panel|float):rgba\(2[0-9]{2},/);
});
