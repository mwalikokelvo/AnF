import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many liked songs reports count', async () => {
  const agent = new JarvisVoiceAgent({
    getLikedCount: () => 7,
  } as any);
  const res = await agent.handle('how many liked songs do I have');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'You have 7 liked songs.');
});

test('how many liked songs reports zero', async () => {
  const agent = new JarvisVoiceAgent({
    getLikedCount: () => 0,
  } as any);
  const res = await agent.handle('how many favorites do I have');
  assert.equal(res.speechReply, 'You have no liked songs.');
});

test('how many liked songs needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many liked songs do I have');
  assert.match(res.speechReply, /Music Hub/);
});
