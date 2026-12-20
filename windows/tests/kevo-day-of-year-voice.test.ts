import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken day of the year through the voice dispatcher', () => {
  function agent() {
    const ctx: any = {
      switchView: () => {},
    };
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what day of the year is it" answers with the day number', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what day of the year is it');
    assert.equal(res.actionName, 'tell_day_of_year');
    assert.match(res.speechReply, /It is day/);
  });

  it('says so for "what day number is it"', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what day number is it');
    assert.equal(res.actionName, 'tell_day_of_year');
    assert.match(res.speechReply, /It is day/);
  });
});
