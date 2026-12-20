import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('query display name', () => {
  it('reports the stored name', async () => {
    const agent = new JarvisVoiceAgent({} as any);
    (global as any).localStorage = { getItem: (k: string) => k === 'anf-kevo-display-name' ? 'Alex' : null };
    const res = await agent.handle('what do you call me');
    assert.equal(res.actionName, 'query_display_name');
    assert.match(res.speechReply || '', /Alex/);
  });

  it('defaults to sir', async () => {
    const agent = new JarvisVoiceAgent({} as any);
    (global as any).localStorage = { getItem: () => null };
    const res = await agent.handle('what is my name');
    assert.match(res.speechReply || '', /sir/);
  });
});
