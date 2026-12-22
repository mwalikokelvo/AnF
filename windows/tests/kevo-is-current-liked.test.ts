import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('is this song liked reports yes', async () => {
  const agent = new JarvisVoiceAgent({
    isCurrentLiked: () => true,
  } as any);
  const res = await agent.handle('is this song liked');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Yes, this song is liked.');
});

test('is this song liked reports no', async () => {
  const agent = new JarvisVoiceAgent({
    isCurrentLiked: () => false,
  } as any);
  const res = await agent.handle('is this one of my favorites');
  assert.equal(res.speechReply, 'No, this song is not liked.');
});

test('is this song liked needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('is this song liked');
  assert.match(res.speechReply, /Music Hub/);
});
