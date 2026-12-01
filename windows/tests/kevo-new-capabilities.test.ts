/**
 * Tests for new Kevo capabilities: air quality, HN news, music stats.
 * Derived from public API behaviors and local computation rules.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aqiCategory } from '../src/workspace/jarvis/voice/kevo-air-quality';
import { computeMusicStats, formatMusicStats } from '../src/workspace/jarvis/voice/kevo-music-stats';
import { formatHNStories } from '../src/workspace/jarvis/voice/kevo-hn-news';

describe('kevo-air-quality', () => {
  it('categorizes European AQI correctly', () => {
    assert.equal(aqiCategory(10), 'good');
    assert.equal(aqiCategory(30), 'fair');
    assert.equal(aqiCategory(50), 'moderate');
    assert.equal(aqiCategory(70), 'poor');
    assert.equal(aqiCategory(90), 'very poor');
    assert.equal(aqiCategory(110), 'extremely poor');
    assert.equal(aqiCategory(null), 'unknown');
  });
});

describe('kevo-music-stats', () => {
  it('computes top artists and tracks from history', () => {
    const history = [
      { trackId: '1', title: 'Song A', artist: 'Artist X', playedAt: 1 },
      { trackId: '2', title: 'Song B', artist: 'Artist X', playedAt: 2 },
      { trackId: '3', title: 'Song A', artist: 'Artist X', playedAt: 3 },
      { trackId: '4', title: 'Song C', artist: 'Artist Y', playedAt: 4 },
    ];
    const stats = computeMusicStats(history);
    assert.equal(stats.totalPlays, 4);
    assert.equal(stats.topArtists[0].artist, 'Artist X');
    assert.equal(stats.topArtists[0].plays, 3);
    assert.ok(stats.topTracks[0].title === 'Song A');
    const spoken = formatMusicStats(stats);
    assert.match(spoken, /Artist X/);
    assert.match(spoken, /4 plays/);
  });

  it('handles empty history', () => {
    const stats = computeMusicStats([]);
    assert.equal(formatMusicStats(stats), 'I have no listening history yet. Play some music and I can tell you your top artists.');
  });
});

describe('kevo-hn-news', () => {
  it('formats stories into a readable list', () => {
    const stories = [
      { id: 1, title: 'Test story', score: 100 },
      { id: 2, title: 'Another', score: 50 },
    ];
    const text = formatHNStories(stories);
    assert.match(text, /Top Hacker News stories/);
    assert.match(text, /1\. Test story \(100 points\)/);
  });

  it('handles empty list', () => {
    assert.equal(formatHNStories([]), 'I could not load any Hacker News stories right now.');
  });
});
