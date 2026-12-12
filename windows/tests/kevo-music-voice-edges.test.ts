import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent, parseVolumeRequest } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { parseLastSongRequest } from '../src/workspace/jarvis/voice/kevo-last-song';
import { parseLikedRequest } from '../src/workspace/jarvis/voice/kevo-liked';

// Edges for the staged liked songs, last song and relative volume voice commands
// (5ea5172b, 7fef02ac, 41f39c85, c18647ed). (Grok, Test Writer)
describe('last song, liked songs and relative volume edges', () => {
  it('hears the last-song question, including "what\'s", and leaves other music questions alone', () => {
    for (const said of ['what was the last song', 'what song was that', 'what was the previous track', 'what song did i just hear', "what's the last song", 'what was the last song?']) {
      assert.equal(parseLastSongRequest(said), true, said);
    }
    for (const said of ['what song is this', 'previous song', 'what is the last song on the album']) {
      assert.equal(parseLastSongRequest(said), false, said);
    }
  });

  it('hears liked songs and favourites in US and UK spelling, but not a longer request', () => {
    for (const said of ['play my liked songs', 'play my favorites', 'play my favourites', 'play my favorite songs', 'play my favourite songs', 'start my liked mix', 'play liked']) {
      assert.equal(parseLikedRequest(said), true, said);
    }
    assert.equal(parseLikedRequest('play my favourite song by adele'), false);
  });

  it('turns the volume down by a percentage as well as up', () => {
    assert.deepEqual(parseVolumeRequest('louder by 20%'), { kind: 'relative', percent: 20 });
    assert.deepEqual(parseVolumeRequest('turn the volume up by 15 percent'), { kind: 'relative', percent: 15 });
    assert.deepEqual(parseVolumeRequest('quieter by 20%'), { kind: 'relative', percent: -20 });
    assert.deepEqual(parseVolumeRequest('turn it down by 20 percent'), { kind: 'relative', percent: -20 });
    assert.deepEqual(parseVolumeRequest('decrease the volume by 10'), { kind: 'relative', percent: -10 });
    assert.deepEqual(parseVolumeRequest('volume down by 300%'), { kind: 'relative', percent: -100 });
    assert.deepEqual(parseVolumeRequest('turn it down a bit'), { kind: 'down' });
  });

  it('reaches the Music Hub through the dispatcher', async () => {
    const calls: unknown[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      setMusicVolume: (v: any) => {
        calls.push(v);
        return 30;
      },
      playLikedMix: async () => {
        calls.push('liked');
        return 4;
      },
      getPreviousTrack: () => ({ title: 'Hello', artist: 'Adele' }),
      searchMusic: async (q: string) => {
        calls.push(`search:${q}`);
      },
    } as any);
    assert.equal((await agent.processVoiceInput('play my favourites')).actionName, 'play_liked');
    assert.equal((await agent.processVoiceInput('turn it down by 20 percent')).speechReply, 'Music volume 30 percent.');
    const last = await agent.processVoiceInput("what's the last song?");
    assert.equal(last.actionName, 'last_song');
    assert.match(last.speechReply ?? '', /Hello/);
    assert.deepEqual(calls, ['liked', { kind: 'relative', percent: -20 }]);
  });
});
