import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isWeeksLeftInYearRequest,
  weeksLeftInYear,
  spokenWeeksLeftInYear,
} from '../src/workspace/jarvis/voice/kevo-weeks-left-in-year.ts';

test('isWeeksLeftInYearRequest matches phrases', () => {
  assert.equal(isWeeksLeftInYearRequest('how many weeks left in the year'), true);
  assert.equal(isWeeksLeftInYearRequest('weeks remaining in this year'), true);
  assert.equal(isWeeksLeftInYearRequest('hello'), false);
});

test('weeksLeftInYear is non-negative', () => {
  assert.ok(weeksLeftInYear(new Date(2026, 0, 15)) >= 0);
  assert.ok(weeksLeftInYear(new Date(2026, 11, 28)) >= 0);
});

test('spokenWeeksLeftInYear formats', () => {
  const s = spokenWeeksLeftInYear(new Date(2026, 0, 5));
  assert.match(s, /There (is 1 week|are \d+ weeks) left in the year\./);
});
