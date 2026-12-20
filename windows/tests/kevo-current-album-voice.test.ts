import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('current album through the voice dispatcher', () => {
  function agent(track: { title: string; artist?: string; album?: string } | null = { title: 'Hello', artist: 'Adele', album: '25' }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getCurrentTrack = () => track;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what album is this" answers with the album', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what album is this');
    assert.equal(res.actionName, 'current_album');
    assert.match(res.speechReply, /25/);
  });

  it('says when nothing is playing', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('what album is this');
    assert.equal(res.actionName, 'current_album');
    assert.match(res.speechReply, /Nothing is playing/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('what album is this');
    assert.equal(res.actionName, 'current_album');
    assert.equal(res.status, 'failure');
  });
});
