import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDstRequest, isDaylightSaving, spokenDst } from '../src/workspace/jarvis/voice/kevo-dst.ts';

test('isDstRequest matches phrases', () => {
  assert.equal(isDstRequest('is it daylight saving time'), true);
  assert.equal(isDstRequest('are we on daylight saving'), true);
  assert.equal(isDstRequest('is it dst'), true);
  assert.equal(isDstRequest('hello'), false);
});

test('isDaylightSaving returns boolean', () => {
  assert.equal(typeof isDaylightSaving(new Date()), 'boolean');
});

test('spokenDst formats', () => {
  const s = spokenDst(new Date());
  assert.ok(s === 'Yes, it is daylight saving time.' || s === 'No, it is not daylight saving time.');
});
