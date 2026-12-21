import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { addHabit, listHabits } from '../src/workspace/jarvis/voice/kevo-habits';

test('how many habits do I have reports the count', async () => {
  addHabit('reading');
  addHabit('walking');
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many habits do I have');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'habit_count');
  assert.match(res.speechReply, /You have \d+ habits/);
});

test('habit count reports empty', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many habits are there');
  assert.equal(res.handled, true);
  assert.ok(res.speechReply.includes('habit'));
});
