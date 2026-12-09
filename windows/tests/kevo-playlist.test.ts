import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePlaylistRequest,
  normalizePlaylistName,
  findPlaylistByName,
  matchTracksByQuery,
  findTrackByQuery,
  formatPlaylistResult,
  formatPlaylistList,
} from '../src/workspace/jarvis/voice/kevo-playlist';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

const TRACKS = [
  { id: '1', title: 'Hello', artist: 'Adele', album: '25', genre: 'Pop' },
  { id: '2', title: 'Rolling in the Deep', artist: 'Adele', album: '21', genre: 'Soul' },
  { id: '3', title: 'Blinding Lights', artist: 'The Weeknd', album: 'After Hours', genre: 'Synth-pop' },
];

const PLAYLISTS = [
  { id: 'p1', name: 'Chill', order: ['1', '3'] },
  { id: 'p2', name: 'Workout', order: [] },
];

describe('Kevo voice playlist builder: parsing', () => {
  it('parses create-by-name forms', () => {
    assert.deepEqual(parsePlaylistRequest('create a playlist called chill'), { kind: 'create', name: 'chill' });
    assert.deepEqual(parsePlaylistRequest('make a playlist called chill'), { kind: 'create', name: 'chill' });
    assert.deepEqual(parsePlaylistRequest('create a new playlist called road trip'), { kind: 'create', name: 'road trip' });
    assert.deepEqual(parsePlaylistRequest('make me a playlist called focus'), { kind: 'create', name: 'focus' });
  });

  it('parses create-from-query forms with the query as both name and filter', () => {
    assert.deepEqual(parsePlaylistRequest('make a playlist of adele'), { kind: 'create', name: 'adele', query: 'adele' });
    assert.deepEqual(parsePlaylistRequest('create a playlist of the weeknd'), { kind: 'create', name: 'the weeknd', query: 'the weeknd' });
  });

  it('parses add-to-playlist forms', () => {
    assert.deepEqual(parsePlaylistRequest('add hello to playlist chill'), { kind: 'add', trackQuery: 'hello', playlistName: 'chill' });
    assert.deepEqual(parsePlaylistRequest('add hello to my chill playlist'), { kind: 'add', trackQuery: 'hello', playlistName: 'chill' });
    assert.deepEqual(parsePlaylistRequest('add rolling in the deep to the workout playlist'), { kind: 'add', trackQuery: 'rolling in the deep', playlistName: 'workout' });
  });

  it('parses play-playlist forms', () => {
    assert.deepEqual(parsePlaylistRequest('play playlist chill'), { kind: 'play', name: 'chill' });
    assert.deepEqual(parsePlaylistRequest('play my chill playlist'), { kind: 'play', name: 'chill' });
    assert.deepEqual(parsePlaylistRequest('play the workout playlist'), { kind: 'play', name: 'workout' });
  });

  it('parses list forms', () => {
    assert.deepEqual(parsePlaylistRequest('list my playlists'), { kind: 'list' });
    assert.deepEqual(parsePlaylistRequest('what playlists do i have'), { kind: 'list' });
    assert.deepEqual(parsePlaylistRequest('show my playlists'), { kind: 'list' });
  });

  it('does not steal non-playlist requests', () => {
    assert.equal(parsePlaylistRequest('play hello'), null);
    assert.equal(parsePlaylistRequest('play music'), null);
    assert.equal(parsePlaylistRequest('add milk to my shopping list'), null);
    assert.equal(parsePlaylistRequest('add hello to my to-do list'), null);
    assert.equal(parsePlaylistRequest('create a playlist'), null);
    assert.equal(parsePlaylistRequest('play playlist'), null);
  });
});

