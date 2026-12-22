import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many songs in this genre reports count', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', genre: 'Jazz' }),
    getMusicLibrary: () => [
      { title: 'Song', genre: 'Jazz' },
      { title: 'Another', genre: 'Jazz' },
      { title: 'Third', genre: 'Jazz' },
      { title: 'Other', genre: 'Rock' },
    ],
  } as any);
  const res = await agent.handle('how many songs in this genre');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'You have 3 songs in this genre.');
});

test('how many songs in this genre when none', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', genre: 'Unknown' }),
    getMusicLibrary: () => [{ title: 'Other', genre: 'Rock' }],
  } as any);
  const res = await agent.handle('how many tracks in this genre');
  assert.equal(res.speechReply, 'You have no songs in this genre.');
});

test('how many songs in this genre when nothing playing', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
    getMusicLibrary: () => [],
  } as any);
  const res = await agent.handle('how many songs in this genre');
  assert.equal(res.speechReply, 'Nothing is playing, or the genre is unknown.');
});

test('how many songs in this genre needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many songs in this genre');
  assert.match(res.speechReply, /Music Hub/);
});
