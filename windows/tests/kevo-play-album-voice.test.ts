import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('play the album starts matching tracks', async () => {
  let played: any[] = [];
  const agent = new JarvisVoiceAgent({
    getMusicLibrary: () => [
      { title: 'Lantern One', album: 'The Lantern' },
      { title: 'Lantern Two', album: 'The Lantern' },
      { title: 'Lantern Three', album: 'The Lantern' },
      { title: 'Other', album: 'Different' },
    ],
    playTracks: async (tracks: any[]) => { played = tracks; return { ok: true, count: tracks.length }; },
  } as any);
  const res = await agent.handle('play the album The Lantern');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Playing the album The Lantern. Starting with Lantern One.');
  assert.equal(played.length, 3);
});

test('play the album when no match', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicLibrary: () => [{ title: 'Song', album: 'Other' }],
    playTracks: async () => ({ ok: true, count: 0 }),
  } as any);
  const res = await agent.handle('play album Missing');
  assert.equal(res.speechReply, 'No album named that.');
});

test('play the album needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('play the album Something');
  assert.match(res.speechReply, /Music Hub/);
});
