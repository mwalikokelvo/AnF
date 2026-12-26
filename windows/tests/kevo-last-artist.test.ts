import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('last artist reports name', async () => {
  const agent = new JarvisVoiceAgent({
    getPreviousTrack: () => ({ title: 'Song', artist: 'Artist Name' }),
  } as any);
  const res = await agent.processVoiceInput('who was the last artist');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'last_artist');
  assert.equal(res.speechReply, 'The last artist was Artist Name.');
});

test('last artist none', async () => {
  const agent = new JarvisVoiceAgent({
    getPreviousTrack: () => null,
  } as any);
  const res = await agent.processVoiceInput('last artist');
  assert.match(res.speechReply, /no previous artist/i);
});

test('last artist needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.processVoiceInput('what was the previous artist');
  assert.match(res.speechReply, /Music Hub/);
});
