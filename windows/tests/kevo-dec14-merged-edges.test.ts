import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { parseConversionRequest, spokenNumber } from '../src/workspace/jarvis/voice/kevo-unit-convert';
import { isBareWhatsNext, nextReminder } from '../src/workspace/jarvis/voice/kevo-queue';
import { fetchYouTubeTitle, syncYouTubeVolume, youTubePlayerStateOf, youTubeTrackMetadata } from '../src/workspace/youtube-lane';
import { cancelSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';
import { parseNoteInsert, insertAfterLine, matchNotes } from '../src/workspace/jarvis/voice/kevo-note-insert';

// Edge tests for what landed on staging after the Test Writer's Dec 13 late run:
// Bug Fix 675c1c40 (five voice bugs), Gap Recovery c44f01df (what's next, spoken
// conversion), Bug Fix fdeb84fb (YouTube embed in Music Hub) and Gap Recovery
// 6e6da17b (insert a line in a saved note). (Grok, Test Writer, Dec 14)

type Playlist = { id: string; name: string; count: number };

function makeAgent(lists: Playlist[] = [], extra: Record<string, unknown> = {}) {
  const played: string[] = [];
  const said: string[] = [];
  const reminders: Array<{ message: string; at: number }> = [];
  const agent = new JarvisVoiceAgent({
    switchView: () => {},
    announce: (text: string) => { said.push(text); },
    searchMusic: async () => true,
    listPlaylists: () => lists,
    playPlaylist: async (name: string) => { played.push(name); return { ok: true, name, count: 1 }; },
    createReminder: async (message: string, at: number) => { reminders.push({ message, at }); return { ok: true }; },
    ...extra,
  } as any);
  return { agent, played, said, reminders };
}

describe('675c1c40 edges: playlists, reminders and timers', () => {
  afterEach(() => { cancelSleepTimer(); });

  it('"play my playlists" with one playlist plays it', async () => {
    const { agent, played } = makeAgent([{ id: 'p1', name: 'Chill', count: 1 }]);
    const r = await agent.processVoiceInput('play my playlists');
    assert.equal(r.actionName, 'playlist_play');
    assert.deepEqual(played, ['Chill']);
  });

  it('with one playlist but no player wired, lists it instead of failing', async () => {
    const { agent } = makeAgent([{ id: 'p1', name: 'Chill', count: 1 }], { playPlaylist: undefined });
    const r = await agent.processVoiceInput('play my playlist');
    assert.equal(r.actionName, 'playlist_play');
    assert.match(r.speechReply ?? '', /Chill/);
    assert.equal(r.verified, false);
  });

  it('a reminder with no message goes off saying "Reminder."', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const { agent, said, reminders } = makeAgent();
    const r = await agent.processVoiceInput('remind me in an hour, please');
    assert.equal(r.actionName, 'create_reminder');
    assert.deepEqual(reminders.map((x) => x.message), ['Reminder']);
    t.mock.timers.tick(3_600_000);
    assert.deepEqual(said, ['Reminder.']);
  });

  it('a reminder whose message mentions a timer keeps that message', async () => {
    const { agent, reminders } = makeAgent();
    const r = await agent.processVoiceInput('remind me in five minutes to check the timer');
    assert.equal(r.actionName, 'create_reminder');
    assert.deepEqual(reminders.map((x) => x.message), ['check the timer']);
    await agent.processVoiceInput('cancel the timer');
  });

  it('"stop the timer in 30 minutes" with no timer running says so', async () => {
    const { agent } = makeAgent();
    const r = await agent.processVoiceInput('stop the timer in 30 minutes');
    assert.equal(r.actionName, 'timer_cancel_later');
    assert.equal(r.speechReply, 'There is no timer running.');
  });

  it('a length just over 24 hours says the maximum; exactly 24 hours is set', async () => {
    const { agent } = makeAgent();
    assert.equal((await agent.processVoiceInput('set a timer for 24 hours and 1 minute')).actionName, 'timer_too_long');
    assert.equal((await agent.processVoiceInput('set a timer for 24 hours')).actionName, 'timer_set');
    await agent.processVoiceInput('cancel the timer');
  });
});

