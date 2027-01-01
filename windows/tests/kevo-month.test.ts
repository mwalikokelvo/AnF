import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMonthRequest, spokenMonth } from '../src/workspace/jarvis/voice/kevo-month.ts';

test('isMonthRequest matches phrases', () => {
  assert.equal(isMonthRequest('what month is it'), true);
  assert.equal(isMonthRequest('current month'), true);
  assert.equal(isMonthRequest('what is the month'), true);
  assert.equal(isMonthRequest('hello'), false);
  assert.equal(isMonthRequest('what time is it'), false);
});

test('spokenMonth returns a month name', () => {
  const reply = spokenMonth();
  assert.match(reply, /^It is (January|February|March|April|May|June|July|August|September|October|November|December)\.$/);
});
