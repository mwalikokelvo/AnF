import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// Regression: staging commits 501673ad / abe2ab8b called these helpers from the
// production dispatcher without importing them, so every voice input threw
// "ReferenceError: isPasswordRequest is not defined".
describe('Kevo dispatcher: password and public IP', () => {
  it('generates a password through Kevo without the AI', async () => {
    const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput('generate a password of 16 characters');
    assert.equal(res.actionName, 'generate_password');
    assert.equal(res.status, 'success');
    assert.equal((res.data as { password: string }).password.length, 16);
  });

  it('refuses the IP lookup when online lookups are off, without fetching', async () => {
    const real = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => { calls++; throw new Error('no network'); }) as typeof fetch;
    try {
      const res = await new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false }).processVoiceInput('what is my ip');
      assert.equal(res.actionName, 'get_public_ip');
      assert.equal(res.status, 'failure');
      assert.equal(calls, 0);
    } finally {
      globalThis.fetch = real;
    }
  });

  it('looks up the public IP when online lookups are on', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => ({ ok: true, status: 200, json: async () => ({ ip: '203.0.113.42' }) })) as unknown as typeof fetch;
    try {
      const res = await new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => true }).processVoiceInput('what is my ip');
      assert.equal(res.actionName, 'get_public_ip');
      assert.equal(res.status, 'success');
      assert.match(res.speechReply, /203\.0\.113\.42/);
    } finally {
      globalThis.fetch = real;
    }
  });

  it('still answers ordinary input without throwing', async () => {
    const res = await new JarvisVoiceAgent({ switchView: () => {} }).processVoiceInput('roll two dice');
    assert.equal(res.actionName, 'roll_dice');
  });
});
