import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo unit conversion by voice', () => {
  const agent = new JarvisVoiceAgent({ switchView: () => {} });

  it('answers convert 5 km to miles offline', async () => {
    const res = await agent.processVoiceInput('convert 5 km to miles');
    assert.equal(res.actionName, 'convert_units');
    assert.match(res.speechReply ?? '', /3\.1/);
  });

  it('answers how many miles in 5 km', async () => {
    const res = await agent.processVoiceInput('how many miles in 5 km');
    assert.equal(res.actionName, 'convert_units');
    assert.match(res.speechReply ?? '', /3\.1/);
  });

  it('answers 0 celsius to fahrenheit', async () => {
    const res = await agent.processVoiceInput('convert 0 celsius to fahrenheit');
    assert.equal(res.actionName, 'convert_units');
    assert.match(res.speechReply ?? '', /32/);
  });
});
