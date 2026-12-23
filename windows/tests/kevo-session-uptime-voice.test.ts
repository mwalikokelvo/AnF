import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Session uptime through the voice dispatcher', () => {
  it('"how long has the session been running" reports a status', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('how long has the session been running');
    assert.equal(res.actionName, 'session_uptime');
    assert.match(res.speechReply, /open for|available/);
  });
});
