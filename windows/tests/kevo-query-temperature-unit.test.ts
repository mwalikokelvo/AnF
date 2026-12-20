import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('query temperature unit', () => {
  it('reports Fahrenheit when set', async () => {
    const agent = new JarvisVoiceAgent({} as any);
    (global as any).localStorage = { getItem: (k: string) => k === 'anf-kevo-use-fahrenheit' ? '1' : null };
    const res = await agent.handle('what temperature unit');
    assert.equal(res.actionName, 'query_temperature_unit');
    assert.match(res.speechReply || '', /Fahrenheit/);
  });

  it('defaults to Celsius', async () => {
    const agent = new JarvisVoiceAgent({} as any);
    (global as any).localStorage = { getItem: () => null };
    const res = await agent.handle('are you using Celsius');
    assert.match(res.speechReply || '', /Celsius/);
  });
});
