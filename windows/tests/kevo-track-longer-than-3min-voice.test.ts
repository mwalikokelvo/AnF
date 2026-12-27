import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('track longer than 3 minutes through the voice dispatcher', () => {
  function agent(track: { title: string; duration?: number } | null = { title: 'Hello', duration: 200 }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getCurrentTrack = () => track;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"is this song longer than 3 minutes" answers yes for long track', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('is this song longer than 3 minutes');
    assert.equal(res.actionName, 'track_longer_than_3min');
    assert.match(res.speechReply, /Yes/);
  });

  it('answers no for short track', async () => {
    const { a } = agent({ title: 'Short', duration: 100 });
    const res = await a.processVoiceInput('is this song longer than 3 minutes');
    assert.equal(res.actionName, 'track_longer_than_3min');
    assert.match(res.speechReply, /No/);
  });

  it('says when nothing is playing or unknown', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('is this song longer than 3 minutes');
    assert.equal(res.actionName, 'track_longer_than_3min');
    assert.match(res.speechReply, /Nothing is playing|unknown/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('is this song longer than 3 minutes');
    assert.equal(res.actionName, 'track_longer_than_3min');
    assert.equal(res.status, 'failure');
  });
});
