import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('set volume by voice through the voice dispatcher', () => {
  function agent(available = true) {
    const ctx: any = {
      switchView: () => {},
      setCalls: [] as any[],
    };
    if (available) {
      ctx.setMusicVolume = (req: any) => {
        ctx.setCalls.push(req);
        return req.kind === 'set' ? req.level : 50;
      };
    }
    return { a: new JarvisVoiceAgent(ctx), ctx };
  }

  it('"set volume to 40 percent" sets the level and confirms', async () => {
    const { a, ctx } = agent();
    const res = await a.processVoiceInput('set volume to 40 percent');
    assert.equal(res.actionName, 'volume_set');
    assert.match(res.speechReply, /40 percent/);
    assert.equal(ctx.setCalls[0].kind, 'set');
    assert.equal(ctx.setCalls[0].level, 40);
  });

  it('"volume 40" sets the level', async () => {
    const { a, ctx } = agent();
    const res = await a.processVoiceInput('volume 40');
    assert.equal(res.actionName, 'volume_set');
    assert.equal(ctx.setCalls[0].level, 40);
  });

  it('refuses when the Music Hub is not available', async () => {
    const { a } = agent(false);
    const res = await a.processVoiceInput('set volume to 30');
    assert.equal(res.handled, false);
  });
});
