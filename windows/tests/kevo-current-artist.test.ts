import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('current artist voice query', () => {
  it('names the current artist', async () => {
    const agent = new JarvisVoiceAgent({
      getCurrentTrack: () => ({ title: 'Hello', artist: 'Adele' }),
    } as any);
    const res = await agent.handle('who is this');
    assert.equal(res.actionName, 'current_artist');
    assert.match(res.speechReply || '', /Adele/);
  });

  it('handles no track', async () => {
    const agent = new JarvisVoiceAgent({} as any);
    const res = await agent.handle('who is the artist');
    assert.match(res.speechReply || '', /Nothing is playing/);
  });
});
