import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('what timezone am I in reports the local timezone', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('what timezone am I in');
  assert.equal(res.handled, true);
  const expected = Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown";
  assert.equal(res.speechReply, `You are in the ${expected} timezone.`);
});

test("what's my timezone reports the local timezone", async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle("what's my timezone");
  assert.equal(res.handled, true);
  const expected = Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown";
  assert.equal(res.speechReply, `You are in the ${expected} timezone.`);
});
