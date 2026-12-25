import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Next three alarms through the voice dispatcher', () => {
  it('"what are my next three alarms" reports none when empty', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what are my next three alarms');
    assert.equal(res.actionName, 'next_three_alarms');
    assert.match(res.speechReply, /no alarms/i);
  });
});
