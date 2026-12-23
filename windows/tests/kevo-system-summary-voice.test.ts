import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('System status summary through the voice dispatcher', () => {
  it('"system status summary" reports a status', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('system status summary');
    assert.equal(res.actionName, 'system_summary');
    assert.match(res.speechReply, /status|available|Battery|memory|Processor/);
  });
});
