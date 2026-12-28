import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Current temperature through the voice dispatcher', () => {
  it('"what is the temperature" reports the summary when available', async () => {
    const a = new JarvisVoiceAgent({
      getWeather: async () => 'It is 72 degrees.',
      weatherEnabled: () => true,
    } as any);
    const res = await a.processVoiceInput('what is the temperature');
    assert.equal(res.actionName, 'current_temperature');
    assert.match(res.speechReply, /72 degrees/i);
  });

  it('"how hot is it" asks for city when no summary', async () => {
    const a = new JarvisVoiceAgent({
      getWeather: async () => null,
      weatherEnabled: () => true,
    } as any);
    const res = await a.processVoiceInput('how hot is it');
    assert.equal(res.actionName, 'temperature_needs_place');
    assert.match(res.speechReply, /which city/i);
  });
});
