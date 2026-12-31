import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRandomNumberRequest, spokenRandomNumber, randomNumberInRange } from '../src/workspace/jarvis/voice/kevo-random-number.ts';

test('parseRandomNumberRequest extracts range', () => {
  const r = parseRandomNumberRequest('give me a random number between 1 and 10');
  assert.deepEqual(r, { min: 1, max: 10 });
});

test('parseRandomNumberRequest rejects invalid', () => {
  assert.equal(parseRandomNumberRequest('random number between 10 and 1'), null);
  assert.equal(parseRandomNumberRequest('hello'), null);
});

test('randomNumberInRange stays in bounds', () => {
  for (let i = 0; i < 20; i++) {
    const n = randomNumberInRange(5, 15);
    assert.ok(n >= 5 && n <= 15);
  }
});

test('spokenRandomNumber contains the number', () => {
  const s = spokenRandomNumber(1, 5);
  assert.match(s, /Here is a random number between 1 and 5: \d+\./);
});
