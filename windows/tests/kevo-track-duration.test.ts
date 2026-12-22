import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how long is this song reports duration', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', duration: 185 }),
  } as any);
  const res = await agent.handle('how long is this song');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'This song is 3 minutes and 5 seconds.');
});

test('how long is this song when unknown', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song' }),
  } as any);
  const res = await agent.handle('how long is this track');
  assert.equal(res.speechReply, 'Nothing is playing, or the duration is unknown.');
});

test('how long is this song needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how long is this song');
  assert.match(res.speechReply, /Music Hub/);
});
