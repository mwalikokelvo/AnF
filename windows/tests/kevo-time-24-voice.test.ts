import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('24-hour time through the voice dispatcher', () => {
  it('"what time is it in 24 hour" answers in 24-hour format', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what time is it in 24 hour');
    assert.equal(res.actionName, 'tell_time_24');
    assert.match(res.speechReply, /It is \d{2}:\d{2}\./);
  });

  it('does not change any setting', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('time in military format');
    assert.equal(res.actionName, 'tell_time_24');
    assert.equal(res.status, undefined); // success default
  });
});
