import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeInCityRequest, spokenTimeInCity } from '../src/workspace/jarvis/voice/kevo-time-in-city.ts';

test('parseTimeInCityRequest extracts city', () => {
  assert.equal(parseTimeInCityRequest('what time is it in london'), 'london');
  assert.equal(parseTimeInCityRequest('time in tokyo'), 'tokyo');
  assert.equal(parseTimeInCityRequest('hello'), null);
});

test('spokenTimeInCity known city', () => {
  const now = new Date(Date.UTC(2026, 0, 1, 12, 0)); // noon UTC
  const reply = spokenTimeInCity('london', now);
  assert.match(reply, /It is 12:00 PM in london/);
});

test('spokenTimeInCity unknown city', () => {
  const reply = spokenTimeInCity('atlantis');
  assert.equal(reply, 'I do not know the time in that city.');
});
