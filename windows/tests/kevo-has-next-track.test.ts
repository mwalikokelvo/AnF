import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('has next track reports yes', async () => {
  const agent = new JarvisVoiceAgent({
    getUpcoming: () => ({ tracks: [{ title: 'Summer' }], total: 1 }),
  } as any);
  const res = await agent.processVoiceInput('is there a next song');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'has_next_track');
  assert.equal(res.speechReply, 'Yes, there is a next song.');
});

test('has next track reports no', async () => {
  const agent = new JarvisVoiceAgent({
    getUpcoming: () => ({ tracks: [], total: 0 }),
  } as any);
  const res = await agent.processVoiceInput('is there more in the queue');
  assert.equal(res.speechReply, 'No, this is the last song.');
});

test('has next track needs Music Hub', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.processVoiceInput('any more songs');
  assert.match(res.speechReply, /Music Hub/);
});
