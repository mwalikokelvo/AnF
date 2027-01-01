import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSONAS, personaQueue, HEADPHONE_PROFILES, parseParametricEq,
  visibleTracks, moveTrack, removeTrack, mergePlaylists, parsePlaylistFile,
  parseTimestamp, formatTimestamp, addComment,
  dismissFeedItem, visibleFeed, emptyFeedState,
  computeWrapped, shareCardLines, encodeGif, type SyncTrack,
} from '../src/workspace/listening-place.js';

const track = (id: string, pos: number, updatedAt = 1): SyncTrack =>
  ({ id, title: `Song ${id}`, artist: 'Artist', tags: [], pos, updatedAt });

describe('Listening Place', () => {
  test('personas carry 5-band gains and re-order by tag match', () => {
    for (const p of PERSONAS) assert.equal(p.gains.length, 5);
    const energy = PERSONAS.find(p => p.id === 'energy')!;
    const q = personaQueue([
      { title: 'Slow', artist: 'A', tags: ['jazz'] },
      { title: 'Fast', artist: 'B', tags: ['amapiano'] },
    ], energy);
    assert.equal(q[0].title, 'Fast');
  });

  test('generic headphone profiles are labelled generic, gains in range', () => {
    for (const p of HEADPHONE_PROFILES) {
      assert.match(p.label, /generic/i);
      for (const g of p.gains) assert.ok(g >= -12 && g <= 12);
    }
  });

  test('parses AutoEQ-style parametric text onto 5 bands with preamp', () => {
    const parsed = parseParametricEq('Preamp: -6.0 dB\nFilter 1: ON PK Fc 60 Hz Gain 3.0 dB Q 0.70\nFilter 2: ON PK Fc 12000 Hz Gain 2.0 dB Q 0.70');
    assert.equal(parsed.filters.length, 2);
    assert.equal(parsed.preampDb, -6);
    // Curve shape preserved, headroom taken by shifting down (peak 3 -> 0):
    // preamp is broadband, never added band-by-band.
    assert.equal(parsed.gains[0], 0);
    assert.equal(parsed.gains[4], -1);
    assert.throws(() => parseParametricEq('hello'));
  });

  test('offline playlist edit, move, tombstone remove', () => {
    let list = [track('a', 0), track('b', 1), track('c', 2)];
    list = moveTrack(list, 'c', -1, 10);
    assert.deepEqual(visibleTracks(list).map(t => t.id), ['a', 'c', 'b']);
    list = removeTrack(list, 'a', 11);
    assert.deepEqual(visibleTracks(list).map(t => t.id), ['c', 'b']);
    assert.equal(moveTrack(list, 'c', -1, 12), list); // already first visible: no-op identity guard via pos check below
  });

  test('sync merge is last-write-wins and honours tombstones both ways', () => {
    const older = [track('a', 0, 1), track('b', 1, 1)];
    const newer = [{ ...track('a', 0, 5), deleted: true }, track('c', 2, 5)];
    for (const merged of [mergePlaylists(older, newer), mergePlaylists(newer, older)]) {
      assert.deepEqual(visibleTracks(merged).map(t => t.id).sort(), ['b', 'c']);
    }
    const file = parsePlaylistFile(JSON.stringify({ format: 'anf-listening-place-playlist-1', name: 'x', exportedAt: 1, tracks: older }));
    assert.equal(file.tracks.length, 2);
    assert.throws(() => parsePlaylistFile('{"format":"nope","tracks":[]}'));
  });

  test('timestamp comments parse, format, sort, reject junk', () => {
    assert.equal(parseTimestamp('1:23'), 83);
    assert.equal(parseTimestamp('45'), 45);
    assert.equal(parseTimestamp('1:99'), null);
    assert.equal(formatTimestamp(83), '1:23');
    let list = addComment([], 83, 'bridge harmony', 2);
    list = addComment(list, 10, 'intro', 3);
    assert.deepEqual(list.map(c => c.atSeconds), [10, 83]);
    assert.throws(() => addComment([], -1, 'x'));
    assert.throws(() => addComment([], 5, '   '));
  });

  test('feed Remove hides one; Not interested mutes artist and tags', () => {
    const items = [
      { id: '1', title: 'One', artist: 'A', tags: ['dance'] },
      { id: '2', title: 'Two', artist: 'A', tags: ['soul'] },
      { id: '3', title: 'Three', artist: 'B', tags: ['dance'] },
      { id: '4', title: 'Four', artist: 'C', tags: ['jazz'] },
    ];
    let state = dismissFeedItem(emptyFeedState(), items[0], 'remove');
    assert.equal(visibleFeed(items, state).length, 3);
    state = dismissFeedItem(state, items[1], 'not-interested'); // mutes artist A + soul; dance by B remains
    assert.deepEqual(visibleFeed(items, state).map(i => i.id), ['3', '4']);
    state = dismissFeedItem(state, items[2], 'not-interested'); // now dance muted too
    assert.deepEqual(visibleFeed(items, state).map(i => i.id), ['4']);
  });

  test('year in review computes totals, tops, style and slides', () => {
    const at = (m: number, d: number) => new Date(2026, m, d).getTime();
    const w = computeWrapped([
      { title: 'Alpha', artist: 'One', seconds: 3600, at: at(0, 2) },
      { title: 'Alpha', artist: 'One', seconds: 3600, at: at(0, 3) },
      { title: 'Alpha', artist: 'One', seconds: 3600, at: at(1, 3) },
      { title: 'Beta', artist: 'Two', seconds: 600, at: at(1, 4) },
      { title: 'Old', artist: 'Three', seconds: 9999, at: new Date(2025, 5, 1).getTime() },
    ], 2026)!;
    assert.equal(w.topTrack, 'Alpha \u2014 One');
    assert.equal(w.topArtist, 'One');
    assert.equal(w.totalSeconds, 11400);
    assert.equal(w.activeDays, 4);
    assert.match(w.style, /repeater/i);
    assert.equal(shareCardLines(w).length, 5);
    assert.equal(computeWrapped([], 2026), null);
  });

  test('GIF encoder emits a valid GIF89a stream with trailer', () => {
    const frame = new Uint8Array(16 * 16).map((_, i) => i % 4);
    const gif = encodeGif([frame, frame], 16, 16, [[0, 0, 0], [255, 0, 0], [0, 255, 0], [0, 0, 255]]);
    assert.equal(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
    assert.equal(gif[gif.length - 1], 0x3b);
    assert.ok(gif.length > 800); // header + 256-colour palette + frames
  });

  test('equal-timestamp sync conflicts resolve the same either merge order', () => {
    const a = [{ ...track('x', 0, 7), title: 'Alpha' }];
    const b = [{ ...track('x', 0, 7), title: 'Beta' }];
    assert.deepEqual(mergePlaylists(a, b), mergePlaylists(b, a));
  });

  test('same-title tracks by different artists stay separate in year review', () => {
    const at = new Date(2026, 2, 2).getTime();
    const w = computeWrapped([
      { title: 'Home', artist: 'One', seconds: 100, at },
      { title: 'Home', artist: 'Two', seconds: 100, at },
      { title: 'Home', artist: 'One', seconds: 50, at },
    ], 2026)!;
    assert.equal(w.topTrack, 'Home \u2014 One');
  });

  test('comments carry the audio file they were pinned on', () => {
    const list = addComment([], 12, 'bridge', 5, 'song.mp3|100|1');
    assert.equal(list[0].fileKey, 'song.mp3|100|1');
  });
});
