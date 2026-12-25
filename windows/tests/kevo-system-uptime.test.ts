import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

test('system uptime replies with hours and minutes', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how long has the computer been on');
  assert.equal(res.handled, true);
  assert.match(res.speechReply, /system has been up for/);
});

test('system uptime alternative phrase', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('system uptime');
  assert.match(res.speechReply, /system has been up for/);
});
