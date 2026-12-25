import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('mute status reports muted', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicVolume: () => 0,
  } as any);
  const res = await agent.handle('is the music muted');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'Music is muted.');
});

test('mute status reports not muted', async () => {
  const agent = new JarvisVoiceAgent({
    getMusicVolume: () => 40,
  } as any);
  const res = await agent.handle('is it muted');
  assert.equal(res.speechReply, 'Music is not muted.');
});

test('mute status needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('mute status');
  assert.match(res.speechReply, /Music Hub/);
});
