import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { answerMinute, currentMinute } from '../src/workspace/jarvis/voice/kevo-minute';

describe('current minute through the voice dispatcher', () => {
  it('"what minute is it" reports the minute', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what minute is it');
    assert.equal(res.actionName, 'current_minute');
    assert.match(res.speechReply, /It is minute \d+\./);
  });

  it('currentMinute on a known time', () => {
    const d = new Date(2026, 11, 24, 10, 42, 0);
    assert.equal(currentMinute(d), 42);
    assert.equal(answerMinute(d), 'It is minute 42.');
  });
});
