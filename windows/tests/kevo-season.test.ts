import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSeasonRequest, currentSeason, spokenSeason } from '../src/workspace/jarvis/voice/kevo-season.ts';

test('isSeasonRequest matches phrases', () => {
  assert.ok(isSeasonRequest('what season is it'));
  assert.ok(isSeasonRequest('what is the current season'));
  assert.ok(!isSeasonRequest('what time is it'));
});

test('currentSeason for known months', () => {
  assert.equal(currentSeason(new Date(2026, 0, 15)), 'winter'); // Jan
  assert.equal(currentSeason(new Date(2026, 3, 15)), 'spring'); // Apr
  assert.equal(currentSeason(new Date(2026, 6, 15)), 'summer'); // Jul
  assert.equal(currentSeason(new Date(2026, 9, 15)), 'autumn'); // Oct
});

test('spokenSeason includes the season', () => {
  const s = spokenSeason(new Date(2026, 6, 1));
  assert.match(s, /It is summer\./);
});
