import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('AnF storage free through the voice dispatcher', () => {
  it('"how much storage is free for the app" reports a status', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('how much storage is free for the app');
    assert.equal(res.actionName, 'anf_storage_free');
    assert.match(res.speechReply, /storage free|available/);
  });
});
