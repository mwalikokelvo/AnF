import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('seek backward by spoken seconds through the voice dispatcher', () => {
  function agent(available = true) {
    const ctx: any = {
      switchView: () => {},
      seekCalls: [] as number[],
    };
    if (available) {
      ctx.getCurrentTrack = () => ({ title: 'Test', duration: 180, position: 60 });
      ctx.seekRelative = (secs: number) => {
        ctx.seekCalls.push(secs);
        return true;
      };
    }
    return { a: new JarvisVoiceAgent(ctx), ctx };
  }

  it('"rewind 15 seconds" seeks back and confirms', async () => {
    const { a, ctx } = agent();
    const res = await a.processVoiceInput('rewind 15 seconds');
    assert.equal(res.actionName, 'seek_track');
    assert.match(res.speechReply, /back|rewind|15/i);
    assert.equal(ctx.seekCalls[0], -15);
  });

  it('"skip back 20 seconds" seeks back', async () => {
    const { a, ctx } = agent();
    const res = await a.processVoiceInput('skip back 20 seconds');
    assert.equal(res.actionName, 'seek_track');
    assert.equal(ctx.seekCalls[0], -20);
  });

  it('refuses when nothing is playing', async () => {
    const { a } = agent(false);
    const res = await a.processVoiceInput('rewind 10 seconds');
    assert.equal(res.actionName, 'seek_track');
    assert.equal(res.status, 'failure');
  });
});
