import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken current hour through the voice dispatcher', () => {
  function agent() {
    const ctx: any = {
      switchView: () => {},
    };
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what hour is it" answers with the hour', async () => {
    const { a } = agent();
    // Mock Date if needed, but for simplicity check it responds with o'clock
    const res = await a.processVoiceInput('what hour is it');
    assert.equal(res.actionName, 'tell_hour');
    assert.match(res.speechReply, /o'clock/);
  });

  it('says so for "what is the hour"', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what is the hour');
    assert.equal(res.actionName, 'tell_hour');
    assert.match(res.speechReply, /It is/);
  });
});
