import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many songs do I have reports the library count', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicLibrary: () => [{ title: 'A' }, { title: 'B' }, { title: 'C' }],
  } as any);
  const res = await agent.handle('how many songs do I have');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'You have 3 songs in your library.');
});

test('how many tracks in my library reports zero', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicLibrary: () => [],
  } as any);
  const res = await agent.handle('how many tracks in my library');
  assert.equal(res.speechReply, 'You have no songs in your library.');
});

test('how many songs needs the Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many songs do I have');
  assert.equal(res.handled, true);
  assert.match(res.speechReply, /Music Hub/);
});
