import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('remaining time, next song, play by artist through the voice dispatcher', () => {
  function agent(opts: any = {}) {
    const ctx: any = {
      switchView: () => {},
      getCurrentTrack: opts.getCurrentTrack,
      getUpcoming: opts.getUpcoming,
      getMusicLibrary: opts.getMusicLibrary,
      playTracks: opts.playTracks,
    };
    return new JarvisVoiceAgent(ctx);
  }

  it('"how much time left" reports remaining', async () => {
    const a = agent({ getCurrentTrack: () => ({ title: 'Song', duration: 180, position: 90 }) });
    const res = await a.processVoiceInput('how much time left');
    assert.equal(res.actionName, 'remaining_time');
    assert.match(res.speechReply, /1 minute 30 seconds left/);
  });

  it('says when nothing is playing for remaining', async () => {
    const a = agent({ getCurrentTrack: () => null });
    const res = await a.processVoiceInput('how much time left');
    assert.equal(res.actionName, 'remaining_time');
    assert.match(res.speechReply, /Nothing is playing/);
  });

  it('"what\'s next" names the next track', async () => {
    const a = agent({ getUpcoming: () => ({ tracks: [{ title: 'Next Song', artist: 'Artist' }], total: 1 }) });
    const res = await a.processVoiceInput("what song is next");
    assert.equal(res.actionName, 'next_song');
    assert.match(res.speechReply, /Next is Next Song by Artist/);
  });

  it('says when queue empty for next', async () => {
    const a = agent({ getUpcoming: () => ({ tracks: [], total: 0 }) });
    const res = await a.processVoiceInput("what song is next");
    assert.equal(res.actionName, 'next_song');
    assert.match(res.speechReply, /Nothing is next/);
  });

  it('"play songs by Artist" starts matching tracks', async () => {
    let played: any[] = [];
    const a = agent({
      getMusicLibrary: () => [{ title: 'Song1', artist: 'Artist' }, { title: 'Song2', artist: 'Artist' }, { title: 'Other', artist: 'Other' }],
      playTracks: async (tracks: any[]) => { played = tracks; return { ok: true, count: tracks.length }; },
    });
    const res = await a.processVoiceInput('play songs by Artist');
    assert.equal(res.actionName, 'play_by_artist');
    assert.equal(played.length, 2);
    assert.match(res.speechReply, /Playing 2 songs by Artist/);
  });

  it('says when no matches for artist', async () => {
    const a = agent({
      getMusicLibrary: () => [{ title: 'Song', artist: 'Other' }],
      playTracks: async () => ({ ok: true, count: 0 }),
    });
    const res = await a.processVoiceInput('play songs by Artist');
    assert.equal(res.actionName, 'play_by_artist');
    assert.match(res.speechReply, /No songs by Artist/);
  });
});
