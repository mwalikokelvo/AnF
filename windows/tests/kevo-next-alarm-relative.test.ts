import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('next alarm relative reports none when empty', async () => {
  const agent = new JarvisVoiceAgent({ switchView: () => {} } as any);
  const res = await agent.processVoiceInput('how long until my next alarm');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'next_alarm_relative');
  assert.match(res.speechReply, /no alarms/i);
});

test('next alarm relative accepts time until phrase', async () => {
  const agent = new JarvisVoiceAgent({ switchView: () => {} } as any);
  const res = await agent.processVoiceInput('time until next alarm');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'next_alarm_relative');
  assert.match(res.speechReply, /no alarms/i);
});
