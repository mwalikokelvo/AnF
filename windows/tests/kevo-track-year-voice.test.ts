import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('track year through the voice dispatcher', () => {
  function agent(track: { title: string; year?: number } | null = { title: 'Hello', year: 2015 }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getCurrentTrack = () => track;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what year is this" answers with the year', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what year is this');
    assert.equal(res.actionName, 'track_year');
    assert.match(res.speechReply, /2015/);
  });

  it('says when nothing is playing', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('what year is this');
    assert.equal(res.actionName, 'track_year');
    assert.match(res.speechReply, /Nothing is playing/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('what year is this');
    assert.equal(res.actionName, 'track_year');
    assert.equal(res.status, 'failure');
  });
});
