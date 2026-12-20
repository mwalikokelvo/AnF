import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken current week number through the voice dispatcher', () => {
  function agent() {
    const ctx: any = {
      switchView: () => {},
    };
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what week is it" answers with the week number', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what week is it');
    assert.equal(res.actionName, 'tell_week');
    assert.match(res.speechReply, /week/);
  });

  it('says so for "what week number is it"', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what week number is it');
    assert.equal(res.actionName, 'tell_week');
    assert.match(res.speechReply, /It is week/);
  });
});
