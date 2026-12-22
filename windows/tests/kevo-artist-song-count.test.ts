import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many songs by this artist reports count', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', artist: 'Test Artist' }),
    getMusicLibrary: () => [
      { title: 'Song', artist: 'Test Artist' },
      { title: 'Another', artist: 'Test Artist' },
      { title: 'Third', artist: 'Test Artist' },
      { title: 'Fourth', artist: 'Test Artist' },
      { title: 'Other', artist: 'Different' },
    ],
  } as any);
  const res = await agent.handle('how many songs by this artist');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'You have 4 songs by this artist.');
});

test('how many songs by this artist when none', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => ({ title: 'Song', artist: 'Unknown' }),
    getMusicLibrary: () => [{ title: 'Other', artist: 'Different' }],
  } as any);
  const res = await agent.handle('how many tracks by this singer');
  assert.equal(res.speechReply, 'You have no songs by this artist.');
});

test('how many songs by this artist when nothing playing', async () => {
  const agent = new JarvisVoiceAgent({
    getCurrentTrack: () => null,
    getMusicLibrary: () => [],
  } as any);
  const res = await agent.handle('how many songs by this artist');
  assert.equal(res.speechReply, 'Nothing is playing, or the artist is unknown.');
});

test('how many songs by this artist needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many songs by this artist');
  assert.match(res.speechReply, /Music Hub/);
});
