import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseMoodRequest, buildMoodQueue, formatMoodQueueReply, seededShuffle, MOOD_QUEUE_LIMIT, type Mood } from '../src/workspace/jarvis/voice/kevo-dj';
import { JarvisVoiceAgent, splitRequests, type JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';
import type { TrackMeta } from '../src/workspace/jarvis/voice/kevo-recommend';

const LIBRARY: TrackMeta[] = [
  { title: 'Midnight City', artist: 'M83', album: 'Hurry Up', genre: 'Electronic' },
  { title: 'Weightless', artist: 'Marconi Union', album: 'Weightless', genre: 'Ambient' },
  { title: 'Clair de Lune', artist: 'Debussy', album: 'Suite bergamasque', genre: 'Classical' },
  { title: 'Blue in Green', artist: 'Miles Davis', album: 'Kind of Blue', genre: 'Jazz' },
  { title: 'Uptown Funk', artist: 'Mark Ronson', album: 'Uptown Special', genre: 'Funk' },
  { title: 'Eye of the Tiger', artist: 'Survivor', album: 'Eye of the Tiger', genre: 'Rock' },
  { title: 'Lo-Fi Study Beats', artist: 'Chillhop', album: 'Beats', genre: 'Lo-Fi' },
  { title: 'Safari', artist: 'Sauti Sol', album: 'Live', genre: 'Afrobeats' },
  { title: 'Untitled Track', artist: 'Unknown', album: 'Demos' },
];

describe('Kevo: DJ / mood queue by voice', () => {
  it('parses mood requests in all six moods', () => {
    assert.equal(parseMoodRequest('play something upbeat'), 'upbeat');
    assert.equal(parseMoodRequest('play a chill mix'), 'chill');
    assert.equal(parseMoodRequest('play some focus music'), 'focus');
    assert.equal(parseMoodRequest('dj for my workout'), 'workout');
    assert.equal(parseMoodRequest('dj something for my workout'), 'workout');
    assert.equal(parseMoodRequest('play something for my workout'), 'workout');
    assert.equal(parseMoodRequest('play something to sleep to'), 'sleep');
    assert.equal(parseMoodRequest('play a party mix'), 'party');
    assert.equal(parseMoodRequest('put on some relaxing music'), 'chill');
    assert.equal(parseMoodRequest('play something energetic'), 'upbeat');
    assert.equal(parseMoodRequest('play some study music'), 'focus');
    assert.equal(parseMoodRequest('play a bedtime mix'), 'sleep');
    assert.equal(parseMoodRequest('kevo, play something chill please'), 'chill');
  });

  it('does not mistake other requests for mood requests', () => {
    assert.equal(parseMoodRequest('play something like this'), null);
    assert.equal(parseMoodRequest('play music'), null);
    assert.equal(parseMoodRequest('play hello'), null);
    assert.equal(parseMoodRequest('play something'), null);
    assert.equal(parseMoodRequest('dj'), null);
    assert.equal(parseMoodRequest('what is the mood'), null);
    assert.equal(parseMoodRequest('play a jazz radio station'), null);
  });

  it('builds a genre-matched queue first, capped at the limit', () => {
    const chill = buildMoodQueue('chill', LIBRARY);
    assert.equal(chill.fromMetadata, true);
    assert.ok(chill.queue.length >= 2);
    assert.ok(chill.queue.length <= MOOD_QUEUE_LIMIT);
    assert.ok(chill.queue.some((t) => t.title === 'Blue in Green'));
    assert.ok(chill.queue.some((t) => t.title === 'Weightless'));
    const party = buildMoodQueue('party', LIBRARY);
    assert.equal(party.fromMetadata, true);
    assert.ok(party.queue.some((t) => t.title === 'Safari'));
    const sleep = buildMoodQueue('sleep', LIBRARY);
    assert.equal(sleep.fromMetadata, true);
    assert.ok(sleep.queue.some((t) => t.title === 'Clair de Lune'));
  });

  it('falls back to a deterministic shuffle when no genre matches, and says so', () => {
    const noTags: TrackMeta[] = [
      { title: 'One', artist: 'A' },
      { title: 'Two', artist: 'B' },
      { title: 'Three', artist: 'C' },
    ];
    const first = buildMoodQueue('focus', noTags);
    const second = buildMoodQueue('focus', noTags);
    assert.equal(first.fromMetadata, false);
    assert.deepEqual(first.queue, second.queue);
    assert.equal(first.queue.length, 3);
    assert.ok(formatMoodQueueReply('focus', first).includes('no genre tags for focus, so I shuffled your library instead'));
  });

  it('seeded shuffle is stable and a real shuffle', () => {
    const a = seededShuffle(LIBRARY, 'chill|seed');
    const b = seededShuffle(LIBRARY, 'chill|seed');
    const c = seededShuffle(LIBRARY, 'party|seed');
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
    assert.deepEqual([...a.map((t) => t.title)].sort(), [...LIBRARY.map((t) => t.title)].sort());
  });

  it('empty library queues nothing and says so honestly', () => {
    const built = buildMoodQueue('upbeat', []);
    assert.deepEqual(built.queue, []);
    assert.equal(built.fromMetadata, false);
    assert.ok(formatMoodQueueReply('upbeat', built).includes('library is empty'));
  });

  it('formats a matched mood reply without the shuffle note', () => {
    const built = buildMoodQueue('upbeat', LIBRARY);
    const reply = formatMoodQueueReply('upbeat', built);
    assert.ok(reply.startsWith("Here's a upbeat mix, sir:"));
    assert.ok(!reply.includes('shuffled your library'));
  });

  it('plays a mood queue through the dispatcher', async () => {
    const played: TrackMeta[][] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getMusicLibrary: () => LIBRARY,
      playTracks: async (tracks) => {
        played.push(tracks);
        return { ok: true, count: tracks.length };
      },
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('play something upbeat');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'dj_mood_queue');
    assert.equal(res.status, 'success');
    assert.equal(played.length, 1);
    assert.ok(played[0].length > 0);
    assert.ok(res.speechReply.includes('upbeat mix'));
  });

  it('dispatcher refuses a mood queue honestly when the hub is missing', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, getMusicLibrary: () => LIBRARY } as JarvisActionContext);
    const res = await agent.processVoiceInput('play a chill mix');
    assert.equal(res.actionName, 'dj_mood_queue');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Music Hub'));
  });

  it('dispatcher refuses a mood queue honestly when the library is empty', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getMusicLibrary: () => [],
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    const res = await agent.processVoiceInput('DJ for my workout');
    assert.equal(res.actionName, 'dj_mood_queue');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('library is empty'));
  });

  it('executes dj_mood_queue via executeKevoAction', async () => {
    const played: TrackMeta[][] = [];
    const result = await executeKevoAction('dj_mood_queue', { mood: 'chill' }, {
      switchView: () => {},
      getMusicLibrary: () => LIBRARY,
      playTracks: async (tracks) => {
        played.push(tracks);
        return { ok: true, count: tracks.length };
      },
    } as JarvisActionContext);
    assert.equal(result.handled, true);
    assert.equal(result.actionName, 'dj_mood_queue');
    assert.equal(result.status, 'success');
    assert.equal(played.length, 1);
    assert.ok(result.speechReply.includes('chill mix'));

    const bad = await executeKevoAction('dj_mood_queue', { mood: 'moody' }, {
      switchView: () => {},
      getMusicLibrary: () => LIBRARY,
      playTracks: async () => ({ ok: true, count: 0 }),
    } as JarvisActionContext);
    assert.equal(bad.status, 'failure');
    assert.equal(bad.reason, 'INVALID_ARGUMENT');
  });

  it('chaining splits a mood request from a following command', () => {
    assert.deepEqual(splitRequests('play something upbeat and tell me the time'), ['play something upbeat', 'tell me the time']);
    assert.deepEqual(splitRequests('play music and dj for my workout'), ['play music', 'dj for my workout']);
  });
});
