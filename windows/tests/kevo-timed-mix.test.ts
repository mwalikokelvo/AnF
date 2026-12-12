import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTimedMoodRequest, timedQueueLimit } from '../src/workspace/jarvis/voice/kevo-dj';

test('parseTimedMoodRequest extracts minutes and mood', () => {
  const r = parseTimedMoodRequest('play 30 minutes of chill music');
  assert.deepEqual(r, { mood: 'chill', minutes: 30 });
  assert.equal(parseTimedMoodRequest('play something upbeat'), null);
});

test('timedQueueLimit scales with minutes', () => {
  assert.ok(timedQueueLimit(30) > 8);
  assert.ok(timedQueueLimit(5) >= 8);
  assert.ok(timedQueueLimit(200) <= 40);
});
