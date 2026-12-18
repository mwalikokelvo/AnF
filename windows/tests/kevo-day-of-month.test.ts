import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

function ordinal(day: number): string {
  if (day === 1 || day === 21 || day === 31) return 'st';
  if (day === 2 || day === 22) return 'nd';
  if (day === 3 || day === 23) return 'rd';
  return 'th';
}

test('what day of the month is it reports the day', async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('what day of the month is it');
  assert.equal(res.handled, true);
  const day = new Date().getDate();
  assert.equal(res.speechReply, `It is the ${day}${ordinal(day)}.`);
});

test("what's the day of the month reports the day", async () => {
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle("what's the day of the month");
  assert.equal(res.handled, true);
  const day = new Date().getDate();
  assert.equal(res.speechReply, `It is the ${day}${ordinal(day)}.`);
});
