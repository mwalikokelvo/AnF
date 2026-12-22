import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('is this the last song when no upcoming', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Current' }),
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.handle('is this the last song');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Yes, this is the last song.');
});

test('is this the last song when more upcoming', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Current' }),
    getUpcoming: () => ({ tracks: [{ title: 'Next' }], total: 1 }),
  } as any);
  const res = await agent.handle('is the queue empty after this');
  assert.equal(res.speechReply, 'No, there are more songs after this.');
});

test('is this the last song when nothing playing', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.handle('is this the last song');
  assert.equal(res.speechReply, 'Nothing is playing.');
});

test('is this the last song needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('is this the last song');
  assert.match(res.speechReply, /Music Hub/);
});
