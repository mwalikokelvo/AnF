import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('is music playing when track exists', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Playing Song' }),
  } as any);
  const res = await agent.handle('is music playing');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Music is playing.');
});

test('is music playing when nothing', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
  } as any);
  const res = await agent.handle('is it playing');
  assert.equal(res.speechReply, 'Nothing is playing.');
});

test('is music playing needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('is the music playing');
  assert.match(res.speechReply, /Music Hub/);
});
