import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('queue track count reports current plus upcoming', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Now' }),
    getUpcoming: () => ({ tracks: [{ title: 'Next' }], total: 2 }),
  } as any);
  const res = await agent.handle('how many tracks in the current queue');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'There are 3 tracks in the queue.');
});

test('queue track count reports one', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Now' }),
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.handle('how many songs in the current queue');
  assert.equal(res.speechReply, 'There is 1 track in the queue.');
});

test('queue track count reports zero', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.handle('total tracks in the queue');
  assert.equal(res.speechReply, 'There are no tracks in the queue.');
});

test('queue track count needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many tracks in the current queue');
  assert.match(res.speechReply, /Music Hub/);
});
