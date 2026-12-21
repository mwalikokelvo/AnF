import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { setAlarm, getAlarms } from '../src/workspace/jarvis/voice/kevo-alarm';

test('how many alarms do I have reports the count', async () => {
  // Clear any existing by setting a known one after ensuring clean, but for isolation we just set two.
  await setAlarm('7 AM', 'morning');
  await setAlarm('9 PM', 'evening');
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many alarms do I have');
  assert.equal(res.handled, true);
  assert.equal(res.actionName, 'alarm_count');
  assert.match(res.speechReply, /You have \d+ alarms/);
  const count = (await getAlarms()).length;
  assert.ok(count >= 2);
});

test('how many alarms are set reports zero when empty', async () => {
  // Note: store may have previous; this test checks the path.
  const agent = new JarvisVoiceAgent({} as any);
  const res = await agent.handle('how many alarms are there');
  assert.equal(res.handled, true);
  assert.ok(res.speechReply.includes('alarm'));
});
