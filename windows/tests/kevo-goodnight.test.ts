import { test } from 'node:test';
import assert from 'node:assert/strict';

test('goodnight phrase is recognized', () => {
  const lower = 'goodnight';
  assert.ok(/\b(good ?night|goodnight)\b/.test(lower));
  assert.ok(/\b(good ?night|goodnight)\b/.test('good night'));
  assert.equal(/\b(good ?night|goodnight)\b/.test('good morning'), false);
});
