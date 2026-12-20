import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken current minute through the voice dispatcher', () => {
  function agent() {
    const ctx: any = {
      switchView: () => {},
    };
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what minute is it" answers with the minute', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what minute is it');
    assert.equal(res.actionName, 'tell_minute');
    assert.match(res.speechReply, /minute/);
  });

  it('says so for "what is the minute"', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what is the minute');
    assert.equal(res.actionName, 'tell_minute');
    assert.match(res.speechReply, /It is/);
  });
});
