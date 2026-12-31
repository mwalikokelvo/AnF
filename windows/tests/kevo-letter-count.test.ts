import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLetterCountRequest, letterCount, spokenLetterCount } from '../src/workspace/jarvis/voice/kevo-letter-count.ts';

test('parseLetterCountRequest extracts word', () => {
  assert.equal(parseLetterCountRequest('how many letters in apple'), 'apple');
  assert.equal(parseLetterCountRequest('letter count of banana'), 'banana');
  assert.equal(parseLetterCountRequest('hello world'), null);
});

test('letterCount ignores non-letters', () => {
  assert.equal(letterCount('apple'), 5);
  assert.equal(letterCount('a-pple'), 5);
});

test('spokenLetterCount formats correctly', () => {
  assert.equal(spokenLetterCount('cat'), 'The word cat has 3 letters.');
});
