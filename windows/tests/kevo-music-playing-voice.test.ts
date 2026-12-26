import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('music playing status through the voice dispatcher', () => {
  function agent(playing = true, available = true) {
    const ctx: any = {
      switchView: () => {},
    };
    if (available) {
      ctx.isMusicPlaying = () => playing;
    }
    return { a: new JarvisVoiceAgent(ctx) };
  }

  it('"is the music playing" answers yes when playing', async () => {
    const { a } = agent(true);
    const res = await a.processVoiceInput('is the music playing');
    assert.equal(res.actionName, 'music_playing');
    assert.match(res.speechReply, /Yes, the music is playing/);
  });

  it('says no when paused', async () => {
    const { a } = agent(false);
    const res = await a.processVoiceInput('is it paused');
    assert.equal(res.actionName, 'music_playing');
    assert.match(res.speechReply, /No, the music is paused/);
  });

  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(true, false);
    const res = await a.processVoiceInput('is the music playing');
    assert.equal(res.actionName, 'music_playing');
    assert.equal(res.status, 'failure');
  });
});
