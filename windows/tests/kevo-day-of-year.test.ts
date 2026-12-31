import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDayOfYearRequest, dayOfYear, spokenDayOfYear } from '../src/workspace/jarvis/voice/kevo-day-of-year.ts';

test('isDayOfYearRequest matches phrases', () => {
  assert.equal(isDayOfYearRequest('what day of the year is it'), true);
  assert.equal(isDayOfYearRequest('day number of the year'), true);
  assert.equal(isDayOfYearRequest('hello'), false);
});

test('dayOfYear calculates correctly', () => {
  const d = new Date(2026, 0, 1); // Jan 1
  assert.equal(dayOfYear(d), 1);
  const d2 = new Date(2026, 11, 31); // Dec 31 non-leap
  assert.equal(dayOfYear(d2), 365);
});

test('spokenDayOfYear formats correctly', () => {
  const d = new Date(2026, 0, 1);
  assert.equal(spokenDayOfYear(d), 'It is day 1 of the year.');
});
