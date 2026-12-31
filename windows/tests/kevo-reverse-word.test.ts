import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReverseWordRequest, reverseWord, spokenReverseWord } from '../src/workspace/jarvis/voice/kevo-reverse-word.ts';

test('parseReverseWordRequest extracts word', () => {
  assert.equal(parseReverseWordRequest('reverse the word apple'), 'apple');
  assert.equal(parseReverseWordRequest('say banana backwards'), 'banana');
  assert.equal(parseReverseWordRequest('hello world'), null);
});

test('reverseWord reverses letters', () => {
  assert.equal(reverseWord('apple'), 'elppa');
  assert.equal(reverseWord('a'), 'a');
});

test('spokenReverseWord formats correctly', () => {
  assert.equal(spokenReverseWord('cat'), 'The reverse of cat is tac.');
});
