import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldPrefetchNext,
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
