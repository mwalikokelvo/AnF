import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('current playlist through the voice dispatcher', () => {
  it('"what playlist is this" answers with the playlist when available', async () => {
    const ctx: any = {
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Song', playlist: 'Chill Mix' }),
    };
    const a = new JarvisVoiceAgent(ctx);
    const res = await a.processVoiceInput('what playlist is this');
    assert.equal(res.actionName, 'current_playlist');
    assert.match(res.speechReply, /Chill Mix/);
  });

  it('says when no playlist is playing', async () => {
    const ctx: any = { switchView: () => {}, getCurrentTrack: () => null };
    const a = new JarvisVoiceAgent(ctx);
    const res = await a.processVoiceInput('which playlist is playing');
    assert.equal(res.actionName, 'current_playlist');
    assert.match(res.speechReply, /No playlist is playing/);
  });
});
