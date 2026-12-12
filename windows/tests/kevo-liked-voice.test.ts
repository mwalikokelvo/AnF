import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseLikedRequest } from '../src/workspace/jarvis/voice/kevo-liked';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('parseLikedRequest', () => {
  it('hears play my liked songs', () => {
    assert.equal(parseLikedRequest('play my liked songs'), true);
    assert.equal(parseLikedRequest('play liked songs'), true);
    assert.equal(parseLikedRequest('play my favorites'), true);
    assert.equal(parseLikedRequest('start my liked mix'), true);
    assert.equal(parseLikedRequest('play the liked songs'), true);
  });
  it('leaves other play commands alone', () => {
    assert.equal(parseLikedRequest('play Hello'), false);
    assert.equal(parseLikedRequest('play some jazz'), false);
    assert.equal(parseLikedRequest('what are my liked songs'), false);
  });
});

describe('play liked songs through the voice dispatcher', () => {
  function agent(likedCount = 3, available = true) {
    const calls: string[] = [];
    const ctx: any = {
      switchView: () => {},
      searchMusic: async (q: string) => { calls.push(`search:${q}`); return true; },
    };
    if (available) {
      ctx.playLikedMix = async () => {
        calls.push('playLiked');
        return likedCount;
      };
    }
    return { a: new JarvisVoiceAgent(ctx), calls };
  }

  it('"play my liked songs" starts the liked mix instead of searching', async () => {
    const { a, calls } = agent(5);
    const res = await a.processVoiceInput('play my liked songs');
    assert.equal(res.actionName, 'play_liked');
    assert.deepEqual(calls, ['playLiked']);
    assert.match(res.speechReply, /liked songs/);
  });
  it('says when there are no liked songs', async () => {
    const { a } = agent(0);
    const res = await a.processVoiceInput('play my favorites');
    assert.equal(res.status, 'failure');
    assert.match(res.speechReply, /no liked/);
  });
  it('says so when the Music Hub is not available', async () => {
    const { a } = agent(3, false);
    const res = await a.processVoiceInput('play liked songs');
    assert.equal(res.actionName, 'play_liked');
    assert.equal(res.status, 'failure');
  });
  it('still plays a song by name', async () => {
    const { a, calls } = agent();
    const res = await a.processVoiceInput('play Hello');
    assert.equal(res.actionName, 'search_play_music');
    assert.deepEqual(calls, ['search:Hello']);
  });
});
