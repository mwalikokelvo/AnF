import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isUtcTimeRequest, spokenUtcTime } from '../src/workspace/jarvis/voice/kevo-utc-time.ts';

test('isUtcTimeRequest recognises', () => {
  assert.equal(isUtcTimeRequest('what time is it in utc'), true);
  assert.equal(isUtcTimeRequest('utc time'), true);
  assert.equal(isUtcTimeRequest('hello'), false);
});

test('spokenUtcTime formats', () => {
  const d = new Date('2026-01-01T15:30:00Z');
  assert.equal(spokenUtcTime(d), 'It is 15:30 UTC.');
});
