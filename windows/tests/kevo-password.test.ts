import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isPasswordRequest, parsePasswordLength, generatePassword, secureIndex } from '../src/workspace/jarvis/voice/kevo-password';

describe('Kevo password generator', () => {
  it('detects password requests', () => {
    assert.equal(isPasswordRequest('generate a password'), true);
    assert.equal(isPasswordRequest('make a password of 16 characters'), true);
    assert.equal(isPasswordRequest('create a 12 character password'), true);
    assert.equal(isPasswordRequest('what is the time'), false);
  });

  it('parses length', () => {
    assert.equal(parsePasswordLength('generate a password of 20 characters'), 20);
    assert.equal(parsePasswordLength('generate a password'), 12);
    assert.equal(parsePasswordLength('make a 8 character password'), 8);
  });

  it('generates a password of the right length', () => {
    const res = generatePassword(10, () => 0.5);
    assert.equal(res.password.length, 10);
    assert.equal(res.length, 10);
    assert.ok(res.speech.includes('10-character'));
  });

  it('uses the platform CSPRNG by default, not Math.random', () => {
    const real = Math.random;
    let mathCalls = 0;
    Math.random = () => { mathCalls++; return 0; };
    try {
      const res = generatePassword(32);
      assert.equal(res.password.length, 32);
      assert.equal(mathCalls, 0);
      assert.notEqual(res.password, 'A'.repeat(32));
    } finally {
      Math.random = real;
    }
    for (let i = 0; i < 1000; i++) { const r = secureIndex(65); assert.ok(Number.isInteger(r) && r >= 0 && r < 65); }
  });
});
