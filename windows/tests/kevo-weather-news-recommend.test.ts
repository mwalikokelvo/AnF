import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isWeatherRequest, parseWeatherRequest, fetchWeather, formatWeather } from '../src/workspace/jarvis/voice/kevo-weather';
import { isNewsRequest, fetchNews, formatNews } from '../src/workspace/jarvis/voice/kevo-news';
import { isMusicRecommendRequest, recommendFromHistory, formatRecommendation } from '../src/workspace/jarvis/voice/kevo-music-recommend';

describe('Kevo weather', () => {
  it('detects weather requests', () => {
    assert.equal(isWeatherRequest('what is the weather'), true);
    assert.equal(isWeatherRequest('weather in Nairobi'), true);
    assert.equal(isWeatherRequest('play music'), false);
    assert.deepEqual(parseWeatherRequest('weather in Paris'), { place: 'paris' });
  });

  it('formats a weather result', () => {
    const r = { location: 'London', temperature: 15, unit: '°C', condition: 'partly cloudy', windSpeed: 12 };
    assert.match(formatWeather(r), /London.*15.*partly cloudy/);
  });
});

describe('Kevo news', () => {
  it('detects news requests', () => {
    assert.equal(isNewsRequest('latest news'), true);
    assert.equal(isNewsRequest('what is the news'), true);
    assert.equal(isNewsRequest('play the news song'), false);
  });

  it('formats headlines', () => {
    const items = [{ title: 'Test headline', description: 'desc', link: 'http://ex' }];
    assert.match(formatNews(items), /1\. Test headline/);
  });
});

describe('Kevo music recommend', () => {
  it('detects recommend requests', () => {
    assert.equal(isMusicRecommendRequest('recommend some music'), true);
    assert.equal(isMusicRecommendRequest('suggest a song'), true);
    assert.equal(isMusicRecommendRequest('what time is it'), false);
  });

  it('recommends from history', () => {
    const history = [
      { title: 'Song A', artist: 'Artist 1' },
      { title: 'Song B', artist: 'Artist 2' },
      { title: 'Song A', artist: 'Artist 1' },
    ];
    const rec = recommendFromHistory(history, 2);
    assert.equal(rec.length, 2);
    assert.match(formatRecommendation(rec), /Song A/);
  });

  it('handles empty history', () => {
    assert.match(formatRecommendation([]), /not have enough/);
  });
});
