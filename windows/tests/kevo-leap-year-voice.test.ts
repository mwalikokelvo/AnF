import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken leap year through the voice dispatcher', () => {
  function agent() {
    const ctx: any = {
      switchView: () => {},
    };
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"is it a leap year" answers yes or no', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('is it a leap year');
    assert.equal(res.actionName, 'tell_leap_year');
    assert.match(res.speechReply, /leap year/);
  });

  it('says so for "is this a leap year"', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('is this a leap year');
    assert.equal(res.actionName, 'tell_leap_year');
    assert.match(res.speechReply, /leap year/);
  });
});