describe('c44f01df edges: spoken amounts and bare "what\'s next"', () => {
  it('reads larger spoken numbers', () => {
    assert.equal(spokenNumber('one hundred and fifty'), 150);
    assert.equal(spokenNumber('fifteen hundred'), 1500);
    assert.equal(spokenNumber('ten thousand five hundred'), 10500);
    assert.equal(spokenNumber('a thousand and one'), 1001);
    assert.equal(spokenNumber('zero'), 0);
    assert.ok(Number.isNaN(spokenNumber('')));
    assert.ok(Number.isNaN(spokenNumber('and')));
  });

  it('converts kitchen measures said the way people say them', () => {
    assert.equal(parseConversionRequest('how many ml in a cup')?.value, 236.588);
    assert.equal(parseConversionRequest('how many teaspoons in a tablespoon')?.value, 3);
    assert.equal(parseConversionRequest('two tbsp in tsp')?.value, 6);
    assert.equal(parseConversionRequest('five fl oz in ml')?.value, 147.868);
    assert.equal(parseConversionRequest('three quarts to gallons')?.value, 0.75);
    assert.equal(parseConversionRequest('a hundred and fifty km to miles')?.value, 93.206);
    assert.equal(parseConversionRequest('0 litres in cups')?.value, 0);
  });

  it('does not convert across kinds or read a sentence as a conversion', () => {
    assert.equal(parseConversionRequest('five litres to kilometres'), null);
    assert.equal(parseConversionRequest('a cup of tea to go'), null);
    assert.equal(parseConversionRequest('convert one hundred dollars to euros'), null);
  });

  it('bare "what\'s next" with a trailing question mark or wake word', () => {
    assert.equal(isBareWhatsNext("what's next?"), true);
    assert.equal(isBareWhatsNext("what's next kevo"), true);
  });

  it('a reminder with no fired flag counts as pending', () => {
    const at = Date.now() + 3_600_000;
    assert.equal(nextReminder([{ message: 'pray', trigger_at: at }] as any)?.message, 'pray');
  });
});

describe('fdeb84fb edges: YouTube embed helpers and voice', () => {
  it('a volume that is not a number is sent as full volume', () => {
    const sent: string[] = [];
    const frame = { contentWindow: { postMessage: (m: string) => { sent.push(m); } } } as any;
    syncYouTubeVolume(frame, Number.NaN, false);
    assert.deepEqual(sent.map((m) => JSON.parse(m)), [
      { event: 'command', func: 'setVolume', args: [100] },
      { event: 'command', func: 'unMute', args: [] },
    ]);
    assert.doesNotThrow(() => syncYouTubeVolume(null, 0.5, true));
  });

  it('player state ignores cued, unstarted and non-object info', () => {
    assert.equal(youTubePlayerStateOf({ event: 'onStateChange', info: 5 }), null);
    assert.equal(youTubePlayerStateOf({ event: 'onStateChange', info: -1 }), null);
    assert.equal(youTubePlayerStateOf({ event: 'infoDelivery', info: 1 }), null);
    assert.equal(youTubePlayerStateOf({ event: 'onReady', info: 1 }), null);
    assert.equal(youTubePlayerStateOf({ event: 'infoDelivery', info: { playerState: 0 } }), 'ended');
  });

  it('the title lookup gives up on an empty title, bad JSON, and fills in a missing channel', async () => {
    const ID = 'dQw4w9WgXcQ';
    const reply = (body: unknown) => async () => ({ ok: true, json: async () => body }) as any;
    assert.equal(await fetchYouTubeTitle(ID, { fetchImpl: reply({ title: '   ', author_name: 'C' }) }), null);
    assert.deepEqual(await fetchYouTubeTitle(ID, { fetchImpl: reply({ title: ' Song ', author_name: '  ' }) }), { title: 'Song', artist: 'YouTube' });
    assert.deepEqual(await fetchYouTubeTitle(ID, { fetchImpl: reply({ title: 'Song' }) }), { title: 'Song', artist: 'YouTube' });
    const badJson = async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }) as any;
    assert.equal(await fetchYouTubeTitle(ID, { fetchImpl: badJson }), null);
    let called = false;
    assert.equal(await fetchYouTubeTitle('', { fetchImpl: async () => { called = true; return {} as any; } }), null);
    assert.equal(called, false, 'no request for an empty id');
  });

  it('cache metadata strips only the leading "stream:" and defaults the album', () => {
    const m = youTubeTrackMetadata({ id: 'stream:yt:abc-stream:x', title: 'T', artist: 'A' });
    assert.equal(m.id, 'yt:abc-stream:x');
    assert.equal(m.album, 'YouTube');
    assert.equal(m.source, 'youtube');
  });

  it('voice: a player that rejects, offline, and "something on YouTube"', async () => {
    const queries: Array<string | undefined> = [];
    const rejecting = makeAgent([], { playYouTube: async (q?: string) => { queries.push(q); throw new Error('embed failed'); } });
    const r1 = await rejecting.agent.processVoiceInput('play Sauti Sol on YouTube');
    assert.equal(r1.actionName, 'youtube_search_failed');
    assert.equal(r1.speechReply, "I couldn't play sauti sol in Music Hub.");

    const offline = makeAgent([], { playYouTube: async () => ({ ok: false, reason: 'offline' }) });
    const r2 = await offline.agent.processVoiceInput('search YouTube for lofi.');
    assert.match(r2.speechReply ?? '', /Online lookups are off/);

    const ok = makeAgent([], { playYouTube: async (q?: string) => { queries.push(q); return { ok: true }; } });
    const r3 = await ok.agent.processVoiceInput('play something on YouTube');
    assert.equal(r3.speechReply, 'Playing popular songs from YouTube in Music Hub.');
    assert.deepEqual(queries, ['sauti sol', 'popular songs']);
  });
});

