import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how far into the song reports percent', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Test Song', duration: 180, position: 90 }),
  } as any);
  const res = await agent.handle('how far into the song am I');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, '50 percent played.');
});

test('how far into the song when nothing playing', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
  } as any);
  const res = await agent.handle('what percent of this song is done');
  assert.equal(res.speechReply, 'Nothing is playing.');
});

test('how far into the song needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how far into the song am I');
  assert.match(res.speechReply, /Music Hub/);
});

test('how far into the song when just started', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Test Song', duration: 180, position: 0 }),
  } as any);
  const res = await agent.handle('what percent played');
  assert.equal(res.speechReply, 'Just started.');
});
