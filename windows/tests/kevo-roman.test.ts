import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRomanRequest, romanToInt, spokenRoman } from '../src/workspace/jarvis/voice/kevo-roman.ts';

test('isRomanRequest extracts numeral', () => {
  assert.equal(isRomanRequest('what is XIV in numbers'), 'XIV');
  assert.equal(isRomanRequest('convert XII to arabic'), 'XII');
  assert.equal(isRomanRequest('hello'), null);
});

test('romanToInt converts correctly', () => {
  assert.equal(romanToInt('XIV'), 14);
  assert.equal(romanToInt('IX'), 9);
  assert.equal(romanToInt('MMMCMXCIX'), 3999);
  assert.equal(romanToInt('ABC'), null);
});

test('spokenRoman formats', () => {
  assert.equal(spokenRoman('XIV'), 'XIV is 14.');
  assert.equal(spokenRoman('BAD'), 'I do not recognise BAD as a Roman numeral.');
});
