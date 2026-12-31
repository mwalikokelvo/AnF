import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSpokenTitle,
  formatPlaybackQuery,
  formatWhatsPlaying,
  parsePlaybackQuery,
} from '../src/workspace/jarvis/voice/kevo-whats-playing';
import { parseLikeRequest, formatLikeReply } from '../src/workspace/jarvis/voice/kevo-liked';
import { parseSpokenCount, SPOKEN_COUNT } from '../src/workspace/jarvis/voice/kevo-fun';
import {
  buildRandomQueue,
  formatRandomQueueReply,
  parseRandomQueueRequest,
} from '../src/workspace/jarvis/voice/kevo-dj';
import { formatUpcomingReply } from '../src/workspace/jarvis/voice/kevo-queue';
import { JarvisVoiceAgent, parseDuration } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('clean spoken titles', () => {
  it('strips release noise, extensions, track numbers and underscores', () => {
    assert.equal(cleanSpokenTitle('Hello (Official Video)'), 'Hello');
    assert.equal(cleanSpokenTitle('Hello [Lyrics]'), 'Hello');
    assert.equal(cleanSpokenTitle('03 - Hello_World.mp3'), 'Hello World');
    assert.equal(cleanSpokenTitle('Hello - Topic'), 'Hello');
    assert.equal(cleanSpokenTitle('Adele - Hello', 'Adele'), 'Hello');
    assert.equal(cleanSpokenTitle('Song (2011 Remaster)'), 'Song');
  });
  it('keeps suffixes that name a different recording', () => {
    assert.equal(cleanSpokenTitle('Hello (Live)'), 'Hello (Live)');
    assert.equal(cleanSpokenTitle('Hello (feat. Someone)'), 'Hello (feat. Someone)');
    assert.equal(cleanSpokenTitle('99 Luftballons'), '99 Luftballons');
    assert.equal(cleanSpokenTitle('(Official Video)'), '(Official Video)');
  });
  it('whats-playing and queue replies speak the clean title', () => {
    assert.equal(
      formatWhatsPlaying({ title: 'Hello (Official Video)', artist: 'Adele - Topic', state: 'paused' }),
      'Paused on Hello by Adele, sir.',
    );
    assert.match(formatUpcomingReply([{ title: 'Hello [Lyrics]', artist: 'Adele' }], 1, false), /"Hello" by Adele/);
  });
});

