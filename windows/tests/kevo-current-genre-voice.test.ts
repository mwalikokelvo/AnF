import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('current genre through the voice dispatcher', () => {
  function agent(track: { title: string; artist?: string; genre?: string } | null = { title: 'Hello', artist: 'Adele', genre: 'Pop' }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getCurrentTrack = () => track;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what genre is this" answers with the genre', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what genre is this');
    assert.equal(res.actionName, 'current_genre');
    assert.match(res.speechReply, /Pop/);
  });

  it('says when nothing is playing or genre unknown', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('what genre is this');
    assert.equal(res.actionName, 'current_genre');
    assert.match(res.speechReply, /Nothing is playing|unknown/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('what genre is this');
    assert.equal(res.actionName, 'current_genre');
    assert.equal(res.status, 'failure');
  });
});
