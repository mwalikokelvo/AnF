// Music Hub: the Streaming tab hid the header search box, but the Streaming tab's own search
// input was lost in the Nov 10 restore (616a933f), so the tab had no search box at all.
// Kelvin approved the fix Dec 13. (Grok, Bug Fix)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');

// The Streaming tab body: from its section comment to the next top-level tab section.
function streamingTabSource(): string {
  const start = hub.indexOf("// --- TAB: STREAMING");
  assert.ok(start >= 0, 'Streaming tab section not found');
  const end = hub.indexOf('// --- TAB:', start + 10);
  return hub.slice(start, end > start ? end : undefined);
}

// Does the Streaming tab render a search input of its own?
function streamingTabHasOwnSearch(): boolean {
  return /h\('input',\s*\{[^}]*type:\s*'search'/.test(streamingTabSource())
    || /smartSearchInput/.test(streamingTabSource());
}

// Is the shared header search hidden while the Streaming tab is shown?
function headerSearchHiddenOnStreaming(): boolean {
  return /searchLabel\.style\.display\s*=\s*tab\s*===\s*'streaming'\s*\?\s*'none'/.test(hub)
    || /searchLabel\.hidden\s*=\s*tab\s*===\s*'streaming'\s*;/.test(hub);
}

test('the Streaming tab shows a search box: its own input, or the header search left visible', () => {
  assert.ok(
    streamingTabHasOwnSearch() || !headerSearchHiddenOnStreaming(),
    'The Streaming tab hides the header search and renders no search input of its own',
  );
});

test('the header search still drives Streaming searches (typing and Enter)', () => {
  assert.match(hub, /if\(tab==='streaming'\)\{\s*streamingQuery=search\.value;\s*directUrlInput=search\.value;/);
  assert.match(hub, /if\(tab==='streaming'\)\{\s*streamingQuery=q;\s*streamingBusy=true;/);
});
