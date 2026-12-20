import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many playlists do I have reports the count', async () => {
  const agent = new JarvisVoiceAgent({
    listPlaylists: () => [{ name: 'Chill' }, { name: 'Workout' }],
  } as any);
  const res = await agent.handle('how many playlists do I have');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'You have 2 playlists.');
});

test('how many playlists reports zero', async () => {
  const agent = new JarvisVoiceAgent({
    listPlaylists: () => [],
  } as any);
  const res = await agent.handle('how many playlists');
  assert.equal(res.speechReply, 'You have no playlists.');
});

test('how many playlists needs the Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many playlists do I have');
  assert.equal(res.handled, true);
  assert.match(res.speechReply, /Music Hub/);
});
