import { describe, it, expect, vi } from 'vitest';
import { fetchWeather, isWeatherRequest } from '../src/workspace/jarvis/voice/kevo-weather';
import { fetchHeadlines, isNewsRequest } from '../src/workspace/jarvis/voice/kevo-news';
import { recommendSimilar, isRecommendRequest } from '../src/workspace/jarvis/voice/kevo-recommend';

describe('Kevo weather', () => {
  it('detects weather requests', () => {
    expect(isWeatherRequest('what is the weather')).toBe(true);
    expect(isWeatherRequest('play music')).toBe(false);
  });

  it('returns speech on success', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ current_weather: { temperature: 20, windspeed: 10, weathercode: 0, is_day: 1, time: 'now' } }),
    });
    const r = await fetchWeather(51.5, -0.1, mockFetch as any);
    expect(r.ok).toBe(true);
    expect(r.speech).toContain('20');
  });
});

describe('Kevo news', () => {
  it('detects news requests', () => {
    expect(isNewsRequest('latest headlines')).toBe(true);
    expect(isNewsRequest('hello')).toBe(false);
  });
});

describe('Kevo recommend', () => {
  it('recommends by genre/artist', () => {
    const lib = [
      { title: 'Song A', artist: 'Artist X', genre: 'rock' },
      { title: 'Song B', artist: 'Artist Y', genre: 'pop' },
    ];
    const r = recommendSimilar({ title: 'Current', artist: 'Artist X', genre: 'rock' }, lib);
    expect(r.ok).toBe(true);
    expect(r.suggestions?.length).toBeGreaterThan(0);
  });

  it('detects recommend requests', () => {
    expect(isRecommendRequest('play something like this')).toBe(true);
  });
});
