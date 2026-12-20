import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('queue length through the voice dispatcher', () => {
  function agent(total = 3, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.getUpcoming = () => ({ tracks: [], total });
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"how many songs in the queue" answers with the count', async () => {
    const { a } = agent(3);
    const res = await a.processVoiceInput('how many songs in the queue');
    assert.equal(res.actionName, 'queue_length');
    assert.match(res.speechReply, /3/);
  });

  it('says when the queue is empty', async () => {
    const { a } = agent(0);
    const res = await a.processVoiceInput('how many songs are queued');
    assert.equal(res.actionName, 'queue_length');
    assert.match(res.speechReply, /no songs|empty|0/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(0, false);
    const res = await a.processVoiceInput('how many songs in the queue');
    assert.equal(res.actionName, 'queue_length');
    assert.equal(res.status, 'failure');
  });
});
