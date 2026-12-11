import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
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
