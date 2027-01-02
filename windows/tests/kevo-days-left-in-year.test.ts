import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isDaysLeftInYearRequest,
  daysLeftInYear,
  spokenDaysLeftInYear,
} from '../src/workspace/jarvis/voice/kevo-days-left-in-year.ts';

test('isDaysLeftInYearRequest matches phrases', () => {
  assert.equal(isDaysLeftInYearRequest('how many days left in the year'), true);
  assert.equal(isDaysLeftInYearRequest('days remaining in this year'), true);
  assert.equal(isDaysLeftInYearRequest('how many days until end of the year'), true);
  assert.equal(isDaysLeftInYearRequest('hello'), false);
});

test('daysLeftInYear on Dec 31 is 0', () => {
  assert.equal(daysLeftInYear(new Date(2026, 11, 31)), 0);
});

test('daysLeftInYear on Jan 1 non-leap is 364', () => {
  assert.equal(daysLeftInYear(new Date(2026, 0, 1)), 364);
});

test('spokenDaysLeftInYear formats', () => {
  assert.equal(spokenDaysLeftInYear(new Date(2026, 11, 31)), 'There are no days left in the year. It is the last day.');
  assert.equal(spokenDaysLeftInYear(new Date(2026, 11, 30)), 'There is 1 day left in the year.');
  assert.match(spokenDaysLeftInYear(new Date(2026, 0, 1)), /There are 364 days left in the year\./);
});
