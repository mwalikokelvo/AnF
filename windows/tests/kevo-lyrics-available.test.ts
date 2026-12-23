import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('are there lyrics reports yes', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', artist: 'Artist' }),
    getLyricsForTrack: async () => 'Some lyrics',
  } as any);
  const res = await agent.handle('are there lyrics for this song');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Yes, lyrics are available for this song.');
});

test('are there lyrics reports no', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', artist: 'Artist' }),
    getLyricsForTrack: async () => null,
  } as any);
  const res = await agent.handle('do you have the lyrics');
  assert.equal(res.speechReply, 'No, lyrics are not available for this song.');
});

test('are there lyrics needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('are there lyrics for this song');
  assert.match(res.speechReply, /Music Hub/);
});