describe('6e6da17b edges: insert a line after a line in a saved note', () => {
  it('leaves look-alike commands alone', () => {
    assert.equal(parseNoteInsert('add sunscreen after towels to my notes'), null, 'no note named');
    assert.equal(parseNoteInsert('add milk after eggs in my shopping list'), null, 'a list, not a note');
    assert.equal(parseNoteInsert('put the kettle on after the news'), null);
    assert.deepEqual(parseNoteInsert('in my packing notes add hat after sandals'), { note: 'packing', text: 'hat', anchor: 'sandals' });
  });

  it('a numbered item gets a plain line (no renumbering), a trailing newline is kept', () => {
    assert.deepEqual(insertAfterLine('1. towels\n2. sandals\n', 'towels', 'sunscreen'), { kind: 'inserted', draft: '1. towels\nsunscreen\n2. sandals\n', line: 'sunscreen' });
    assert.deepEqual(insertAfterLine('towels\n', 'towels', 'sunscreen'), { kind: 'inserted', draft: 'towels\nsunscreen\n', line: 'sunscreen' });
  });

  it('an indented ticked item with Windows line endings gets an unticked sibling; case and full stop do not matter', () => {
    const out = insertAfterLine('  - [X] towels\r\n- hat\r\n', 'Towels.', 'sunscreen');
    assert.deepEqual(out, { kind: 'inserted', draft: '  - [X] towels\r\n  - [ ] sunscreen\r\n- hat\r\n', line: '  - [ ] sunscreen' });
  });

  it('a word inside a longer word is not a match; a word in two lines is ambiguous', () => {
    assert.equal((insertAfterLine('towelsy\ntowels', 'towels', 'x') as any).draft, 'towelsy\ntowels\nx');
    assert.deepEqual(insertAfterLine('big towels\nsmall towels', 'towels', 'x'), { kind: 'many-anchors', lines: ['big towels', 'small towels'] });
    assert.deepEqual(insertAfterLine('', 'towels', 'x'), { kind: 'no-anchor' });
  });

  it('an exact note name wins over notes that only contain it', () => {
    assert.deepEqual(matchNotes(['Packing list.md', 'Packing.md', 'Unpacking.txt'], 'packing'), [1]);
    assert.deepEqual(matchNotes(['Packing list.md', 'Unpacking.txt'], 'packing'), [0]);
    assert.deepEqual(matchNotes(['Work notes.md'], 'work'), [0]);
  });
});