describe('Kevo voice playlist builder: matching', () => {
  it('normalizes playlist names', () => {
    assert.equal(normalizePlaylistName('  my Chill Playlist '), 'Chill');
    assert.equal(normalizePlaylistName('playlist chill'), 'chill');
    assert.equal(normalizePlaylistName('the workout'), 'workout');
  });

  it('finds playlists case-insensitively', () => {
    assert.equal(findPlaylistByName('chill', PLAYLISTS)?.id, 'p1');
    assert.equal(findPlaylistByName('My Chill Playlist', PLAYLISTS)?.id, 'p1');
    assert.equal(findPlaylistByName('missing', PLAYLISTS), undefined);
  });

  it('matches tracks by title, artist, album or genre, case-insensitively', () => {
    assert.deepEqual(matchTracksByQuery('adele', TRACKS).map((t) => t.id), ['1', '2']);
    assert.deepEqual(matchTracksByQuery('HELLO', TRACKS).map((t) => t.id), ['1']);
    assert.deepEqual(matchTracksByQuery('after hours', TRACKS).map((t) => t.id), ['3']);
    assert.deepEqual(matchTracksByQuery('synth', TRACKS).map((t) => t.id), ['3']);
    assert.deepEqual(matchTracksByQuery('nobody', TRACKS), []);
    assert.equal(findTrackByQuery('weeknd', TRACKS)?.id, '3');
  });

  it('formats results honestly, including the failures', () => {
    assert.match(formatPlaylistResult({ kind: 'create', name: 'adele', query: 'adele' }, { ok: true, name: 'adele', count: 2 }), /Created playlist "adele" with 2 tracks/);
    assert.match(formatPlaylistResult({ kind: 'create', name: 'chill' }, { ok: true, name: 'chill', count: 0 }), /Created playlist "chill"/);
    assert.match(formatPlaylistResult({ kind: 'create', name: 'chill' }, { ok: false, name: 'chill', reason: 'exists' }), /already have a playlist called "chill"/);
    assert.match(formatPlaylistResult({ kind: 'create', name: 'nobody', query: 'nobody' }, { ok: false, name: 'nobody', reason: 'no-matches' }), /couldn't find any tracks for "nobody"/);
    assert.match(formatPlaylistResult({ kind: 'add', trackQuery: 'hello', playlistName: 'chill' }, { ok: true, name: 'chill', track: 'Hello', count: 3 }), /Added "Hello" to playlist "chill"/);
    assert.match(formatPlaylistResult({ kind: 'add', trackQuery: 'hello', playlistName: 'chill' }, { ok: false, name: 'chill', track: 'Hello', reason: 'already-there' }), /already in playlist "chill"/);
    assert.match(formatPlaylistResult({ kind: 'add', trackQuery: 'missing', playlistName: 'chill' }, { ok: false, name: 'chill', reason: 'not-found' }), /couldn't find "missing"/);
    assert.match(formatPlaylistResult({ kind: 'play', name: 'chill' }, { ok: true, name: 'chill', count: 2 }), /Playing playlist "chill" — 2 tracks/);
    assert.match(formatPlaylistResult({ kind: 'play', name: 'missing' }, { ok: false, name: 'missing', reason: 'not-found' }), /couldn't find a playlist called "missing"/);
    assert.match(formatPlaylistResult({ kind: 'add', trackQuery: 'hello', playlistName: 'chill' }, { ok: false, name: 'chill', track: 'Hello', reason: 'preview-only' }), /only a 30-second clip is available, so I didn't add it/);
    assert.match(formatPlaylistResult({ kind: 'play', name: 'chill' }, { ok: false, name: 'chill', count: 2, track: 'Hello', reason: 'preview-only' }), /"Hello" is only a 30-second clip, so nothing is playing/);
    assert.match(formatPlaylistResult({ kind: 'play', name: 'workout' }, { ok: false, name: 'workout', reason: 'empty' }), /Playlist "workout" is empty/);
    assert.match(formatPlaylistList([]), /don't have any playlists yet/);
    assert.match(formatPlaylistList([{ id: 'p1', name: 'Chill', count: 2 }, { id: 'p2', name: 'Workout', count: 0 }]), /Chill \(2 tracks\), Workout \(0 tracks\)/);
  });
});

describe('Kevo voice playlist builder: actions and voice', () => {
  it('executes playlist actions via executeKevoAction', async () => {
    assert.ok(getActionByName('playlist_create'));
    assert.ok(getActionByName('playlist_add'));
    assert.ok(getActionByName('playlist_play'));
    assert.ok(getActionByName('playlist_list'));

    const ctx: any = {
      listPlaylists: () => [{ id: 'p1', name: 'Chill', count: 2 }],
      createPlaylist: async () => ({ ok: true, name: 'adele', count: 2 }),
      addTrackToPlaylist: async () => ({ ok: true, name: 'chill', track: 'Hello', count: 3 }),
      playPlaylist: async () => ({ ok: true, name: 'chill', count: 2 }),
    };

    const created = await executeKevoAction('playlist_create', { name: 'adele', query: 'adele' }, ctx);
    assert.equal(created.handled, true);
    assert.match(created.speechReply, /Created playlist "adele" with 2 tracks/);

    const added = await executeKevoAction('playlist_add', { track: 'hello', playlist: 'chill' }, ctx);
    assert.match(added.speechReply, /Added "Hello" to playlist "chill"/);

    const played = await executeKevoAction('playlist_play', { name: 'chill' }, ctx);
    assert.match(played.speechReply, /Playing playlist "chill"/);

    const listed = await executeKevoAction('playlist_list', {}, ctx);
    assert.match(listed.speechReply, /Chill \(2 tracks\)/);

    const noHub = await executeKevoAction('playlist_create', { name: 'chill' }, {} as any);
    assert.match(noHub.speechReply, /Playlists need the Music Hub/);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const seen: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      searchMusic: async () => true,
      listPlaylists: () => [{ id: 'p1', name: 'Chill', count: 2 }],
      createPlaylist: async (name, query) => { seen.push('create:' + name + ':' + (query ?? '')); return { ok: true, name, count: 2 }; },
      addTrackToPlaylist: async (trackQuery, playlistName) => { seen.push('add:' + trackQuery + ':' + playlistName); return { ok: true, name: playlistName, track: 'Hello', count: 3 }; },
      playPlaylist: async (name) => { seen.push('play:' + name); return { ok: true, name, count: 2 }; },
    } as any);

    const created = await agent.processVoiceInput('make a playlist of Adele');
    assert.equal(created.actionName, 'playlist_create');
    assert.match(created.speechReply, /Created playlist "adele" with 2 tracks/);
    assert.ok(seen.includes('create:adele:adele'));

    const added = await agent.processVoiceInput('add Hello to playlist Chill');
    assert.equal(added.actionName, 'playlist_add');
    assert.match(added.speechReply, /Added "Hello" to playlist "chill"/);

    const played = await agent.processVoiceInput('play my Chill playlist');
    assert.equal(played.actionName, 'playlist_play');
    assert.match(played.speechReply, /Playing playlist "chill"/);

    const listed = await agent.processVoiceInput('list my playlists');
    assert.equal(listed.actionName, 'playlist_list');
    assert.match(listed.speechReply, /Chill \(2 tracks\)/);

    // "play playlist Chill" must not fall through to the generic "play X" search.
    const played2 = await agent.processVoiceInput('play playlist Chill');
    assert.equal(played2.actionName, 'playlist_play');

    // Plain "play X" still searches and plays.
    const searched = await agent.processVoiceInput('play Hello');
    assert.equal(searched.actionName, 'search_play_music');
  });
});
