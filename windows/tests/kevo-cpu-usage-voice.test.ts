import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('CPU usage through the voice dispatcher', () => {
  it('"how busy is the processor" reports a status', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('how busy is the processor');
    assert.equal(res.actionName, 'cpu_usage');
    assert.match(res.speechReply, /Processor|available/);
  });
});
