import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Moon phase through the voice dispatcher', () => {
  it('"what is the moon phase" reports a phase', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what is the moon phase');
    assert.equal(res.actionName, 'tell_moon_phase');
    assert.match(res.speechReply, /The moon is (new|waxing crescent|first quarter|waxing gibbous|full|waning gibbous|last quarter|waning crescent)\./);
  });
});
