import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('like this song marks the current track liked', async () => {
  let liked = false;
  const agent = new JarvisVoiceAgent({
    likeCurrent: () => { liked = true; return true; },
    isCurrentLiked: () => liked,
  } as any);
  const res = await agent.handle('like this song');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Liked.');
  assert.equal(liked, true);
});

test('like this song when already liked', async () => {
  const agent = new JarvisVoiceAgent({
    likeCurrent: () => true,
    isCurrentLiked: () => true,
  } as any);
  const res = await agent.handle('like the current song');
  assert.equal(res.speechReply, 'Already liked.');
});

test('like this song when nothing playing', async () => {
  const agent = new JarvisVoiceAgent({
    likeCurrent: () => false,
    isCurrentLiked: () => false,
  } as any);
  const res = await agent.handle('like this song');
  assert.equal(res.speechReply, 'Nothing is playing.');
});

test('like this song needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('like this song');
  assert.match(res.speechReply, /Music Hub/);
});
