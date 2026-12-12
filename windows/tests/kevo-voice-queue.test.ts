import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseQueueRequest,
  addToQueue,
  upcomingIds,
  clearQueue,
  formatUpcomingReply,
  formatQueueAddReply,
  formatClearReply,
  findQueueTrack,
} from '../src/workspace/jarvis/voice/kevo-queue';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('parseQueueRequest', () => {
  it('hears adds, "play X next", what is next and clear', () => {
    assert.deepEqual(parseQueueRequest('add Hello to the queue'), { kind: 'add', query: 'hello', next: false });
    assert.deepEqual(parseQueueRequest('Kevo, queue up Rolling in the Deep please.'), { kind: 'add', query: 'rolling in the deep', next: false });
    assert.deepEqual(parseQueueRequest('play Hello next'), { kind: 'add', query: 'hello', next: true });
    assert.deepEqual(parseQueueRequest('add Hello to the queue next'), { kind: 'add', query: 'hello', next: true });
    assert.deepEqual(parseQueueRequest('add this song to the queue'), { kind: 'add-current' });
    assert.deepEqual(parseQueueRequest("what's next?"), { kind: 'upcoming', list: false });
    assert.deepEqual(parseQueueRequest("what's up next in the queue"), { kind: 'upcoming', list: false });
    assert.deepEqual(parseQueueRequest('what is playing after this'), { kind: 'upcoming', list: false });
    assert.deepEqual(parseQueueRequest("what's in my queue"), { kind: 'upcoming', list: true });
    assert.deepEqual(parseQueueRequest('clear the queue.'), { kind: 'clear' });
  });
  it('leaves shopping lists, playlists and plain playback alone', () => {
    assert.equal(parseQueueRequest('add milk to my shopping list'), null);
    assert.equal(parseQueueRequest('add Hello to playlist Chill'), null);
    assert.equal(parseQueueRequest('play next'), null);
    assert.equal(parseQueueRequest('next track'), null);
    assert.equal(parseQueueRequest("what's next on my calendar"), null);
    assert.equal(parseQueueRequest('clear my shopping list'), null);
  });
});

describe('queue arithmetic (Music Hub)', () => {
  const q = ['a', 'b', 'c', 'd'];
  it('adds a new track at the end', () => {
    assert.deepEqual(addToQueue(q, 'b', 'e', false), { ids: ['a', 'b', 'c', 'd', 'e'], outcome: 'added' });
  });
  it('"play next" puts it straight after the current track, moving it if queued later', () => {
    assert.deepEqual(addToQueue(q, 'b', 'e', true), { ids: ['a', 'b', 'e', 'c', 'd'], outcome: 'added' });
    assert.deepEqual(addToQueue(q, 'b', 'd', true), { ids: ['a', 'b', 'd', 'c'], outcome: 'moved' });
  });
  it('a track still waiting is not duplicated; one already played goes to the end', () => {
    assert.deepEqual(addToQueue(q, 'b', 'c', false), { ids: q, outcome: 'already-queued' });
    assert.deepEqual(addToQueue(q, 'b', 'a', false), { ids: ['b', 'c', 'd', 'a'], outcome: 'moved' });
  });
  it('never moves the current track', () => {
    assert.deepEqual(addToQueue(q, 'b', 'b', true), { ids: q, outcome: 'playing' });
  });
  it('with nothing loaded, "play next" puts it first', () => {
    assert.deepEqual(addToQueue(q, undefined, 'e', true).ids, ['e', 'a', 'b', 'c', 'd']);
  });
  it('upcoming is what follows the current track', () => {
    assert.deepEqual(upcomingIds(q, 'b'), ['c', 'd']);
    assert.deepEqual(upcomingIds(q, 'd'), []);
    assert.deepEqual(upcomingIds(q, undefined), q);
  });
  it('clear keeps only the current track', () => {
    assert.deepEqual(clearQueue(q, 'b'), { ids: ['b'], removed: 3 });
    assert.deepEqual(clearQueue(q, undefined), { ids: [], removed: 4 });
    assert.deepEqual(clearQueue(['b'], 'b'), { ids: ['b'], removed: 0 });
  });
});

describe('findQueueTrack', () => {
  const lib = [
    { id: '1', title: 'Hello', artist: 'Adele' },
    { id: '2', title: 'Hello', artist: 'Lionel Richie' },
    { id: '3', title: 'Skyfall', artist: 'Adele' },
  ];
  it('matches a title, or "title by artist"', () => {
    assert.equal(findQueueTrack('skyfall', lib)?.id, '3');
    assert.equal(findQueueTrack('hello by lionel richie', lib)?.id, '2');
    assert.equal(findQueueTrack('hello by nobody', lib), undefined);
  });
});

