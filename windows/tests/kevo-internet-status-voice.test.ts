import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('internet status through the voice dispatcher', () => {
  it('"am I online" reports the status', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('am I online');
    assert.equal(res.actionName, 'internet_status');
    assert.match(res.speechReply, /online|offline/);
  });

  it('handles "is the internet connected"', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('is the internet connected');
    assert.equal(res.actionName, 'internet_status');
    assert.equal(res.handled, true);
  });
});
