import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTimezoneNameRequest, spokenTimezoneName } from '../src/workspace/jarvis/voice/kevo-timezone-name.ts';

test('isTimezoneNameRequest matches phrases', () => {
  assert.equal(isTimezoneNameRequest('what timezone am i in'), true);
  assert.equal(isTimezoneNameRequest('current timezone'), true);
  assert.equal(isTimezoneNameRequest('hello'), false);
});

test('spokenTimezoneName returns a string', () => {
  const reply = spokenTimezoneName();
  assert.match(reply, /timezone/);
});
