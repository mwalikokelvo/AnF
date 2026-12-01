import { describe, it, expect, vi } from 'vitest';
import { formatAirQuality } from '../kevo-air-quality';
import { formatNews } from '../kevo-news';
import { recommendLocalTracks, formatRecommendations } from '../kevo-music-recs';

describe('Kevo new capabilities', () => {
  it('formats air quality failure', () => {
    expect(formatAirQuality(null, 'Nairobi')).toContain('could not get air quality');
  });

  it('formats news headlines', () => {
    const items = [{ title: 'Test headline' }];
    expect(formatNews(items)).toContain('Test headline');
  });

  it('recommends local tracks by genre', () => {
    const lib = [
      { id: '1', title: 'A', genre: 'Jazz' },
      { id: '2', title: 'B', genre: 'Rock' },
      { id: '3', title: 'C', genre: 'Jazz' },
    ];
    const recs = recommendLocalTracks(lib, { genre: 'Jazz' }, 2);
    expect(recs.length).toBeLessThanOrEqual(2);
    expect(recs.every((t) => t.genre === 'Jazz')).toBe(true);
  });

  it('formats recommendations', () => {
    const tracks = [{ id: '1', title: 'Song', artist: 'Artist' }];
    expect(formatRecommendations(tracks)).toContain('Song by Artist');
  });
});
