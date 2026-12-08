import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeListeningStats,
  formatListeningDuration,
  formatListeningStats,
  parseListeningStatsRequest,
} from '../src/workspace/jarvis/voice/kevo-listening-stats';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// Fixed "now": Tuesday, December 8, 2026 — so 2026 entries are "this year".
const NOW = new Date(2026, 11, 8, 10, 30, 0);

const TRACKS = [
  { id: 'a', title: 'Hello', artist: 'Adele' },
  { id: 'b', title: 'Rolling in the Deep', artist: 'Adele' },
  { id: 'c', title: 'Blinding Lights', artist: 'The Weeknd' },
];

// a: 3600 s in 2026 + 600 s in 2025 = 4200 s; b: 1800 s; unknown id: 300 s (no library record).
const SECONDS = { '2026|a': 3600, '2026|b': 1800, '2025|a': 600, '2026|gone': 300 };

describe('Kevo listening stats: computation', () => {
  it('totals heard seconds, splits this year, and ranks most-played', () => {
    const stats = computeListeningStats(SECONDS, TRACKS, NOW);
    assert.equal(stats.hasData, true);
    assert.equal(stats.totalSeconds, 6300);
    assert.equal(stats.totalSecondsThisYear, 5700);
    assert.equal(stats.distinctTracks, 3);
    assert.deepEqual(stats.mostPlayedTracks.map((t) => [t.title, t.seconds]), [['Hello', 4200], ['Rolling in the Deep', 1800]]);
    assert.deepEqual(stats.mostPlayedArtists, [{ artist: 'Adele', seconds: 6000 }]);
    assert.equal(stats.year, 2026);
  });

  it('counts unknown ids in the totals but never names them', () => {
    const stats = computeListeningStats({ '2026|gone': 300 }, TRACKS, NOW);
    assert.equal(stats.hasData, true);
    assert.equal(stats.totalSeconds, 300);
    assert.deepEqual(stats.mostPlayedTracks, []);
    assert.deepEqual(stats.mostPlayedArtists, []);
  });

  it('ignores malformed entries and reports no data honestly', () => {
    const empty = computeListeningStats({}, TRACKS, NOW);
    assert.equal(empty.hasData, false);
    assert.equal(empty.totalSeconds, 0);
    const junk = computeListeningStats({ nope: 100, '2026|a': -5, '2026|b': Number.NaN }, TRACKS, NOW);
    assert.equal(junk.hasData, false);
    assert.match(formatListeningStats(empty), /don't have any listening history yet/);
  });

  it('formats durations in words', () => {
    assert.equal(formatListeningDuration(0), '0 seconds');
    assert.equal(formatListeningDuration(45), '45 seconds');
    assert.equal(formatListeningDuration(60), '1 minute');
    assert.equal(formatListeningDuration(120), '2 minutes');
    assert.equal(formatListeningDuration(3600), '1 hour');
    assert.equal(formatListeningDuration(3720), '1 hour 2 minutes');
    assert.equal(formatListeningDuration(6300), '1 hour 45 minutes');
  });

  it('formats every focus, including the honest no-titles case', () => {
    const stats = computeListeningStats(SECONDS, TRACKS, NOW);
    assert.match(
      formatListeningStats(stats),
      /You've listened for 1 hour 45 minutes in total, 1 hour 35 minutes of it this year, your most-played track is Hello by Adele — 1 hour 10 minutes, your most-played artist is Adele — 1 hour 40 minutes, sir\./
    );
    assert.match(formatListeningStats(stats, 'tracks'), /Your most-played tracks are: 1\. Hello by Adele — 1 hour 10 minutes; 2\. Rolling in the Deep by Adele — 30 minutes, sir\./);
    assert.match(formatListeningStats(stats, 'artists'), /Your most-played artists are: 1\. Adele — 1 hour 40 minutes, sir\./);
    assert.match(formatListeningStats(stats, 'total'), /You've listened for 1 hour 45 minutes in total, 1 hour 35 minutes of it this year, across 3 tracks, sir\./);
    const unknown = computeListeningStats({ '2026|gone': 300 }, TRACKS, NOW);
    assert.match(formatListeningStats(unknown, 'tracks'), /don't have titles for the tracks in your history/);
    assert.match(formatListeningStats(unknown, 'artists'), /don't have artists for the tracks in your history/);
  });
});

describe('Kevo listening stats: parsing', () => {
  it('parses summary, tracks, artists and total forms', () => {
    assert.equal(parseListeningStatsRequest('my listening stats'), 'summary');
    assert.equal(parseListeningStatsRequest('listening stats'), 'summary');
    assert.equal(parseListeningStatsRequest('what have i been listening to'), 'summary');
    assert.equal(parseListeningStatsRequest("what's my listening history"), 'summary');
    assert.equal(parseListeningStatsRequest('what have i been listening to most'), 'tracks');
    assert.equal(parseListeningStatsRequest('most played songs'), 'tracks');
    assert.equal(parseListeningStatsRequest('my most played tracks'), 'tracks');
    assert.equal(parseListeningStatsRequest('what are my most played tracks'), 'tracks');
    assert.equal(parseListeningStatsRequest('most played artists'), 'artists');
    assert.equal(parseListeningStatsRequest('my top artists'), 'artists');
    assert.equal(parseListeningStatsRequest('who do i listen to most'), 'artists');
    assert.equal(parseListeningStatsRequest('how much music have i listened to'), 'total');
    assert.equal(parseListeningStatsRequest('how long have i listened to music'), 'total');
    assert.equal(parseListeningStatsRequest('total listening time'), 'total');
  });

  it('does not steal other requests', () => {
    assert.equal(parseListeningStatsRequest("what's playing"), null);
    assert.equal(parseListeningStatsRequest('what song is this'), null);
    assert.equal(parseListeningStatsRequest('what are we listening to'), null);
    assert.equal(parseListeningStatsRequest('play music'), null);
    assert.equal(parseListeningStatsRequest('how much does it cost'), null);
  });
});

describe('Kevo listening stats: actions and voice', () => {
  it('executes listening_stats via executeKevoAction', async () => {
    assert.ok(getActionByName('listening_stats'));
    const stats = computeListeningStats(SECONDS, TRACKS, NOW);
    const ctx: any = { getListeningStats: () => stats };

    const summary = await executeKevoAction('listening_stats', {}, ctx);
    assert.equal(summary.handled, true);
    assert.match(summary.speechReply, /most-played track is Hello by Adele/);

    const artists = await executeKevoAction('listening_stats', { focus: 'artists' }, ctx);
    assert.match(artists.speechReply, /most-played artists are: 1\. Adele/);

    const total = await executeKevoAction('listening_stats', { focus: 'total' }, ctx);
    assert.match(total.speechReply, /1 hour 45 minutes in total/);

    const noHub = await executeKevoAction('listening_stats', {}, {} as any);
    assert.match(noHub.speechReply, /Listening stats need the Music Hub/);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const stats = computeListeningStats(SECONDS, TRACKS, NOW);
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Hello', artist: 'Adele' }),
      getListeningStats: () => stats,
    } as any);

    const summary = await agent.processVoiceInput('what have I been listening to most?');
    assert.equal(summary.actionName, 'listening_stats');
    assert.match(summary.speechReply, /most-played tracks are: 1\. Hello by Adele/);

    const artists = await agent.processVoiceInput('most played artists');
    assert.equal(artists.actionName, 'listening_stats');
    assert.match(artists.speechReply, /most-played artists are: 1\. Adele/);

    const total = await agent.processVoiceInput('how much music have I listened to?');
    assert.equal(total.actionName, 'listening_stats');
    assert.match(total.speechReply, /1 hour 45 minutes in total/);

    const all = await agent.processVoiceInput('my listening stats');
    assert.equal(all.actionName, 'listening_stats');
    assert.match(all.speechReply, /most-played track is Hello by Adele/);

    // "what's playing" still answers the current track, not the stats.
    const playing = await agent.processVoiceInput("what's playing?");
    assert.equal(playing.actionName, 'whats_playing');
    assert.match(playing.speechReply, /Now playing Hello/);
  });
});
