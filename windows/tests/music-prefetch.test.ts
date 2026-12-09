import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldPrefetchNext,
  PrefetchGuard,
  PREFETCH_WINDOW_SECONDS,
  PREFETCHED_URL_MAX_AGE_MS,
} from '../src/workspace/audio-queue.js';

describe('next-track prefetch timing (Phase 2)', () => {
  test('prefetches once the current track is inside the window', () => {
    assert.equal(shouldPrefetchNext(30, 240), true);
    assert.equal(shouldPrefetchNext(5, 240), true);
    assert.equal(shouldPrefetchNext(0.5, 240), true);
  });

  test('does not prefetch a long track early', () => {
    assert.equal(shouldPrefetchNext(31, 240), false);
    assert.equal(shouldPrefetchNext(120, 240), false);
  });

  test('prefetches a short track from the start, so a quick resolution still lands in time', () => {
    assert.equal(shouldPrefetchNext(45, 45), true);
    assert.equal(shouldPrefetchNext(60, 60), true);
    assert.equal(shouldPrefetchNext(61, 90), false);
  });

  test('never prefetches at or past the end, or without a known remaining time', () => {
    assert.equal(shouldPrefetchNext(0, 240), false);
    assert.equal(shouldPrefetchNext(-5, 240), false);
    assert.equal(shouldPrefetchNext(Number.NaN, 240), false);
    assert.equal(shouldPrefetchNext(Number.POSITIVE_INFINITY, 240), false);
  });

  test('the window and the freshness bound are the documented values', () => {
    assert.equal(PREFETCH_WINDOW_SECONDS, 30);
    assert.equal(PREFETCHED_URL_MAX_AGE_MS, 120_000);
  });
});

// The in-flight guard behind prefetchNext() (PR #345): the ~250 ms timeupdate
// ticks call maybePrefetchNext() while a lookup is still resolving, and a
// track change mid-lookup must drop the stale result. The guard was extracted
// into PrefetchGuard so this is testable without the player; prefetchNext()
// claims before the await, releases in its finally, and select() bumps the
// epoch on every track change.
describe('prefetch in-flight guard (PrefetchGuard)', () => {
  test('a second prefetch attempt for the same id while one is in flight is skipped', () => {
    const guard = new PrefetchGuard();
    assert.equal(guard.claim('next-a'), true);
    assert.equal(guard.claim('next-a'), false);
    assert.equal(guard.claim('next-a'), false);
  });

  test('a different id is not blocked by an in-flight prefetch, as before', () => {
    const guard = new PrefetchGuard();
    assert.equal(guard.claim('next-a'), true);
    assert.equal(guard.claim('next-b'), true);
  });

  test('the guard clears after the in-flight prefetch completes, so a later prefetch proceeds', () => {
    const guard = new PrefetchGuard();
    assert.equal(guard.claim('next-a'), true);
    assert.equal(guard.claim('next-a'), false);
    guard.release('next-a');
    assert.equal(guard.claim('next-a'), true);
    // Releasing with nothing in flight is a no-op, not an error.
    guard.release('next-a');
    guard.release('next-a');
    assert.equal(guard.claim('next-a'), true);
  });

  test('a stale release does not clear a newer claim', () => {
    const guard = new PrefetchGuard();
    assert.equal(guard.claim('next-a'), true);
    // A second prefetch for a different id replaces the in-flight one while
    // the first is still resolving.
    assert.equal(guard.claim('next-b'), true);
    // The first prefetch settles and its finally releases — but the claim
    // now belongs to next-b, so the stale release must not clear it.
    guard.release('next-a');
    assert.equal(guard.claim('next-b'), false);
    // Releasing the current id does clear it.
    guard.release('next-b');
    assert.equal(guard.claim('next-b'), true);
  });

  test('releasing an id that was never claimed is a no-op', () => {
    const guard = new PrefetchGuard();
    assert.equal(guard.claim('next-a'), true);
    guard.release('never-claimed');
    assert.equal(guard.claim('next-a'), false);
    guard.release('next-a');
    assert.equal(guard.claim('next-a'), true);
  });

  test('a token captured before a track change is stale; one captured after is not', () => {
    const guard = new PrefetchGuard();
    const before = guard.capture();
    assert.equal(guard.isStale(before), false);
    guard.bumpEpoch();
    assert.equal(guard.isStale(before), true);
    const after = guard.capture();
    assert.equal(guard.isStale(after), false);
    // Further track changes stale every earlier token, not just the first.
    guard.bumpEpoch();
    assert.equal(guard.isStale(before), true);
    assert.equal(guard.isStale(after), true);
  });

  test('the prefetchNext/select flow end to end: in-flight, then a track change invalidates the result, then the guard clears', () => {
    const guard = new PrefetchGuard();
    // prefetchNext() claims the next id and captures the epoch before awaiting.
    assert.equal(guard.claim('next-a'), true);
    const token = guard.capture();
    // The timeupdate tick fires again while the lookup is in flight.
    assert.equal(guard.claim('next-a'), false);
    // select() bumps the epoch on the track change.
    guard.bumpEpoch();
    assert.equal(guard.isStale(token), true);
    // prefetchNext()'s finally releases its own id, so the next track can prefetch.
    guard.release('next-a');
    assert.equal(guard.claim('next-a'), true);
    assert.equal(guard.isStale(guard.capture()), false);
  });
});
