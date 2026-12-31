import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initialTopbarScrollState,
  nextTopbarScrollState,
  shownTopbarScrollState,
  type TopbarScrollState,
} from '../src/workspace/topbar-scroll';

// Fast-scroll top bar: a flick down tucks it away, scrolling up, the top
// of the panel, focus inside the bar, a view switch, or the grab handle
// brings it back. Slow reading scroll must never hide it — search, the
// Kevo pill, the project name and Quick note stay reachable.

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

function feed(state: TopbarScrollState, samples: Array<[top: number, time: number]>): TopbarScrollState {
  return samples.reduce(
    (current, [top, time]) => nextTopbarScrollState(current, { top, time }),
    state,
  );
}

/** A fast flick that hides the bar: 60px in 32ms, ending past the floor. */
function hiddenState(): TopbarScrollState {
  const state = feed(shownTopbarScrollState(200, 0), [
    [230, 16],
    [260, 32],
  ]);
  assert.equal(state.visibility, 'hidden');
  return state;
}

test('fast flick down hides the bar once speed and distance both pass', () => {
  const midway = feed(shownTopbarScrollState(200, 0), [[230, 16]]);
  assert.equal(midway.visibility, 'shown', '30 fast px is not yet the 40px distance');
  assert.equal(feed(midway, [[260, 32]]).visibility, 'hidden');
});

test('a single fast wheel burst hides, a slow wheel notch does not', () => {
  assert.equal(feed(shownTopbarScrollState(200, 0), [[300, 100]]).visibility, 'hidden');
  assert.equal(feed(shownTopbarScrollState(200, 0), [[300, 400]]).visibility, 'shown');
});

test('slow reading scroll never hides, however far it goes', () => {
  let state = shownTopbarScrollState(0, 0);
  for (let i = 1; i <= 60; i++) {
    state = nextTopbarScrollState(state, { top: i * 20, time: i * 100 });
  }
  assert.equal(state.visibility, 'shown');
  assert.equal(state.fastDown, 0);
});

test('a slow segment breaks a fast run instead of adding to it', () => {
  const state = feed(shownTopbarScrollState(200, 0), [
    [230, 16], // fast, 30px banked
    [240, 200], // slow segment resets the run
    [270, 216], // fast again, but only 30px banked
  ]);
  assert.equal(state.visibility, 'shown');
  assert.equal(state.fastDown, 30);
});

test('the bar never hides near the top of the panel', () => {
  const state = feed(shownTopbarScrollState(0, 0), [
    [40, 16],
    [80, 32],
    [119, 48],
  ]);
  assert.equal(state.visibility, 'shown');
});

test('scrolling up brings the bar back at any speed, after 24px', () => {
  const almost = feed(hiddenState(), [[240, 500]]);
  assert.equal(almost.visibility, 'hidden', '20px up is not yet enough');
  assert.equal(feed(almost, [[236, 900]]).visibility, 'shown', 'slow upward scroll still shows');
});

test('downward jitter resets upward progress', () => {
  const state = feed(hiddenState(), [
    [240, 100], // 20px up
    [250, 200], // back down: upward progress lost
    [230, 300], // 20px up again, still short of 24
  ]);
  assert.equal(state.visibility, 'hidden');
});

test('returning near the top always shows the bar', () => {
  assert.equal(feed(hiddenState(), [[8, 100]]).visibility, 'shown');
  assert.equal(feed(hiddenState(), [[0, 100]]).visibility, 'shown');
});

test('blocked samples never hide and force the bar back', () => {
  const fast = nextTopbarScrollState(shownTopbarScrollState(200, 0), {
    top: 400,
    time: 50,
    blocked: true,
  });
  assert.equal(fast.visibility, 'shown');
  const restored = nextTopbarScrollState(hiddenState(), { top: 260, time: 50, blocked: true });
  assert.equal(restored.visibility, 'shown');
});

test('stale or backwards samples reset the baseline, keeping visibility', () => {
  const stale = feed(shownTopbarScrollState(200, 0), [[600, 5000]]);
  assert.equal(stale.visibility, 'shown', 'a 400px jump after a pause is not a flick');
  assert.equal(stale.fastDown, 0);
  const backwards = feed(hiddenState(), [[900, 10]]);
  assert.equal(backwards.visibility, 'hidden');
});

