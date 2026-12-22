import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('who is the next artist reports the artist', async () => {
  const agent = new JarvisVoiceAgent({
    getUpcoming: () => ({ tracks: [{ title: 'Next Song', artist: 'Test Artist' }], total: 1 }),
  } as any);
  const res = await agent.handle('who is the next artist');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'The next artist is Test Artist.');
});

test('who is the next artist when queue empty', async () => {
  const agent = new JarvisVoiceAgent({
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.handle('what artist is next');
  assert.equal(res.speechReply, 'There is no next track.');
});

test('who is the next artist needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('who is the next artist');
  assert.match(res.speechReply, /Music Hub/);
});
