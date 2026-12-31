import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isQuarterRequest, quarter, spokenQuarter } from '../src/workspace/jarvis/voice/kevo-quarter.ts';

test('isQuarterRequest matches phrases', () => {
  assert.equal(isQuarterRequest('what quarter is it'), true);
  assert.equal(isQuarterRequest('current quarter'), true);
  assert.equal(isQuarterRequest('hello'), false);
});

test('quarter calculates correctly', () => {
  assert.equal(quarter(new Date(2026, 0, 15)), 1); // Jan
  assert.equal(quarter(new Date(2026, 3, 1)), 2); // Apr
  assert.equal(quarter(new Date(2026, 6, 1)), 3); // Jul
  assert.equal(quarter(new Date(2026, 9, 1)), 4); // Oct
});

test('spokenQuarter formats correctly', () => {
  assert.equal(spokenQuarter(new Date(2026, 0, 1)), 'It is the 1st quarter.');
  assert.equal(spokenQuarter(new Date(2026, 3, 1)), 'It is the 2nd quarter.');
});
