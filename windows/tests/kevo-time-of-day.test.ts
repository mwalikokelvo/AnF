import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTimeOfDayRequest, spokenTimeOfDay } from '../src/workspace/jarvis/voice/kevo-time-of-day.ts';

test('isTimeOfDayRequest matches phrases', () => {
  assert.equal(isTimeOfDayRequest('what time of day is it'), true);
  assert.equal(isTimeOfDayRequest('is it morning'), true);
  assert.equal(isTimeOfDayRequest('is it afternoon'), true);
  assert.equal(isTimeOfDayRequest('is it evening'), true);
  assert.equal(isTimeOfDayRequest('is it night'), true);
  assert.equal(isTimeOfDayRequest('hello'), false);
});

test('spokenTimeOfDay returns a period', () => {
  const reply = spokenTimeOfDay();
  assert.match(reply, /^It is (morning|afternoon|evening|night)\.$/);
});
