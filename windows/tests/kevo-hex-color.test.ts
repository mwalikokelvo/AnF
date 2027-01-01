import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isHexColorRequest, spokenHexColor } from '../src/workspace/jarvis/voice/kevo-hex-color.ts';

test('isHexColorRequest recognises', () => {
  assert.equal(isHexColorRequest('give me a random color'), true);
  assert.equal(isHexColorRequest('random hex color'), true);
  assert.equal(isHexColorRequest('hello'), false);
});

test('spokenHexColor formats', () => {
  const reply = spokenHexColor();
  assert.match(reply, /^A random color is #[0-9A-F]{6}\.$/);
});
