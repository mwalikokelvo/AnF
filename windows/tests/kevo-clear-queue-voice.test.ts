import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Clear music queue through the voice dispatcher', () => {
  it('"clear the queue" is handled', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('clear the queue');
    assert.equal(res.actionName, 'music_queue_clear');
    assert.match(res.speechReply, /queue|cleared|empty/i);
  });
});
