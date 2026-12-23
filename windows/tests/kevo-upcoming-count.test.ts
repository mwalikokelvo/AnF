import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many songs left reports count', async () => {
  const agent = new JarvisVoiceAgent({
    getUpcoming: () => ({ tracks: [{ title: 'Next' }], total: 3 }),
  } as any);
  const res = await agent.handle('how many songs are left');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'There are 3 songs left in the queue.');
});

test('how many songs left reports zero', async () => {
  const agent = new JarvisVoiceAgent({
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.handle('how many tracks left');
  assert.equal(res.speechReply, 'There are no songs left in the queue.');
});

test('how many songs left needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many songs are left');
  assert.match(res.speechReply, /Music Hub/);
});
