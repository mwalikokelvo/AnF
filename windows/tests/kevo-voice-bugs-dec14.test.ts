import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent, parseDuration } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { parsePlaylistRequest } from '../src/workspace/jarvis/voice/kevo-playlist';
import { cancelSleepTimer, getSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';

// Five voice bugs found by Test Writer (COORDINATION.md, Needs attention,
// Test Writer Dec 13 early and Dec 13 AM), fixed Dec 13 late. (Grok, Bug Fix)

type Playlist = { id: string; name: string; count: number };

function makeAgent(lists: Playlist[] = [], extra: Record<string, unknown> = {}) {
  const played: string[] = [];
  const reminders: Array<{ message: string; at: number }> = [];
  const agent = new JarvisVoiceAgent({
    switchView: () => {},
    announce: () => {},
    searchMusic: async () => true,
    listPlaylists: () => lists,
    playPlaylist: async (name: string) => {
      played.push(name);
      const hit = lists.find((p) => p.name.toLowerCase() === name.toLowerCase());
      return hit ? { ok: true, name: hit.name, count: hit.count } : { ok: false, name, reason: 'not-found' };
    },
    createReminder: async (message: string, at: number) => { reminders.push({ message, at }); return { ok: true }; },
    ...extra,
  } as any);
  return { agent, played, reminders };
}

describe('bug 1: "play my playlist" names no playlist', () => {
  it('does not look for a playlist called "my", "the" or "a"', () => {
    for (const said of ['play my playlist', 'play the playlist', 'play a playlist']) {
      const req = parsePlaylistRequest(said);
      assert.ok(!req || req.kind !== 'play' || !/^(?:my|the|a)$/.test(req.name), `${said} -> ${JSON.stringify(req)}`);
    }
  });

  it('plays the only playlist there is', async () => {
    const { agent, played } = makeAgent([{ id: 'p1', name: 'Chill', count: 2 }]);
    const r = await agent.processVoiceInput('play my playlist');
    assert.equal(r.actionName, 'playlist_play');
    assert.deepEqual(played, ['Chill']);
    assert.match(r.speechReply ?? '', /Playing playlist "Chill"/);
  });

  it('asks which one when there are several, and plays nothing', async () => {
    const { agent, played } = makeAgent([{ id: 'p1', name: 'Chill', count: 2 }, { id: 'p2', name: 'Workout', count: 3 }]);
    for (const said of ['play my playlist', 'play the playlist', 'play a playlist']) {
      const r = await agent.processVoiceInput(said);
      assert.equal(r.actionName, 'playlist_play', said);
      assert.match(r.speechReply ?? '', /Chill/);
      assert.match(r.speechReply ?? '', /Workout/);
      assert.match(r.speechReply ?? '', /which/i);
    }
    assert.deepEqual(played, []);
  });

  it('says there are no playlists when there are none', async () => {
    const { agent, played } = makeAgent([]);
    const r = await agent.processVoiceInput('play my playlist');
    assert.equal(r.actionName, 'playlist_play');
    assert.match(r.speechReply ?? '', /don't have any playlists/);
    assert.deepEqual(played, []);
  });

  it('still plays a named playlist, and "play playlist" alone is unchanged', async () => {
    const { agent, played } = makeAgent([{ id: 'p1', name: 'Chill', count: 2 }, { id: 'p2', name: 'Workout', count: 3 }]);
    assert.equal((await agent.processVoiceInput('play my Chill playlist')).actionName, 'playlist_play');
    assert.equal((await agent.processVoiceInput('play playlist Workout')).actionName, 'playlist_play');
    assert.deepEqual(played, ['chill', 'workout']);
    assert.equal(parsePlaylistRequest('play playlist'), null);
    assert.equal((await agent.processVoiceInput('play Hello')).actionName, 'search_play_music');
  });
});

describe('bug 2: "remind me in an hour" is a reminder', () => {
  it('creates a reminder, not a timer, when no message is said', async () => {
    for (const said of ['remind me in an hour', 'remind me in 30 minutes', 'remind me in two hours']) {
      const { agent, reminders } = makeAgent();
      const before = Date.now();
      const r = await agent.processVoiceInput(said);
      assert.equal(r.actionName, 'create_reminder', said);
      assert.match(r.speechReply ?? '', /^I will remind you in /);
      assert.equal(reminders.length, 1, said);
      assert.ok(reminders[0].message.trim().length > 0);
      assert.ok(reminders[0].at > before);
      await agent.processVoiceInput('cancel the timer');
    }
  });

  it('keeps "remind me in an hour to stretch" a reminder with its message', async () => {
    const { agent, reminders } = makeAgent();
    const r = await agent.processVoiceInput('remind me in an hour to stretch');
    assert.equal(r.actionName, 'create_reminder');
    assert.deepEqual(reminders.map((x) => x.message), ['stretch']);
    await agent.processVoiceInput('cancel the timer');
  });

  it('still sets a plain timer', async () => {
    const { agent, reminders } = makeAgent();
    const r = await agent.processVoiceInput('set a timer for 10 minutes');
    assert.equal(r.actionName, 'timer_set');
    assert.equal(reminders.length, 0);
    await agent.processVoiceInput('cancel the timer');
  });
});

describe('bug 3: "stop the timer in 30 minutes" does not cancel now', () => {
  it('leaves the running timer alone and says so', async () => {
    const { agent } = makeAgent();
    await agent.processVoiceInput('set a timer for 2 hours');
    for (const said of ['stop the timer in 30 minutes', 'cancel the timer in an hour', 'stop the timer after 10 minutes']) {
      const r = await agent.processVoiceInput(said);
      assert.notEqual(r.actionName, 'timer_cancel', said);
      assert.doesNotMatch(r.speechReply ?? '', /Cancelled/);
      assert.match(r.speechReply ?? '', /still running/);
    }
    const left = await agent.processVoiceInput('how much time is left on the timer');
    assert.doesNotMatch(left.speechReply ?? '', /no timer/i);
    const cancel = await agent.processVoiceInput('cancel the timer');
    assert.equal(cancel.speechReply, 'Cancelled the timer.');
  });

  it('still cancels a plain "stop the timer" and "cancel the 5 minute timer"', async () => {
    const { agent } = makeAgent();
    await agent.processVoiceInput('set a timer for 10 minutes');
    assert.equal((await agent.processVoiceInput('stop the timer')).speechReply, 'Cancelled the timer.');
    await agent.processVoiceInput('set a timer for 5 minutes');
    assert.equal((await agent.processVoiceInput('cancel the 5 minute timer')).speechReply, 'Cancelled the timer.');
  });
});

describe('bug 4: a timer longer than the 24-hour limit says the maximum', () => {
  it('says timers can be up to 24 hours instead of "For how long?"', async () => {
    assert.equal(parseDuration('timer for 200 hours'), null);
    const { agent } = makeAgent();
    for (const said of ['timer for 200 hours', 'set a timer for 200 hours', 'set a timer for 25 hours']) {
      const r = await agent.processVoiceInput(said);
      assert.equal(r.actionName, 'timer_too_long', said);
      assert.match(r.speechReply ?? '', /24 hours/);
      assert.doesNotMatch(r.speechReply ?? '', /For how long/);
    }
  });

  it('still asks "For how long?" when no length is said, and sets 24 hours', async () => {
    const { agent } = makeAgent();
    assert.match((await agent.processVoiceInput('set a timer')).speechReply ?? '', /For how long/);
    const r = await agent.processVoiceInput('timer for 24 hours');
    assert.equal(r.actionName, 'timer_set');
    await agent.processVoiceInput('cancel the timer');
  });
});

describe('bug 5: goodnight carries on when the player throws', () => {
  afterEach(() => { cancelSleepTimer(); });

  it('replies and still sets the sleep timer when playTracks throws', async () => {
    const { agent } = makeAgent([], {
      setMusicVolume: () => 20,
      getMusicLibrary: () => Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, title: `Song ${i}`, artist: 'A', genre: 'ambient', tags: ['ambient'] })),
      playTracks: async () => { throw new Error('player failed'); },
    });
    const r = await agent.processVoiceInput('goodnight');
    assert.equal(r.actionName, 'goodnight');
    assert.match(r.speechReply ?? '', /Volume lowered/);
    assert.match(r.speechReply ?? '', /no calm mix could start/);
    assert.match(r.speechReply ?? '', /30-minute sleep timer/);
    assert.ok(getSleepTimer(), 'sleep timer should be running');
  });
});
