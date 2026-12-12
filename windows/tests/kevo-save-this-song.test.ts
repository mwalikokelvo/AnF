import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo save this song by voice', () => {
  it('saves the currently playing song to the default playlist', async () => {
    let savedTo = '';
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Test Song', artist: 'Artist' }),
      addTrackToPlaylist: async (query: string, playlist: string) => {
        savedTo = playlist;
        return { ok: true, name: playlist, count: 1 };
      },
    });
    const res = await agent.processVoiceInput('save this song');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'save_this_song');
    assert.strictEqual(savedTo, 'Saved by Kevo');
    assert.match(res.speechReply, /saved|added/i);
  });

  it('adds this song to a named playlist', async () => {
    let savedTo = '';
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Test Song', artist: 'Artist' }),
      addTrackToPlaylist: async (query: string, playlist: string) => {
        savedTo = playlist;
        return { ok: true, name: playlist, count: 1 };
      },
    });
    const res = await agent.processVoiceInput('add this song to Chill');
    assert.ok(res.handled);
    assert.strictEqual(res.actionName, 'save_this_song');
    assert.strictEqual(savedTo, 'Chill');
  });

  it('says nothing is playing when no current track', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => null,
      addTrackToPlaylist: async () => ({ ok: true, name: 'x', count: 0 }),
    });
    const res = await agent.processVoiceInput('save this song');
    assert.ok(res.handled);
    assert.match(res.speechReply, /nothing playing|no track/i);
  });
});
