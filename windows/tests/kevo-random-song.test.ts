import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('play a random song picks from library and names it', async () => {
  const library = [
    { title: 'Song One', artist: 'Artist A' },
    { title: 'Song Two', artist: 'Artist B' },
  ];
  let played: any[] = [];
  const agent = new JarvisVoiceAgent({
    getMusicLibrary: () => library,
    playTracks: async (tracks: any[]) => { played = tracks; return { ok: true, count: tracks.length }; },
  } as any);
  const res = await agent.handle('play a random song');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'music_random');
  assert.ok(res.speechReply.includes('Playing a random song'));
  assert.equal(played.length, 1);
  assert.ok(library.some(t => t.title === played[0].title));
});

test('play a random song on empty library replies nothing to play', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicLibrary: () => [],
    playTracks: async () => ({ ok: true, count: 0 }),
  } as any);
  const res = await agent.handle('play something random');
  assert.equal(res.speechReply, 'There is nothing to play in the library, sir.');
});
