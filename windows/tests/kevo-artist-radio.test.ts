import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArtistRadioQueue,
  formatArtistRadioReply,
  isArtistRadioRequest,
  ARTIST_RADIO_LIMIT,
} from '../src/workspace/jarvis/voice/kevo-artist-radio';
import { JarvisVoiceAgent, splitRequests, type JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import type { TrackMeta } from '../src/workspace/jarvis/voice/kevo-recommend';

const SEED: TrackMeta = { title: 'Safari', artist: 'Sauti Sol', album: 'Live', genre: 'Afrobeats' };

const LIBRARY: TrackMeta[] = [
  { title: 'Sura Yako', artist: 'Sauti Sol', album: 'Live', genre: 'Afrobeats' },
  { title: 'Kuliko Jana', artist: 'Sauti Sol', album: 'Greatest', genre: 'Benga' },
  { title: 'Yebo', artist: 'Bien', album: 'Alusa', genre: 'Afrobeats' },
  { title: 'Interlude', artist: 'Other', album: 'Live', genre: 'Spoken' },
  { title: 'Blue in Green', artist: 'Miles Davis', album: 'Kind of Blue', genre: 'Jazz' },
  { title: 'Clair de Lune', artist: 'Debussy', album: 'Suite bergamasque', genre: 'Classical' },
  SEED,
];

describe('Kevo: local artist radio by voice', () => {
  it('parses radio phrasings', () => {
    for (const said of [
      'play radio like this',
      'play radio like this song',
      'play a radio based on this track',
      'start a radio',
      'start radio like this',
      'artist radio',
      'play artist radio',
      'start artist radio',
      'radio like this',
      'make a radio from this song',
      'kevo, play radio like this please',
      'can you start a radio?',
    ]) {
      assert.equal(isArtistRadioRequest(said), true, said);
    }
  });

  it('does not mistake other requests for radio requests', () => {
    for (const said of [
      'play something like this',
      'play a jazz radio',
      'play a jazz radio station',
      'find a jazz radio station',
      'start a radio station',
      'play radio stations',
      'play music',
      'play something upbeat',
      'radio like adele',
      'play radio',
      'start radio station',
    ]) {
      assert.equal(isArtistRadioRequest(said), false, said);
    }
  });

  it('builds a queue with same-artist first, then genre, then album, seed excluded', () => {
    const built = buildArtistRadioQueue(SEED, LIBRARY);
    assert.equal(built.fromMetadata, true);
    assert.equal(built.similarCount, 4);
    assert.equal(built.queue.length, 6);
    assert.ok(!built.queue.some((t) => t.title === 'Safari'));
    assert.equal(built.queue[0].title, 'Sura Yako');
    assert.equal(built.queue[1].title, 'Kuliko Jana');
    assert.equal(built.queue[2].title, 'Yebo');
    assert.equal(built.queue[3].title, 'Interlude');
  });

  it('caps the queue at the limit and is deterministic', () => {
    const big: TrackMeta[] = Array.from({ length: 30 }, (_, i) => ({
      title: `Track ${i + 1}`,
      artist: i < 3 ? 'Sauti Sol' : `Artist ${i}`,
      genre: i % 2 === 0 ? 'Afrobeats' : 'Jazz',
    }));
    const first = buildArtistRadioQueue(SEED, big);
    const second = buildArtistRadioQueue(SEED, big);
    assert.equal(first.queue.length, ARTIST_RADIO_LIMIT);
    assert.deepEqual(
      first.queue.map((t) => t.title),
      second.queue.map((t) => t.title),
    );
    assert.ok(!first.queue.some((t) => t.title === 'Safari'));
  });

  it('reports how much of the queue actually matched', () => {
    const built = buildArtistRadioQueue(SEED, LIBRARY);
    const reply = formatArtistRadioReply(SEED, built);
    assert.match(reply, /Starting radio based on Safari by Sauti Sol, sir: 6 tracks queued\./);
    assert.match(reply, /4 of them closely match; the rest fill out the queue\./);
  });

  it('falls back to an honest shuffle when nothing matches', () => {
    const stranger: TrackMeta = { title: 'Unknown Song', artist: 'Nobody', genre: 'Noisecore' };
    const built = buildArtistRadioQueue(stranger, LIBRARY);
    assert.equal(built.fromMetadata, false);
    assert.equal(built.similarCount, 0);
    assert.equal(built.queue.length, LIBRARY.length);
    const reply = formatArtistRadioReply(stranger, built);
    assert.match(reply, /Nothing in your library closely matches it, so I shuffled your library instead\./);
  });

  it('says the whole queue matched when it did, and refuses an empty library', () => {
    const sameArtist: TrackMeta[] = [
      SEED,
      { title: 'A', artist: 'Sauti Sol', genre: 'Afrobeats' },
      { title: 'B', artist: 'Sauti Sol', genre: 'Afrobeats' },
    ];
    const built = buildArtistRadioQueue(SEED, sameArtist);
    const reply = formatArtistRadioReply(SEED, built);
    assert.match(reply, /Starting radio based on Safari by Sauti Sol, sir: 2 tracks queued\./);
    assert.ok(!reply.includes('closely match') && !reply.includes('shuffled'));

    const empty = buildArtistRadioQueue(SEED, []);
    assert.deepEqual(empty.queue, []);
    assert.match(formatArtistRadioReply(SEED, empty), /library is empty/);
    assert.deepEqual(buildArtistRadioQueue(null, LIBRARY).queue, []);
  });

  it('plays a radio queue through the dispatcher', async () => {
    const played: TrackMeta[][] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => SEED,
      getMusicLibrary: () => LIBRARY,
      playTracks: async (tracks) => {
        played.push(tracks);
        return { ok: true, count: tracks.length };
      },
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('play radio like this');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'artist_radio');
    assert.equal(res.status, 'success');
    assert.equal(played.length, 1);
    assert.equal(played[0].length, 6);
    assert.equal(played[0][0].title, 'Sura Yako');
    assert.match(res.speechReply, /Starting radio based on Safari by Sauti Sol/);
    assert.equal(res.data?.similarCount, 4);
  });

  it('dispatcher refuses a radio queue honestly when nothing is playing', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => null,
      getMusicLibrary: () => LIBRARY,
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('artist radio');
    assert.equal(res.actionName, 'artist_radio');
    assert.equal(res.status, 'failure');
    assert.match(res.speechReply, /Nothing is playing to base a radio queue on/);
  });

  it('dispatcher refuses a radio queue honestly when the hub is missing', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => SEED,
      getMusicLibrary: () => LIBRARY,
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('start a radio');
    assert.equal(res.actionName, 'artist_radio');
    assert.equal(res.status, 'failure');
    assert.match(res.speechReply, /Music Hub/);
  });

  it('dispatcher refuses a radio queue honestly when the library is empty', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => SEED,
      getMusicLibrary: () => [],
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('play radio like this song');
    assert.equal(res.actionName, 'artist_radio');
    assert.equal(res.status, 'failure');
    assert.match(res.speechReply, /library is empty/);
  });

  it('executes artist_radio via executeKevoAction', async () => {
    assert.ok(getActionByName('artist_radio'));
    const played: TrackMeta[][] = [];
    const result = await executeKevoAction('artist_radio', {}, {
      switchView: () => {},
      getCurrentTrack: () => SEED,
      getMusicLibrary: () => LIBRARY,
      playTracks: async (tracks) => {
        played.push(tracks);
        return { ok: true, count: tracks.length };
      },
    } as JarvisActionContext);
    assert.equal(result.handled, true);
    assert.equal(result.actionName, 'artist_radio');
    assert.equal(result.status, 'success');
    assert.equal(played.length, 1);
    assert.match(result.speechReply, /Starting radio based on Safari/);

    const silent = await executeKevoAction('artist_radio', {}, {
      switchView: () => {},
      getCurrentTrack: () => null,
      getMusicLibrary: () => LIBRARY,
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    assert.equal(silent.status, 'failure');
    assert.match(silent.speechReply, /Nothing is playing/);
  });

  it('chaining splits a radio request from a following command', () => {
    assert.deepEqual(splitRequests('tell me the time and play artist radio'), ['tell me the time', 'play artist radio']);
    assert.deepEqual(splitRequests('play radio like this and tell me the time'), ['play radio like this', 'tell me the time']);
  });
});
