import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePalindromeRequest, isPalindrome, spokenPalindrome } from '../src/workspace/jarvis/voice/kevo-palindrome.ts';

test('parsePalindromeRequest extracts word', () => {
  assert.equal(parsePalindromeRequest('is apple a palindrome'), 'apple');
  assert.equal(parsePalindromeRequest('check if racecar is a palindrome'), 'racecar');
  assert.equal(parsePalindromeRequest('hello'), null);
});

test('isPalindrome detects correctly', () => {
  assert.equal(isPalindrome('racecar'), true);
  assert.equal(isPalindrome('apple'), false);
  assert.equal(isPalindrome('A man a plan'), true); // after clean
});

test('spokenPalindrome formats correctly', () => {
  assert.equal(spokenPalindrome('racecar'), 'Yes, racecar is a palindrome.');
  assert.equal(spokenPalindrome('cat'), 'No, cat is not a palindrome.');
});
