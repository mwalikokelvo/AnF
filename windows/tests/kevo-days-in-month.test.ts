import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many days are in this month reports the correct number', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many days are in this month');
  assert.equal(res.handled, true);
  const now = new Date();
  const expected = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  assert.equal(res.speechReply, `There are ${expected} days in this month.`);
});

test('how many days in this month reports the correct number', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many days in this month');
  assert.equal(res.handled, true);
  const now = new Date();
  const expected = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  assert.equal(res.speechReply, `There are ${expected} days in this month.`);
});
