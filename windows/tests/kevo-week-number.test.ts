import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWeekNumberRequest, weekNumber, spokenWeekNumber } from '../src/workspace/jarvis/voice/kevo-week-number.ts';

test('isWeekNumberRequest matches phrases', () => {
  assert.equal(isWeekNumberRequest('what week of the year is it'), true);
  assert.equal(isWeekNumberRequest('week number'), true);
  assert.equal(isWeekNumberRequest('hello'), false);
});

test('weekNumber calculates correctly', () => {
  const d = new Date(2026, 0, 1); // Jan 1 2026 is Thursday
  // ISO week for Jan 1 2026 is week 1
  assert.equal(weekNumber(d), 1);
});

test('spokenWeekNumber formats correctly', () => {
  const d = new Date(2026, 0, 1);
  assert.equal(spokenWeekNumber(d), 'It is week 1 of the year.');
});
