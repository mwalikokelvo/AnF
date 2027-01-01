import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDaysInMonthRequest, spokenDaysInMonth } from '../src/workspace/jarvis/voice/kevo-days-in-month.ts';

test('isDaysInMonthRequest matches phrases', () => {
  assert.equal(isDaysInMonthRequest('how many days in this month'), true);
  assert.equal(isDaysInMonthRequest('days in the current month'), true);
  assert.equal(isDaysInMonthRequest('how many days does this month have'), true);
  assert.equal(isDaysInMonthRequest('hello'), false);
});

test('spokenDaysInMonth returns a number of days', () => {
  const reply = spokenDaysInMonth();
  assert.match(reply, /^This month has (28|29|30|31) days\.$/);
});
