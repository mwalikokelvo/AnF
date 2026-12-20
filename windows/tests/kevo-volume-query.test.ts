import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('what is the volume reports the current level', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicVolume: () => 40,
  } as any);
  const res = await agent.handle('what is the volume');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Volume is 40 percent.');
});

test('what volume is it at reports muted when zero', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicVolume: () => 0,
  } as any);
  const res = await agent.handle('what volume is it at');
  assert.equal(res.speechReply, 'Music is muted.');
});
