import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldCrossfadeNext } from '../src/workspace/audio-queue.js';

// The crossfade decision behind the Music Hub's end-of-track overlap (Orion first sweep #7, Navidrome gapless + crossfade): the next track starts on the standby element while the current track fades out, so the listener hears a blend instead of fade-out, silence, fade-in. The hub only starts it when the prefetch is fresh — the standby element can only play a warmed direct-audio URL, and a stale one must never be trusted. Everything else about the handoff (starting the standby element, the position transfer, the one-time fade-in skip) lives in the hub and is not unit-testable without a player.
describe('crossfade start decision (shouldCrossfadeNext)', () => {
  test('starts the overlap when the track ends inside the fade and the next track is warmed and fresh', () => {
    assert.equal(shouldCrossfadeNext(4, 4, true), true);
    assert.equal(shouldCrossfadeNext(2, 6, true), true);
    assert.equal(shouldCrossfadeNext(0.5, 12, true), true);
  });

  test('does not start without a fresh prefetch — the old fade-out-then-start behaviour stays', () => {
    assert.equal(shouldCrossfadeNext(2, 6, false), false);
  });

  test('does not start when the user asked for no fade', () => {
    assert.equal(shouldCrossfadeNext(2, 0, true), false);
    assert.equal(shouldCrossfadeNext(2, -1, true), false);
    assert.equal(shouldCrossfadeNext(2, Number.NaN, true), false);
  });

  test('does not start when the track does not end inside the fade', () => {
    assert.equal(shouldCrossfadeNext(7, 6, true), false);
    assert.equal(shouldCrossfadeNext(30, 6, true), false);
  });

  test('never starts at or past the end, or without a known remaining time', () => {
    assert.equal(shouldCrossfadeNext(0, 6, true), false);
    assert.equal(shouldCrossfadeNext(-1, 6, true), false);
    assert.equal(shouldCrossfadeNext(Number.NaN, 6, true), false);
    assert.equal(shouldCrossfadeNext(Number.POSITIVE_INFINITY, 6, true), false);
  });
});


// The hub wiring itself (two real <audio> elements, timers, the handoff) is not
// unit-testable without a player, so these guard the wiring invariants the
// independent review flagged, as source checks: each one is a stall or a wrong
// track playing if it regresses, and none of them is visible to the pure
// decision helper above.
const hub = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');

/** The body of one hub function, by brace matching from its declaration. */
function hubFunction(name: string): string {
  const start = hub.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `music-hub.ts should define ${name}()`);
  const open = hub.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < hub.length; i++) {
    if (hub[i] === '{') depth++;
    else if (hub[i] === '}' && --depth === 0) return hub.slice(open, i + 1);
  }
  assert.fail(`${name}() body should close`);
}

describe('crossfade hub wiring (review blockers)', () => {
  test('a vanished prefetch falls back to the normal advance instead of stalling', () => {
    const body = hubFunction('completeCrossfade');
    assert.match(body, /if\(!prefetched\)\{abortCrossfade\(\);void step\(1,true\);return;\}/);
    assert.doesNotMatch(body, /if\(!crossfadeArmed\|\|!prefetched\)return;/);
  });

  test('dropping the prefetch aborts an armed crossfade, and prefetch ticks skip the overlap', () => {
    assert.match(hubFunction('clearPrefetch'), /abortCrossfade\(\);/);
    assert.match(hubFunction('maybePrefetchNext'), /if\(crossfadeArmed\|\|/);
    assert.match(hubFunction('prefetchNext'), /if\(crossfadeArmed\|\|/);
  });

  test('the standby element is rewound on abort and before it starts playing', () => {
    assert.match(hubFunction('abortCrossfade'), /prefetchAudio\.currentTime=0/);
    const start = hubFunction('startCrossfade');
    assert.ok(start.indexOf('prefetchAudio.currentTime=0') < start.indexOf('prefetchAudio.play()'),
      'startCrossfade seeks to 0 before play, so a paused overlap never restarts mid-intro');
  });

  test('a direct track change aborts the crossfade before resolving the new track', () => {
    const body = hubFunction('select');
    assert.ok(body.indexOf('abortCrossfade();') !== -1
      && body.indexOf('abortCrossfade();') < body.indexOf('await ensurePlayable'),
      'select() silences the standby element up front, not after ensurePlayable()');
  });

  test('the one-time fade-in skip does not survive a select() that never resumes', () => {
    const body = hubFunction('select');
    // Every early return, plus the play=false / superseded tail, clears it:
    // stale token, clip-only, non-audio blob, non-audio stream, and the tail.
    assert.ok((body.match(/skipNextFadeIn=false/g) || []).length >= 5,
      'select() clears skipNextFadeIn on every path that does not reach resume()');
    assert.match(hubFunction('abortCrossfade'), /skipNextFadeIn=false/);
  });
});
