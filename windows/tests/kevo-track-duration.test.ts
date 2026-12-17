import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how long is this song reports total duration', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Test Song', duration: 185 }),
  } as any);
  const res = await agent.handle('how long is this song');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'This song is 3 minutes 5 seconds long.');
});

test('how long is this song with short duration', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Short', duration: 45 }),
  } as any);
  const res = await agent.handle('what is the length of this track');
  assert.equal(res.speechReply, 'This song is 45 seconds long.');
});

test('how long is this song when nothing playing', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
  } as any);
  const res = await agent.handle('how long is this song');
  assert.equal(res.speechReply, 'Nothing is playing, or the duration is unknown.');
});

test('how long is this song needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how long is this song');
  assert.match(res.speechReply, /Music Hub/);
});
