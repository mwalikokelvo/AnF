import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('track title through the voice dispatcher', () => {
  function agent(track: { title: string } | null = { title: 'Hello' }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getCurrentTrack = () => track;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what is the title of this song" answers with the title', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what is the title of this song');
    assert.equal(res.actionName, 'track_title');
    assert.match(res.speechReply, /Hello/);
  });

  it('says when nothing is playing', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('what is the title of this song');
    assert.equal(res.actionName, 'track_title');
    assert.match(res.speechReply, /Nothing is playing/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('what is the title of this song');
    assert.equal(res.actionName, 'track_title');
    assert.equal(res.status, 'failure');
  });
});
