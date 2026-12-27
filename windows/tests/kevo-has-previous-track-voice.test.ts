import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('has previous track through the voice dispatcher', () => {
  function agent(prev: { title: string; artist?: string } | null = { title: 'Previous', artist: 'Artist' }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getPreviousTrack = () => prev;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"is there a previous song" answers yes when there is one', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('is there a previous song');
    assert.equal(res.actionName, 'has_previous_track');
    assert.match(res.speechReply, /Yes/);
  });

  it('answers no when there is none', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('is there a previous song');
    assert.equal(res.actionName, 'has_previous_track');
    assert.match(res.speechReply, /No/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('is there a previous song');
    assert.equal(res.actionName, 'has_previous_track');
    assert.equal(res.status, 'failure');
  });
});
