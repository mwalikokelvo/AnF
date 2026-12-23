import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('free memory through the voice dispatcher', () => {
  it('"how much memory is free" reports a status', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('how much memory is free');
    assert.equal(res.actionName, 'free_memory');
    assert.match(res.speechReply, /memory|available/);
  });
});