describe('playback questions', () => {
  const track = {
    title: 'Hello (Official Video)', artist: 'Adele', album: '25', genre: 'Pop',
    positionSec: 80, durationSec: 295, state: 'playing', liked: true,
  };
  it('recognises position, remaining, duration, state, genre, volume, album', () => {
    assert.equal(parsePlaybackQuery('how far into this song are we'), 'position');
    assert.equal(parsePlaybackQuery('how much time is left in this song'), 'remaining');
    assert.equal(parsePlaybackQuery('how long is this song'), 'duration');
    assert.equal(parsePlaybackQuery('is the music paused'), 'state');
    assert.equal(parsePlaybackQuery('what genre is this song'), 'genre');
    assert.equal(parsePlaybackQuery("what's the volume"), 'volume');
    assert.equal(parsePlaybackQuery('what album is this from'), 'album');
    assert.equal(parsePlaybackQuery('how long is the meeting'), null);
    assert.equal(parsePlaybackQuery('how much time is left on the timer'), null);
  });
  it('answers from the real fields', () => {
    assert.equal(formatPlaybackQuery('position', track), 'You\'re 1 minute and 20 seconds into "Hello", sir. 3 minutes and 35 seconds left.');
    assert.equal(formatPlaybackQuery('remaining', track), '3 minutes and 35 seconds left of "Hello", sir.');
    assert.equal(formatPlaybackQuery('duration', track), '"Hello" is 4 minutes and 55 seconds long, sir.');
    assert.equal(formatPlaybackQuery('genre', track), '"Hello" is tagged Pop, sir.');
    assert.equal(formatPlaybackQuery('volume', track, 40, true), 'The music is muted, sir. The level is 40 percent.');
  });
  it('says plainly what it cannot read instead of inventing it', () => {
    const embed = { title: 'Hello', state: 'playing' };
    assert.match(formatPlaybackQuery('position', embed), /can't read the position/);
    assert.match(formatPlaybackQuery('genre', embed), /no genre tag/);
    assert.match(formatPlaybackQuery('duration', embed), /don't have the length/);
    assert.match(formatPlaybackQuery('volume', embed), /needs the Music Hub/);
    assert.equal(formatPlaybackQuery('state', null), 'Nothing is playing right now, sir.');
  });
});

describe('spoken counts', () => {
  it('parses hundreds, thousands, dozens and zero', () => {
    assert.equal(parseSpokenCount('two hundred and fifty'), 250);
    assert.equal(parseSpokenCount('a hundred twenty'), 120);
    assert.equal(parseSpokenCount('one thousand two hundred'), 1200);
    assert.equal(parseSpokenCount('a dozen'), 12);
    assert.equal(parseSpokenCount('half a dozen'), 6);
    assert.equal(parseSpokenCount('zero'), 0);
    assert.equal(parseSpokenCount('twenty-five'), 25);
    assert.equal(parseSpokenCount('banana'), null);
    assert.equal(parseSpokenCount('two hundred banana'), null);
  });
  it('the pattern form matches the same counts inside a command', () => {
    const re = new RegExp(`^skip ahead (${SPOKEN_COUNT}) seconds$`);
    assert.equal(re.exec('skip ahead two hundred and fifty seconds')?.[1], 'two hundred and fifty');
    assert.equal(re.exec('skip ahead half a dozen seconds')?.[1], 'half a dozen');
  });
  it('durations hear compounds, teens and half an hour', () => {
    assert.equal(parseDuration('set a timer for twenty-five minutes')?.ms, 25 * 60_000);
    assert.equal(parseDuration('remind me in forty-five minutes')?.ms, 45 * 60_000);
    assert.equal(parseDuration('set a timer for seventeen minutes')?.ms, 17 * 60_000);
    assert.equal(parseDuration('set a timer for seventy minutes')?.ms, 70 * 60_000);
    assert.equal(parseDuration('remind me in half an hour')?.ms, 30 * 60_000);
  });
});

describe('like / unlike / count', () => {
  it('parses the requests and leaves statements and play commands alone', () => {
    assert.deepEqual(parseLikeRequest('like this song'), { kind: 'like' });
    assert.deepEqual(parseLikeRequest('add this song to my favorites'), { kind: 'like' });
    assert.deepEqual(parseLikeRequest('unlike this track'), { kind: 'unlike' });
    assert.deepEqual(parseLikeRequest('remove this song from my liked songs'), { kind: 'unlike' });
    assert.deepEqual(parseLikeRequest('how many liked songs do i have'), { kind: 'count' });
    assert.deepEqual(parseLikeRequest('is this song liked'), { kind: 'is-liked' });
    assert.equal(parseLikeRequest('i like this song'), null);
    assert.equal(parseLikeRequest('play my liked songs'), null);
    assert.equal(parseLikeRequest('like this song on youtube'), null);
  });
  it('replies name the real outcome, including no change', () => {
    assert.match(formatLikeReply({ kind: 'like' }, { ok: true, liked: true, changed: true, count: 3, title: 'Hello (Official Video)' }), /Liked "Hello".*3 liked songs/);
    assert.match(formatLikeReply({ kind: 'like' }, { ok: true, liked: true, changed: false, count: 3, title: 'Hello' }), /already in your liked songs/);
    assert.match(formatLikeReply({ kind: 'unlike' }, { ok: true, liked: false, changed: false, count: 2, title: 'Hello' }), /was not in your liked songs/);
  });
});

describe('random and artist queues', () => {
  const library = [
    { title: 'Hello', artist: 'Adele' },
    { title: 'Hello', artist: 'Adele' },
    { title: 'Skyfall', artist: 'Adele' },
    { title: 'Resonance', artist: 'HOME' },
  ];
  it('parses counts and artists, and leaves the shuffle toggle alone', () => {
    assert.deepEqual(parseRandomQueueRequest('play a random song'), { count: 1 });
    assert.deepEqual(parseRandomQueueRequest('play twenty random songs by adele'), { count: 20, artist: 'adele' });
    assert.deepEqual(parseRandomQueueRequest('shuffle my library'), { count: 10 });
    assert.equal(parseRandomQueueRequest('shuffle the queue'), null);
    assert.equal(parseRandomQueueRequest('play a random fact'), null);
    assert.equal(parseRandomQueueRequest('play hello'), null);
  });
  it('builds a deduped artist-only queue and says when it is short', () => {
    const queue = buildRandomQueue(library, 20, 'adele', () => 0.5);
    assert.equal(queue.length, 2);
    assert.ok(queue.every((t) => t.artist === 'Adele'));
    assert.match(formatRandomQueueReply({ count: 20, artist: 'adele' }, queue, 2), /all the 2 I have by Adele/);
    assert.match(formatRandomQueueReply({ count: 10, artist: 'nobody' }, [], 0), /no songs by nobody/);
  });
});

describe('through the voice dispatcher', () => {
  function agent() {
    const calls: string[] = [];
    let liked = false;
    const ctx: any = {
      switchView: () => {},
      announce: (t: string) => calls.push(`announce:${t}`),
      getCurrentTrack: () => ({
        title: 'Hello (Official Video)', artist: 'Adele', genre: 'Pop',
        positionSec: 80, durationSec: 295, state: 'playing', liked,
      }),
      getMusicVolume: () => 40,
      getMusicMuted: () => false,
      setCurrentTrackLiked: (want: boolean) => {
        const changed = liked !== want;
        liked = want;
        calls.push(`liked:${want}`);
        return { ok: true, liked, changed, count: liked ? 1 : 0, title: 'Hello (Official Video)' };
      },
      getLikedCount: () => (liked ? 1 : 0),
      getMusicLibrary: () => [
        { title: 'Hello', artist: 'Adele' },
        { title: 'Skyfall', artist: 'Adele' },
        { title: 'Resonance', artist: 'HOME' },
      ],
      playTracks: async (tracks: any[]) => { calls.push(`play:${tracks.length}`); return { ok: true, count: tracks.length }; },
      searchMusic: async (q: string) => { calls.push(`search:${q}`); return true; },
    };
    return { a: new JarvisVoiceAgent(ctx), calls };
  }

  it('answers playback questions and likes/unlikes with undoable receipts', async () => {
    const { a, calls } = agent();
    assert.match((await a.processVoiceInput('how far into this song are we?')).speechReply, /1 minute and 20 seconds into "Hello"/);
    assert.match((await a.processVoiceInput("what's the volume?")).speechReply, /40 percent/);
    assert.match((await a.processVoiceInput('is this song liked?')).speechReply, /^No, sir/);
    assert.match((await a.processVoiceInput('like this song')).speechReply, /Liked "Hello"/);
    assert.match((await a.processVoiceInput('how many liked songs do I have?')).speechReply, /1 liked song/);
    assert.match((await a.processVoiceInput('add this song to my favorites')).speechReply, /already in your liked songs/);
    assert.match((await a.processVoiceInput('unlike this song')).speechReply, /Removed "Hello"/);
    assert.deepEqual(calls.filter((c) => c.startsWith('liked:')), ['liked:true', 'liked:true', 'liked:false']);
    a.dispose();
  });

  it('queues random artist songs instead of searching for them', async () => {
    const { a, calls } = agent();
    const res = await a.processVoiceInput('play two random songs by Adele');
    assert.equal(res.actionName, 'random_queue');
    assert.match(res.speechReply, /2 random songs by Adele/);
    assert.deepEqual(calls, ['play:2']);
    a.dispose();
  });

  it('lists named timers and a named cancel touches only that timer', async () => {
    const { a } = agent();
    assert.match((await a.processVoiceInput('set a laundry timer for 30 minutes')).speechReply, /Timer set for 30 minutes for the laundry/);
    assert.match((await a.processVoiceInput('set a timer for twenty-five minutes for the pasta')).speechReply, /for the pasta/);
    assert.match((await a.processVoiceInput('list my timers')).speechReply, /laundry timer.*pasta timer|pasta timer.*laundry timer/);
    const miss = await a.processVoiceInput('cancel the oven timer');
    assert.match(miss.speechReply, /no oven timer running.*cancelled nothing/);
    assert.match((await a.processVoiceInput('list my timers')).speechReply, /2 timers/);
    assert.match((await a.processVoiceInput('cancel the laundry timer')).speechReply, /Cancelled the laundry timer/);
    assert.match((await a.processVoiceInput('list my timers')).speechReply, /pasta timer/);
    a.dispose();
  });
});
