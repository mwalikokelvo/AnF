import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('what month is it reports the current month', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('what month is it');
  assert.equal(res.handled, true);
  const expected = new Date().toLocaleString('en-US', { month: 'long' });
  assert.equal(res.speechReply, `It is ${expected}.`);
});

test('what is the month reports the current month', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle("what's the month");
  assert.equal(res.handled, true);
  const expected = new Date().toLocaleString('en-US', { month: 'long' });
  assert.equal(res.speechReply, `It is ${expected}.`);
});
