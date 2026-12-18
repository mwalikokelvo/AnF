import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken morning or evening through the voice dispatcher', () => {
  function agent() {
    const ctx: any = {
      switchView: () => {},
    };
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"is it morning" answers with the period', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('is it morning');
    assert.equal(res.actionName, 'tell_period');
    assert.match(res.speechReply, /morning|afternoon|evening|night/);
  });

  it('says so for "is it evening"', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('is it evening');
    assert.equal(res.actionName, 'tell_period');
    assert.match(res.speechReply, /It is/);
  });
});
