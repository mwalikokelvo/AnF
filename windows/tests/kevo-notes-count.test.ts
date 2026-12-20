import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('how many notes do I have reports the count', async () => {
  const agent = new JarvisVoiceAgent({
    getVaultNoteCount: () => 5,
  } as any);
  const res = await agent.handle('how many notes do I have');
  assert.equal(res.handled, true);
  assert.equal(res.speechReply, 'You have 5 notes.');
});

test('how many notes reports zero', async () => {
  const agent = new JarvisVoiceAgent({
    getVaultNoteCount: () => 0,
  } as any);
  const res = await agent.handle('how many notes');
  assert.equal(res.speechReply, 'You have no notes.');
});

test('how many notes needs the vault', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many notes do I have');
  assert.equal(res.handled, true);
  assert.match(res.speechReply, /not available/);
});
