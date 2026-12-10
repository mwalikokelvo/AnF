import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStreamExpired } from '../src/workspace/streaming-provider.ts';

test('isStreamExpired returns false for no expiry', () => {
  assert.equal(isStreamExpired({ streamUrl: 'https://example.com' }), false);
});

test('isStreamExpired returns true when past expiry', () => {
  const past = Date.now() - 1000;
  assert.equal(isStreamExpired({ streamUrl: 'https://example.com', expiresAt: past }), true);
});

test('isStreamExpired returns false when future expiry', () => {
  const future = Date.now() + 1000;
  assert.equal(isStreamExpired({ streamUrl: 'https://example.com', expiresAt: future }), false);
});
