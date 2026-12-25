import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Next alarm through the voice dispatcher', () => {
  it('"when is my next alarm" reports none when empty', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('when is my next alarm');
    assert.equal(res.actionName, 'next_alarm');
    assert.match(res.speechReply, /no alarms/i);
  });
});