test('upward movement after a pause still restores the bar', () => {
  // Independent review finding: showing is distance-based, so a stale
  // sample must not discard upward distance. Spaced wheel notches up,
  // each over a second apart, accumulate to the 24px show distance.
  const oneNotch = feed(hiddenState(), [[248, 5000]]);
  assert.equal(oneNotch.visibility, 'hidden', '12px up after a pause is banked, not discarded');
  assert.equal(oneNotch.up, 12);
  assert.equal(feed(oneNotch, [[236, 9000]]).visibility, 'shown');
  assert.equal(feed(hiddenState(), [[210, 5000]]).visibility, 'shown', 'one 50px notch up shows');
});

test('the first sample only sets the baseline', () => {
  const state = nextTopbarScrollState(initialTopbarScrollState(), { top: 500, time: 0 });
  assert.equal(state.visibility, 'shown');
  assert.equal(state.lastTop, 500);
});

test('same-timestamp bursts count as fast, zero movement changes nothing', () => {
  const burst = feed(shownTopbarScrollState(200, 100), [[260, 100]]);
  assert.equal(burst.visibility, 'hidden');
  const still = feed(hiddenState(), [[260, 100]]);
  assert.equal(still.visibility, 'hidden');
});

test('wiring: main attaches the binder to the real header and panel host', () => {
  const main = read('../src/workspace/main.ts');
  assert.match(main, /import \{attachTopbarScrollHide\} from '\.\/topbar-scroll';/);
  assert.match(main, /attachTopbarScrollHide\(\{scroller:panelHost,header:topbar,host:main\}\)/);
  assert.match(main, /const topbar=h\('header',\{class:'workspace-header anf-topbar'\}/);
  // The bar keeps every control it had: nothing was removed to hide it.
  for (const kept of ['searchPill', 'kevoPill', 'quickNoteButton', 'viewTitle']) {
    assert.ok(main.includes(kept), `${kept} must stay in the top bar`);
  }
});

test('binder: focus, view switch and Music layout all force the bar back', () => {
  const source = read('../src/workspace/topbar-scroll.ts');
  assert.match(source, /header\.addEventListener\('focusin'/);
  assert.match(source, /document\.addEventListener\('anf-view-changed'/);
  assert.match(source, /music-view/);
  assert.match(source, /data-state="alert"/);
  assert.match(source, /aria-controls/);
  assert.match(source, /host\.addEventListener\('scroll'/);
  assert.match(source, /effectivelyVisible/);
  assert.match(source, /layoutClampBudget/);
  assert.match(source, /topbar-host-scroll/);
  assert.doesNotMatch(source, /classList\.toggle\('topbar-host-scroll', narrow\);[\s\S]{0,400}classList\.remove\('topbar-hidden', 'topbar-host-scroll'\)/,
    'breakpoint reset must preserve the narrow-layout class it just set');
  assert.match(source, /header\.inert = hidden/);
  assert.match(source, /aria-expanded/);
  assert.match(source, /\{ passive: true \}/);
});

test('css: hidden bar leaves the layout, handle keeps a 48px hit area', () => {
  const css = read('../src/workspace/workspace.css');
  assert.match(css, /\.workspace-content\.topbar-hidden \.workspace-header\.anf-topbar\{[^}]*transform:translateY\(-100%\)/);
  assert.match(css, /\.workspace-content\.topbar-hidden \.workspace-header\.anf-topbar\{[^}]*margin-bottom:calc\(-1\*var\(--topbar-h,48px\)\)/);
  assert.match(css, /\.workspace-content\.topbar-hidden \.workspace-header\.anf-topbar\{[^}]*visibility:hidden/);
  assert.match(css, /\.topbar-grab\{[^}]*width:72px;height:48px/);
  assert.match(css, /\.topbar-grab\{[^}]*cursor:grab/);
  assert.match(css, /\.topbar-grab\{[^}]*touch-action:none/);
  assert.match(css, /\.topbar-grab\{[^}]*position:fixed/);
  assert.match(css, /topbar-host-scroll\.topbar-hidden \.workspace-header\.anf-topbar\{margin-bottom:0\}/);
  assert.doesNotMatch(css, /\.workspace-content\{position:relative\}/,
    'host must not become a positioned ancestor for panel descendants');
});
