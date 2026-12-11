import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('what was the last song through the voice dispatcher', () => {
  function agent(previous: { title: string; artist?: string } | null = { title: 'Hello', artist: 'Adele' }, available = true) {
    const ctx: any = {
      switchView: () => {},
      searchMusic: async () => true,
    };
    if (available) {
      ctx.getPreviousTrack = () => previous;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what was the last song" answers with the previous track', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what was the last song');
    assert.equal(res.actionName, 'last_song');
    assert.match(res.speechReply, /Hello/);
    assert.match(res.speechReply, /Adele/);
  });
  it('says when there is no previous track', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('what song was that');
    assert.equal(res.status, 'failure');
    assert.match(res.speechReply, /no previous/);
  });
  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('what was the previous track');
    assert.equal(res.actionName, 'last_song');
    assert.equal(res.status, 'failure');
  });
});
