import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLeapYearRequest, isLeapYear, spokenLeapYear } from '../src/workspace/jarvis/voice/kevo-leap-year.ts';

test('isLeapYearRequest matches phrases', () => {
  assert.equal(isLeapYearRequest('is this a leap year'), true);
  assert.equal(isLeapYearRequest('is it a leap year'), true);
  assert.equal(isLeapYearRequest('hello'), false);
});

test('isLeapYear calculates correctly', () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2025), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1900), false);
});

test('spokenLeapYear formats correctly', () => {
  assert.equal(spokenLeapYear(2024), 'Yes, 2024 is a leap year.');
  assert.equal(spokenLeapYear(2025), 'No, 2025 is not a leap year.');
});
