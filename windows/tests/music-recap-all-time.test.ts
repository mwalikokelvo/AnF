import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allTimeDurationText, allTimeRecap, listeningState, recordListening } from '../src/workspace/music-hub.js';

const tracks = [
  { id: 'a', title: 'Ave Maria', artist: 'Schubert' },
  { id: 'b', title: 'Erlkönig', artist: 'Schubert' },
  { id: 'c', title: 'Clair de lune', artist: 'Debussy' },
  { id: 'd', title: 'No Artist Song' },
];
const now = new Date(2026, 11, 13);

describe('allTimeRecap (Listening recap, All time list)', () => {
  it('is null when nothing has been heard', () => {
    assert.equal(allTimeRecap({}, tracks, now), null);
    assert.equal(allTimeRecap({ '2026|a': 0 }, tracks, now), null);
  });

  it('adds every year together, so a song heard only last year is still listed', () => {
    const all = allTimeRecap({ '2025|c': 900, '2026|a': 300, '2024|a': 120 }, tracks, now)!;
    assert.equal(all.totalSeconds, 1320);
    assert.equal(all.since, 2024);
    assert.deepEqual(all.songs, [
      { title: 'Clair de lune', seconds: 900 },
      { title: 'Ave Maria', seconds: 420 },
    ]);
  });

  it('ranks artists by seconds across all their songs and years', () => {
    const all = allTimeRecap({ '2025|a': 200, '2026|b': 200, '2026|c': 300, '2026|d': 999 }, tracks, now)!;
    assert.deepEqual(all.artists, [
      { artist: 'Schubert', seconds: 400 },
      { artist: 'Debussy', seconds: 300 },
    ]);
    // A song with no artist is a song, never an artist.
    assert.equal(all.songs[0].title, 'No Artist Song');
  });

  it('counts a removed track in the total but never names it', () => {
    const all = allTimeRecap({ '2025|gone': 600, '2026|a': 60 }, tracks, now)!;
    assert.equal(all.totalSeconds, 660);
    assert.deepEqual(all.songs.map((s) => s.title), ['Ave Maria']);
  });

  it('lists at most 10 songs and 5 artists', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ id: 't' + i, title: 'Song ' + String(i).padStart(2, '0'), artist: 'Artist ' + i }));
    const seconds = Object.fromEntries(many.map((t, i) => ['2025|' + t.id, 100 + i]));
    const all = allTimeRecap(seconds, many, now)!;
    assert.equal(all.songs.length, 10);
    assert.equal(all.songs[0].title, 'Song 13');
    assert.equal(all.artists.length, 5);
  });

  it('keeps earlier years through a save and reload of the listening record', () => {
    const state = listeningState(null);
    recordListening(state, 'c', 2, new Date(2025, 5, 1));
    recordListening(state, 'a', 3, now);
    const reloaded = listeningState(JSON.parse(JSON.stringify(state)));
    const all = allTimeRecap(reloaded.seconds, tracks, now)!;
    assert.equal(all.since, 2025);
    assert.equal(all.totalSeconds, 5);
  });
});

describe('the recap dialog shows the All time list', () => {
  const source = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
  const recap = source.slice(source.indexOf('function showRecap()'), source.indexOf('\n', source.indexOf('function showRecap()')));
  it('appends the All time section before the clear button', () => {
    assert.ok(recap.indexOf('...allTimeSection()') > 0);
    assert.ok(recap.indexOf('...allTimeSection()') < recap.indexOf("button('Clear listening totals'"));
  });
  it('builds the section from the same listening record and library', () => {
    assert.match(source, /function allTimeSection\(\):HTMLElement\[\]\{const all=allTimeRecap\(listening\.seconds,tracks\)/);
    assert.match(source, /h\('h4',\{text:'All time'\}\)/);
    assert.match(source, /h\('h4',\{text:'Top artists, all time'\}\)/);
  });
});

describe('All time totals in hours and minutes (Kelvin, Dec 13, 2026)', () => {
  it('shows hours and minutes from an hour up, and minutes alone under an hour', () => {
    assert.equal(allTimeDurationText((125 * 60 + 30) * 60), '125 h 30 min');
    assert.equal(allTimeDurationText(3600), '1 h 0 min');
    assert.equal(allTimeDurationText(45 * 60 + 59), '45 min');
    assert.equal(allTimeDurationText(20), '0 min');
    assert.equal(allTimeDurationText(NaN), '0 min');
  });
  it('uses that format for the All time songs and artists, and leaves the This-year list as it was', () => {
    const source = readFileSync(new URL('../src/workspace/music-hub.ts', import.meta.url), 'utf8');
    const section = source.slice(source.indexOf('function allTimeSection()'), source.indexOf('\n', source.indexOf('function allTimeSection()')));
    assert.match(section, /song\.title\+' — '\+allTimeDurationText\(song\.seconds\)/);
    assert.match(section, /item\.artist\+' — '\+allTimeDurationText\(item\.seconds\)/);
    assert.doesNotMatch(section, /durationText\(/);
    assert.match(source, /track\.title\+' — '\+durationText\(seconds\)/);
  });
});
