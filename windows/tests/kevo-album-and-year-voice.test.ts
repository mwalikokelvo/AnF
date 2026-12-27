import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('album and year through the voice dispatcher', () => {
  function agent(track: { title: string; album?: string; year?: number } | null = { title: 'Hello', album: '25', year: 2015 }, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getCurrentTrack = () => track;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"what album and year is this" answers with both', async () => {
    const { a } = agent();
    const res = await a.processVoiceInput('what album and year is this');
    assert.equal(res.actionName, 'album_and_year');
    assert.match(res.speechReply, /25/);
    assert.match(res.speechReply, /2015/);
  });

  it('says when nothing is playing or unknown', async () => {
    const { a } = agent(null);
    const res = await a.processVoiceInput('what album and year is this');
    assert.equal(res.actionName, 'album_and_year');
    assert.match(res.speechReply, /Nothing is playing|unknown/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(null, false);
    const res = await a.processVoiceInput('what album and year is this');
    assert.equal(res.actionName, 'album_and_year');
    assert.equal(res.status, 'failure');
  });
});
