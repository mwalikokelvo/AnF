import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('wifi, focus and second through the voice dispatcher', () => {
  it('"what Wi-Fi am I on" reports unavailable', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what Wi-Fi am I on');
    assert.equal(res.actionName, 'wifi_name');
    assert.match(res.speechReply, /not available/);
  });

  it('"is do not disturb on" reports unavailable', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('is do not disturb on');
    assert.equal(res.actionName, 'focus_status');
    assert.match(res.speechReply, /not available/);
  });

  it('"what second is it" reports the second', async () => {
    const a = new JarvisVoiceAgent({ switchView: () => {} } as any);
    const res = await a.processVoiceInput('what second is it');
    assert.equal(res.actionName, 'current_second');
    assert.match(res.speechReply, /It is second \d+\./);
  });
});
