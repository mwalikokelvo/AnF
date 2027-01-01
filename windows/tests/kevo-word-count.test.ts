import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWordCountRequest, spokenWordCount } from '../src/workspace/jarvis/voice/kevo-word-count.ts';

test('isWordCountRequest extracts phrase', () => {
  assert.equal(isWordCountRequest('how many words in hello world'), 'hello world');
  assert.equal(isWordCountRequest('word count of one two three'), 'one two three');
  assert.equal(isWordCountRequest('hello'), null);
});

test('spokenWordCount counts correctly', () => {
  assert.equal(spokenWordCount('hello'), 'There is 1 word.');
  assert.equal(spokenWordCount('hello world'), 'There are 2 words.');
  assert.equal(spokenWordCount(''), 'There are 0 words.');
});
