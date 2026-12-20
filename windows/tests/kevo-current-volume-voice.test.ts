import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('spoken current volume through the voice dispatcher', () => {
  function agent(level: number | null = 60, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getMusicVolume = () => level ?? 0;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"how loud is it" answers with the percent', async () => {
    const { a } = agent(60);
    const res = await a.processVoiceInput('how loud is it');
    assert.equal(res.actionName, 'volume_query');
    assert.match(res.speechReply, /60 percent/);
  });

  it('says muted when volume is zero', async () => {
    const { a } = agent(0);
    const res = await a.processVoiceInput('what is the volume');
    assert.equal(res.actionName, 'volume_query');
    assert.match(res.speechReply, /muted/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('how loud is it');
    assert.equal(res.actionName, 'volume_query');
    assert.equal(res.status, 'failure');
  });
});