describe('queue replies', () => {
  it('names the next track, or a short list with the total', () => {
    const up = [{ title: 'Hello', artist: 'Adele' }, { title: 'Skyfall' }, { title: 'Easy on Me', artist: 'Adele' }];
    assert.equal(formatUpcomingReply(up, 5, false), 'Up next: "Hello" by Adele, sir.');
    assert.equal(formatUpcomingReply(up, 5, true), '5 tracks in the queue, sir: "Hello" by Adele, "Skyfall", "Easy on Me" by Adele, and 2 more.');
    assert.equal(formatUpcomingReply([], 0, false), 'Nothing is queued after this, sir.');
  });
  it('says the real outcome of an add', () => {
    assert.match(formatQueueAddReply('hello', false, { ok: true, track: 'Hello', outcome: 'already-queued', playing: true }), /already in the queue/);
    assert.match(formatQueueAddReply('hello', true, { ok: true, track: 'Hello', outcome: 'added', playing: true }), /"Hello" will play next/);
    assert.match(formatQueueAddReply('hello', false, { ok: true, track: 'Hello', outcome: 'added', playing: false }), /Nothing is playing yet/);
    assert.match(formatQueueAddReply('zzz', false, { ok: false, reason: 'not-found' }), /could not find "zzz"/);
    assert.match(formatQueueAddReply('x', false, { ok: false, reason: 'preview-only', track: 'X' }), /preview clip/);
    assert.equal(formatClearReply(0), 'The queue is already empty, sir.');
  });
});

describe('Kevo voice queue (dispatcher)', () => {
  function agent(extra: Record<string, unknown> = {}) {
    const calls: string[] = [];
    const a = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Skyfall', artist: 'Adele' }),
      addTrackToPlaylist: async (t: string, p: string) => { calls.push(`playlist:${t}->${p}`); return { ok: true, name: p, track: t, count: 1 }; },
      searchMusic: async (q: string) => { calls.push(`search:${q}`); return true; },
      queueTrack: async (q: string, next: boolean) => { calls.push(`queue:${q}:${next}`); return { ok: true, track: 'Hello', outcome: 'added', playing: true }; },
      getUpcoming: () => ({ tracks: [{ title: 'Hello', artist: 'Adele' }], total: 1 }),
      clearQueue: () => { calls.push('clear'); return 2; },
      ...extra,
    } as any);
    return { a, calls };
  }

  it('"add Hello to the queue" queues it instead of making a playlist called "queue"', async () => {
    const { a, calls } = agent();
    const res = await a.processVoiceInput('add Hello to the queue');
    assert.equal(res.actionName, 'music_queue_add');
    assert.deepEqual(calls, ['queue:hello:false']);
    assert.match(res.speechReply, /Added "Hello" to the queue/);
  });
  it('"add this song to the queue" does not save to a playlist named "the queue"', async () => {
    const { a, calls } = agent();
    const res = await a.processVoiceInput('add this song to the queue');
    assert.equal(res.actionName, 'music_queue_add');
    assert.deepEqual(calls, []);
    assert.match(res.speechReply, /"Skyfall" is playing now/);
  });
  it('"play Hello next" queues it next instead of searching for "Hello next"', async () => {
    const { a, calls } = agent();
    const res = await a.processVoiceInput('play Hello next');
    assert.deepEqual(calls, ['queue:hello:true']);
    assert.match(res.speechReply, /will play next/);
  });
  it("answers \"what's next\" and clears the queue", async () => {
    const { a, calls } = agent();
    assert.equal((await a.processVoiceInput("what's next")).speechReply, 'Up next: "Hello" by Adele, sir.');
    const cleared = await a.processVoiceInput('clear the queue');
    assert.deepEqual(calls, ['clear']);
    assert.match(cleared.speechReply, /Cleared 2 tracks/);
  });
  it('says so when the Music Hub is not there', async () => {
    const { a } = agent({ queueTrack: undefined, getUpcoming: undefined, clearQueue: undefined });
    for (const said of ['add Hello to the queue', "what's next", 'clear the queue']) {
      const res = await a.processVoiceInput(said);
      assert.equal(res.status, 'failure');
      assert.match(res.speechReply, /needs the Music Hub/);
    }
  });
  it('still adds to a real playlist and still plays a song', async () => {
    const { a, calls } = agent();
    await a.processVoiceInput('add Hello to playlist Chill');
    await a.processVoiceInput('play Hello');
    assert.deepEqual(calls, ['playlist:hello->chill', 'search:Hello']);
  });
});

describe('queue reaches the app (main.ts voice context)', () => {
  const src = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
  const start = src.indexOf('const jarvisActionContext');
  const ctx = src.slice(start, src.indexOf('\n};', start));
  it('passes the Music Hub queue functions to the voice agent', () => {
    assert.match(ctx, /queueTrack:async \(query,next\)=>musicHub\.queueTrack\(query,next\)/);
    assert.match(ctx, /getUpcoming:\(limit\)=>musicHub\.getUpcoming\(limit\)/);
    assert.match(ctx, /clearQueue:\(\)=>musicHub\.clearQueue\(\)/);
  });
});
