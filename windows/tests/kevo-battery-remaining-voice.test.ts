import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('battery remaining through the voice dispatcher', () => {
  it('"how long will the battery last" reports unknown', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('how long will the battery last');
    assert.equal(res.actionName, 'battery_remaining');
    assert.match(res.speechReply, /unknown/);
  });
});
